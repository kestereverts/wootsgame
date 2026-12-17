import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Capture, SerializedValue } from './hooks.ts'

export const corpusSchema = 1

export type Stage = 'vertex' | 'fragment' | 'compute'

export interface CorpusModule {
  file: string
  bytes: number
  names: string[]
  phases: string[]
  entryPoints: Record<Stage, string[]>
  code: string
}

export interface CorpusPipeline {
  id: string
  kind: 'render' | 'compute'
  async: boolean
  count: number
  phases: string[]
  descriptor: SerializedValue
  failure?: string
}

export interface Corpus {
  schema: number
  profile: string
  captured: string
  build: { commit: string; dirty: boolean }
  browser: string
  device: Capture['device']
  modules: Record<string, CorpusModule>
  bindGroupLayouts: Record<string, SerializedValue>
  pipelines: CorpusPipeline[]
}

export function stageEntryPoints(code: string) {
  const result: Record<Stage, string[]> = { vertex: [], fragment: [], compute: [] }
  for (const match of code.matchAll(/@(vertex|fragment|compute)\b[^{;]*?\bfn\s+(\w+)/g)) {
    const stage = match[1] as Stage
    const name = match[2]
    if (name) result[stage].push(name)
  }
  return result
}

export function isRecord(value: unknown): value is { [key: string]: SerializedValue } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const strings = (value: SerializedValue | undefined) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []

function readDevice(value: SerializedValue | undefined): Capture['device'] {
  if (!isRecord(value)) return null
  const limits: Record<string, number> = {}
  if (isRecord(value.limits))
    for (const [key, limit] of Object.entries(value.limits))
      if (typeof limit === 'number') limits[key] = limit
  return {
    features: strings(value.features),
    limits,
    adapter: isRecord(value.adapter) ? value.adapter : {},
    wgslLanguageFeatures: strings(value.wgslLanguageFeatures),
  }
}

export function loadCorpus(dir: string): Corpus {
  const path = join(dir, 'manifest.json')
  if (!existsSync(path)) throw new Error(`No shader corpus at ${dir}. Run bun run shaders:capture first.`)
  const parsed: SerializedValue = JSON.parse(readFileSync(path, 'utf8'))
  if (!isRecord(parsed) || parsed.schema !== corpusSchema) throw new Error(`Unsupported corpus at ${path}`)
  const { profile, captured, build, browser } = parsed
  if (typeof profile !== 'string' || typeof captured !== 'string' || typeof browser !== 'string')
    throw new Error(`Incomplete corpus header in ${path}`)
  if (!isRecord(build) || typeof build.commit !== 'string') throw new Error(`Missing build in ${path}`)
  if (!isRecord(parsed.modules) || !Array.isArray(parsed.pipelines) || !isRecord(parsed.bindGroupLayouts))
    throw new Error(`Incomplete corpus in ${path}`)
  const modules: Record<string, CorpusModule> = {}
  for (const [hash, module] of Object.entries(parsed.modules)) {
    if (!isRecord(module) || typeof module.file !== 'string') throw new Error(`Bad module ${hash}`)
    const code = readFileSync(join(dir, module.file), 'utf8')
    modules[hash] = {
      file: module.file,
      bytes: code.length,
      names: strings(module.names),
      phases: strings(module.phases),
      entryPoints: stageEntryPoints(code),
      code,
    }
  }
  const pipelines: CorpusPipeline[] = []
  for (const pipeline of parsed.pipelines) {
    if (!isRecord(pipeline) || typeof pipeline.id !== 'string') throw new Error('Bad pipeline entry')
    const kind = pipeline.kind
    if (kind !== 'render' && kind !== 'compute') throw new Error(`Bad pipeline kind in ${pipeline.id}`)
    pipelines.push({
      id: pipeline.id,
      kind,
      async: pipeline.async === true,
      count: typeof pipeline.count === 'number' ? pipeline.count : 1,
      phases: strings(pipeline.phases),
      descriptor: pipeline.descriptor ?? null,
      ...(typeof pipeline.failure === 'string' ? { failure: pipeline.failure } : {}),
    })
  }
  return {
    schema: corpusSchema,
    profile,
    captured,
    build: { commit: build.commit, dirty: build.dirty === true },
    browser,
    device: readDevice(parsed.device),
    modules,
    bindGroupLayouts: parsed.bindGroupLayouts,
    pipelines,
  }
}

/** One stage of one pipeline: the unit each compiler translates. */
export interface StageUse {
  module: string
  stage: Stage
  entryPoint: string
  pipelines: string[]
  samples: Set<number>
  formats: Set<string>
}

export function stageUses(corpus: Corpus) {
  const uses = new Map<string, StageUse>()
  const add = (pipeline: CorpusPipeline, stage: Stage, value: SerializedValue | undefined) => {
    if (!isRecord(value)) return
    const module = value.module
    if (typeof module !== 'string') return
    const entryPoint =
      typeof value.entryPoint === 'string' ? value.entryPoint : corpus.modules[module]?.entryPoints[stage][0]
    if (!entryPoint) throw new Error(`No ${stage} entry point in ${module} for ${pipeline.id}`)
    const key = `${module}:${stage}:${entryPoint}`
    let use = uses.get(key)
    if (!use) {
      use = { module, stage, entryPoint, pipelines: [], samples: new Set(), formats: new Set() }
      uses.set(key, use)
    }
    use.pipelines.push(pipeline.id)
    const descriptor = pipeline.descriptor
    if (isRecord(descriptor)) {
      const multisample = descriptor.multisample
      if (isRecord(multisample) && typeof multisample.count === 'number') use.samples.add(multisample.count)
      const fragment = descriptor.fragment
      if (stage === 'fragment' && isRecord(fragment) && Array.isArray(fragment.targets)) {
        for (const target of fragment.targets)
          if (isRecord(target) && typeof target.format === 'string') use.formats.add(target.format)
      }
    }
  }
  for (const pipeline of corpus.pipelines) {
    const d = pipeline.descriptor
    if (!isRecord(d)) continue
    if (pipeline.kind === 'compute') add(pipeline, 'compute', d.compute)
    else {
      add(pipeline, 'vertex', d.vertex)
      add(pipeline, 'fragment', d.fragment)
    }
  }
  return [...uses.values()]
}

export function describeModule(corpus: Corpus, hash: string) {
  const module = corpus.modules[hash]
  const names = module?.names.length ? module.names.join(', ') : 'unnamed'
  return `${hash} (${names})`
}

const ownerMarker = '.shader-corpus'
const ownerText = 'wootsgame shader corpus\n'

/**
 * Write into a new directory or one this tool wrote before. Only the files
 * named by the previous manifest are replaced, so an unrelated --out path
 * keeps its contents and a foreign non-empty directory is refused.
 */
export function writeCorpus(dir: string, corpus: Corpus) {
  const marker = join(dir, ownerMarker)
  if (existsSync(dir)) {
    const entries = readdirSync(dir)
    if (entries.length && !existsSync(marker))
      throw new Error(`Refusing to write the shader corpus into non-empty ${dir} without ${ownerMarker}`)
    if (existsSync(marker) && readFileSync(marker, 'utf8') !== ownerText)
      throw new Error(`Unexpected owner marker in ${dir}`)
    const previous = join(dir, 'manifest.json')
    if (existsSync(previous)) {
      const parsed: SerializedValue = JSON.parse(readFileSync(previous, 'utf8'))
      const modules = isRecord(parsed) && isRecord(parsed.modules) ? parsed.modules : {}
      for (const module of Object.values(modules)) {
        const file = isRecord(module) ? module.file : undefined
        if (typeof file === 'string' && /^modules\/[0-9a-f]{16}\.wgsl$/.test(file))
          rmSync(join(dir, file), { force: true })
      }
      rmSync(previous)
    }
  }
  mkdirSync(join(dir, 'modules'), { recursive: true })
  writeFileSync(marker, ownerText)
  for (const module of Object.values(corpus.modules)) writeFileSync(join(dir, module.file), module.code)
  const manifest = {
    ...corpus,
    modules: Object.fromEntries(
      Object.entries(corpus.modules).map(([hash, { code: _, ...rest }]) => [hash, rest]),
    ),
  }
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`)
}

/** A recorded browser feature profile, as committed in tests/shaders/devices/. */
export function readDeviceProfile(path: string) {
  const parsed: SerializedValue = JSON.parse(readFileSync(path, 'utf8'))
  if (!isRecord(parsed)) throw new Error(`Bad device profile ${path}`)
  const features = strings(parsed.features)
  const languageFeatures = strings(parsed.wgslLanguageFeatures)
  if (!features.includes('core-features-and-limits')) throw new Error(`Incomplete device profile ${path}`)
  return { features, languageFeatures }
}
