// Cross-compile the captured production WGSL with the pinned browser compilers.
//   bun tests/shaders/compile.ts [--corpus dir]... [--gates a,b] [--require all|tool,...] [--out dir]
//   bun tests/shaders/fixtures.ts --require all   (the negative fixtures)
// A gate whose tools are missing is UNAVAILABLE, never passed. --require turns a missing tool into a failure.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { basename, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  type Corpus,
  type CorpusPipeline,
  describeModule,
  isRecord,
  loadCorpus,
  type Stage,
  stageUses,
} from './corpus.ts'
import {
  bindingProblem,
  checkDxil,
  checkSpirv,
  descriptorProblems,
  interStageProblems,
  parseTintBindings,
  requiredFeatures,
  stageResourceProblems,
  workgroupProblems,
} from './gates.ts'
import type { SerializedValue } from './hooks.ts'
import { isTool, resolveTool, type Tool, type ToolName, toolNames } from './toolchain.ts'

export const gateTools: Record<string, ToolName[]> = {
  naga: ['naga'],
  tint: ['tint'],
  'naga-hlsl': ['naga', 'dxc'],
  'tint-hlsl': ['tint', 'dxc'],
  'naga-msl': ['naga', 'metal'],
  'tint-msl': ['tint', 'metal'],
  'naga-spirv': ['naga', 'spirv-val'],
  'tint-spirv': ['tint', 'spirv-val'],
  bindings: ['tint'],
  limits: [],
  features: [],
}
export const gateNames = Object.keys(gateTools)

export interface Result {
  gate: string
  status: 'pass' | 'fail' | 'unavailable'
  subject: string
  module?: string
  stage?: Stage
  entryPoint?: string
  pipelines?: string[]
  messages: string[]
  artifacts?: string[]
}

const root = resolve(import.meta.dirname, '../..')

/** Map WGSL function names defined in src/ to their files, for tracing a module back to its source. */
function sourceIndex() {
  const index = new Map<string, Set<string>>()
  const generic = new Set(['vertexMain', 'fragmentMain', 'main'])
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.ts')) {
        const text = readFileSync(path, 'utf8')
        for (const match of text.matchAll(/\bfn\s+([A-Za-z_]\w*)\s*\(/g)) {
          const name = match[1]
          if (!name || generic.has(name)) continue
          const files = index.get(name) ?? new Set()
          files.add(relative(root, path))
          index.set(name, files)
        }
      }
    }
  }
  walk(join(root, 'src'))
  return index
}

export function traceSources(code: string, index: Map<string, Set<string>>) {
  const files = new Map<string, number>()
  for (const match of code.matchAll(/\bfn\s+([A-Za-z_]\w*)\s*\(/g)) {
    for (const file of index.get(match[1] ?? '') ?? []) files.set(file, (files.get(file) ?? 0) + 1)
  }
  return [...files.entries()].sort((a, b) => b[1] - a[1]).map(([file]) => file)
}

async function exec(command: string[], timeout = 120000) {
  const process = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe', timeout })
  const [stdout, stderr, code] = await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
    process.exited,
  ])
  return { ok: code === 0, output: `${stdout}${stderr}`.trim() }
}

async function pool<T>(items: T[], jobs: number, work: (item: T) => Promise<void>) {
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(jobs, items.length) }, async () => {
      while (next < items.length) {
        const item = items[next++]
        if (item !== undefined) await work(item)
      }
    }),
  )
}

/** Quote the WGSL line a compiler diagnostic points at. */
function annotate(output: string, code: string, file: string) {
  const lines = code.split('\n')
  const name = basename(file)
  return output
    .split('\n')
    .filter((line) => line.trim())
    .slice(0, 12)
    .map((line) => {
      const at = new RegExp(`${name.replace('.', '\\.')}:(\\d+):`).exec(line) ?? /:(\d+):\d+/.exec(line)
      const text = at ? lines[Number(at[1]) - 1]?.trim() : undefined
      return text ? `${line}\n      > ${text.slice(0, 160)}` : line
    })
    .join('\n    ')
}

const profiles: Record<Stage, string> = { vertex: 'vs', fragment: 'ps', compute: 'cs' }
const usesF16 = (code: string) => /^\s*enable\s[^;]*\bf16\b/m.test(code)

export interface CompileOptions {
  gates: string[]
  tools: Map<ToolName, Tool>
  out: string
  jobs: number
}

/** Run every selected gate over a corpus. */
export async function compileCorpus(corpus: Corpus, options: CompileOptions) {
  const { tools, out } = options
  const results: Result[] = []
  const selected = new Set(options.gates)
  const index = sourceIndex()
  const features = new Set(corpus.device?.features ?? [])
  const shaderF16 = features.has('shader-f16')
  const uses = stageUses(corpus)
  const available = (gate: string) => (gateTools[gate] ?? []).every((tool) => tools.has(tool))
  const cmd = (tool: ToolName) => {
    const found = tools.get(tool)
    if (!found) throw new Error(`${tool} unavailable`)
    return found.command
  }
  const sources = new Map<string, string[]>()
  const moduleSources = (hash: string) => {
    let files = sources.get(hash)
    if (!files) {
      files = traceSources(corpus.modules[hash]?.code ?? '', index)
      sources.set(hash, files)
    }
    return files
  }
  const subject = (hash: string, stage?: Stage, entry?: string) => {
    const files = moduleSources(hash)
    return `${describeModule(corpus, hash)}${stage ? ` ${stage}:${entry}` : ''}${files.length ? ` [${files.slice(0, 3).join(', ')}]` : ''}`
  }
  const work = join(out, 'work')
  mkdirSync(work, { recursive: true })
  for (const [hash, module] of Object.entries(corpus.modules))
    writeFileSync(join(work, `${hash}.wgsl`), module.code)

  // Module-level front-end validation.
  for (const frontEnd of ['naga', 'tint'] as const) {
    if (!selected.has(frontEnd)) continue
    if (!available(frontEnd)) {
      results.push({ gate: frontEnd, status: 'unavailable', subject: 'all modules', messages: [] })
      continue
    }
    await pool(Object.keys(corpus.modules), options.jobs, async (hash) => {
      const file = join(work, `${hash}.wgsl`)
      const run =
        frontEnd === 'naga'
          ? await exec([...cmd('naga'), file])
          : await exec([...cmd('tint'), '--format', 'wgsl', file, '-o', join(work, `${hash}.tint.wgsl`)])
      results.push({
        gate: frontEnd,
        status: run.ok ? 'pass' : 'fail',
        subject: subject(hash),
        module: hash,
        messages: run.ok ? [] : [annotate(run.output, corpus.modules[hash]?.code ?? '', file)],
      })
    })
  }

  // Per-stage translation and backend compilation.
  type Job = { gate: string; use: (typeof uses)[number] }
  const jobs: Job[] = []
  for (const gate of ['naga-hlsl', 'tint-hlsl', 'naga-msl', 'tint-msl', 'naga-spirv', 'tint-spirv']) {
    if (!selected.has(gate)) continue
    if (!available(gate)) {
      results.push({ gate, status: 'unavailable', subject: 'all stages', messages: [] })
      continue
    }
    for (const use of uses) jobs.push({ gate, use })
  }
  await pool(jobs, options.jobs, async ({ gate, use }) => {
    const [frontEnd, target] = gate.split('-') as ['naga' | 'tint', 'hlsl' | 'msl' | 'spirv']
    const code = corpus.modules[use.module]?.code ?? ''
    const input = join(work, `${use.module}.wgsl`)
    const stem = join(work, `${use.module}.${use.stage}.${use.entryPoint}.${frontEnd}`)
    const ext = { hlsl: 'hlsl', msl: 'metal', spirv: 'spv' }[target]
    const output = `${stem}.${ext}`
    // Firefox passes -enable-16bit-types to every shader on a device with shader-f16 (wgpu-hal
    // dx12/shader_compilation.rs). Dawn needs shader model 6.2 only for modules that enable f16.
    const sixteenBit = frontEnd === 'naga' ? shaderF16 : usesF16(code)
    const result: Result = {
      gate,
      status: 'pass',
      subject: subject(use.module, use.stage, use.entryPoint),
      module: use.module,
      stage: use.stage,
      entryPoint: use.entryPoint,
      pipelines: use.pipelines,
      messages: [],
      artifacts: [relative(out, output)],
    }
    results.push(result)
    const fail = (message: string) => {
      result.status = 'fail'
      result.messages.push(message)
    }
    const translate =
      frontEnd === 'naga'
        ? [
            ...cmd('naga'),
            '--entry-point',
            use.entryPoint,
            // wgpu-hal uses Restrict on devices without robust buffer and image access.
            '--index-bounds-check-policy',
            'Restrict',
            '--buffer-bounds-check-policy',
            'Restrict',
            '--image-load-bounds-check-policy',
            'Restrict',
            ...(target === 'hlsl' ? ['--shader-model', sixteenBit ? '62' : '60'] : []),
            ...(target === 'msl' ? ['--metal-version', '2.4'] : []),
            // wgpu-hal emits SPIR-V 1.3 on Vulkan 1.1 devices (vulkan/adapter.rs).
            ...(target === 'spirv' ? ['--spirv-version', '1.3'] : []),
            input,
            output,
          ]
        : [
            ...cmd('tint'),
            '--format',
            target === 'msl' ? 'msl' : target === 'spirv' ? 'spirv' : 'hlsl',
            '--entry-point',
            use.entryPoint,
            // Dawn renames every symbol, so WGSL names cannot collide with HLSL or MSL builtins.
            ...(target === 'spirv' ? [] : ['--rename-all', 'true']),
            ...(target === 'hlsl' ? ['--hlsl-shader-model', sixteenBit ? '6.2' : '6.0'] : []),
            input,
            '-o',
            output,
          ]
    const translated = await exec(translate)
    if (!translated.ok) return fail(`translation failed: ${annotate(translated.output, code, input)}`)
    if (target === 'hlsl') {
      const disassembly = `${stem}.dxil.txt`
      result.artifacts?.push(relative(out, disassembly))
      // The same arguments wgpu-hal passes to DXC (HLSL 2018, strict mode).
      const compiled = await exec([
        ...cmd('dxc'),
        '-HV',
        '2018',
        '-Ges',
        '-no-warnings',
        '-E',
        frontEnd === 'tint' ? 'tint_entry_point' : use.entryPoint,
        '-T',
        `${profiles[use.stage]}_6_${sixteenBit ? 2 : 0}`,
        ...(sixteenBit ? ['-enable-16bit-types'] : []),
        output,
        '-Fc',
        disassembly,
      ])
      if (!compiled.ok) return fail(`dxc: ${compiled.output.split('\n').slice(0, 8).join('\n    ')}`)
      for (const finding of checkDxil(readFileSync(disassembly, 'utf8'), shaderF16))
        fail(`${finding.gate}: ${finding.message}`)
    } else if (target === 'msl') {
      const compiled = await exec([...cmd('metal'), '-std=macos-metal2.4', '-c', output, '-o', `${stem}.air`])
      if (!compiled.ok) return fail(`metal: ${compiled.output.split('\n').slice(0, 8).join('\n    ')}`)
    } else {
      const validated = await exec([...cmd('spirv-val'), '--target-env', 'vulkan1.1', output])
      if (!validated.ok) return fail(`spirv-val: ${validated.output.split('\n').slice(0, 8).join('\n    ')}`)
      for (const finding of checkSpirv(new Uint8Array(readFileSync(output)), shaderF16))
        fail(`${finding.gate}: ${finding.message}`)
    }
  })

  // Bindings: reflect each entry point and compare with the captured layouts.
  const pipelines = new Map(corpus.pipelines.map((p) => [p.id, p]))
  if (selected.has('bindings')) {
    if (!available('bindings'))
      results.push({ gate: 'bindings', status: 'unavailable', subject: 'all stages', messages: [] })
    else
      await pool(uses, options.jobs, async (use) => {
        const input = join(work, `${use.module}.wgsl`)
        // Tint prints the reflection, then writes the module. '--format none' exits 1 after
        // printing, so emit WGSL to a scratch file and require success.
        const reflected = await exec([
          ...cmd('tint'),
          '--dump-inspector-bindings',
          '--format',
          'wgsl',
          '--entry-point',
          use.entryPoint,
          input,
          '-o',
          join(work, `${use.module}.${use.stage}.${use.entryPoint}.reflected.wgsl`),
        ])
        const bindings = reflected.ok ? parseTintBindings(reflected.output).get(use.entryPoint) : undefined
        const result: Result = {
          gate: 'bindings',
          status: 'pass',
          subject: subject(use.module, use.stage, use.entryPoint),
          module: use.module,
          stage: use.stage,
          entryPoint: use.entryPoint,
          pipelines: use.pipelines,
          messages: [],
        }
        results.push(result)
        if (!bindings) {
          result.status = 'fail'
          result.messages.push(
            `${reflected.ok ? 'no reflection' : 'reflection failed'} for ${use.entryPoint}: ${reflected.output.slice(0, 400)}`,
          )
          return
        }
        for (const problem of stageResourceProblems(bindings)) result.messages.push(problem)
        for (const id of use.pipelines) {
          const pipeline = pipelines.get(id)
          const layout = isRecord(pipeline?.descriptor) ? pipeline.descriptor.layout : undefined
          // An 'auto' layout is derived from this very shader, so it cannot disagree with it.
          if (layout === 'auto') continue
          if (!Array.isArray(layout)) {
            result.messages.push(`pipeline ${id} has no recorded layout (${JSON.stringify(layout)})`)
            continue
          }
          for (const binding of bindings) {
            const group = layout[binding.group]
            const entries = typeof group === 'string' ? corpus.bindGroupLayouts[group] : undefined
            if (group !== undefined && !Array.isArray(entries)) {
              result.messages.push(
                `pipeline ${id} @group(${binding.group}) has no recorded bind group layout`,
              )
              continue
            }
            const entry = Array.isArray(entries)
              ? entries.find((e) => isRecord(e) && e.binding === binding.binding)
              : undefined
            const problem = bindingProblem(binding, entry, use.stage)
            if (problem)
              result.messages.push(
                `pipeline ${id} @group(${binding.group}) @binding(${binding.binding}): ${problem}`,
              )
          }
        }
        if (result.messages.length) result.status = 'fail'
      })
  }

  if (selected.has('limits')) {
    for (const use of uses) {
      const code = corpus.modules[use.module]?.code ?? ''
      const problems =
        use.stage === 'compute'
          ? workgroupProblems(code, use.entryPoint)
          : interStageProblems(code, use.entryPoint, use.stage)
      results.push({
        gate: 'limits',
        status: problems.length ? 'fail' : 'pass',
        subject: subject(use.module, use.stage, use.entryPoint),
        module: use.module,
        stage: use.stage,
        entryPoint: use.entryPoint,
        pipelines: use.pipelines,
        messages: problems,
      })
    }
    for (const pipeline of corpus.pipelines) {
      const problems = descriptorProblems(pipeline.descriptor, corpus.bindGroupLayouts)
      results.push({
        gate: 'limits',
        status: problems.length ? 'fail' : 'pass',
        subject: `pipeline ${pipeline.id} (${pipeline.phases.slice(0, 2).join(', ')})`,
        pipelines: [pipeline.id],
        messages: problems,
      })
    }
  }

  if (selected.has('features')) {
    for (const [hash, module] of Object.entries(corpus.modules)) {
      const missing = requiredFeatures(module.code).filter((feature) => !features.has(feature))
      results.push({
        gate: 'features',
        status: missing.length ? 'fail' : 'pass',
        subject: subject(hash),
        module: hash,
        messages: missing.map((feature) => `enables ${feature}, which the capture device did not request`),
      })
    }
  }
  return results
}

/**
 * A corpus that cannot be evidence: nothing captured, no device, a pipeline the browser failed
 * to create, or a pipeline stage the gates cannot read.
 */
export function captureProblems(corpus: Corpus) {
  const problems: string[] = []
  if (!Object.keys(corpus.modules).length) problems.push('the corpus has no modules')
  if (!corpus.pipelines.length) problems.push('the corpus has no pipelines')
  if (!corpus.device) problems.push('the capture never observed device creation')
  for (const pipeline of corpus.pipelines) {
    if (pipeline.failure) problems.push(`pipeline ${pipeline.id} failed in the browser: ${pipeline.failure}`)
    const d = pipeline.descriptor
    const stages = pipeline.kind === 'compute' ? ['compute'] : ['vertex']
    for (const stage of stages) {
      const value = isRecord(d) ? d[stage] : undefined
      const module = isRecord(value) ? value.module : undefined
      if (typeof module !== 'string' || !corpus.modules[module])
        problems.push(`pipeline ${pipeline.id} has no recorded ${stage} module`)
    }
    const fragment = isRecord(d) ? d.fragment : undefined
    if (fragment !== undefined && fragment !== null) {
      const module = isRecord(fragment) ? fragment.module : undefined
      if (typeof module !== 'string' || !corpus.modules[module])
        problems.push(`pipeline ${pipeline.id} has no recorded fragment module`)
    }
  }
  return problems
}

/** The subjects each gate must report on, one result each, so a skipped gate cannot pass. */
export function expectedSubjects(corpus: Corpus, gate: string) {
  const modules = Object.keys(corpus.modules)
  const uses = stageUses(corpus).map((u) => `${u.module}:${u.stage}:${u.entryPoint}`)
  if (gate === 'naga' || gate === 'tint' || gate === 'features') return modules
  if (gate === 'limits') return [...uses, ...corpus.pipelines.map((p) => `pipeline:${p.id}`)]
  return uses
}

const subjectKey = (result: Result) =>
  result.stage
    ? `${result.module}:${result.stage}:${result.entryPoint}`
    : (result.module ?? `pipeline:${result.pipelines?.[0] ?? ''}`)

/** Gates whose results do not cover exactly their expected subjects. */
export function coverageProblems(corpus: Corpus, gates: string[], results: Result[]) {
  const problems: string[] = []
  for (const gate of gates) {
    const own = results.filter((r) => r.gate === gate)
    if (own.some((r) => r.status === 'unavailable')) {
      if (own.length !== 1) problems.push(`${gate}: unavailable but reported ${own.length} results`)
      continue
    }
    const expected = expectedSubjects(corpus, gate)
    if (!expected.length) {
      problems.push(`${gate}: nothing to check`)
      continue
    }
    const seen = own.map(subjectKey)
    const unique = new Set(seen)
    const missing = expected.filter((key) => !unique.has(key))
    if (seen.length !== expected.length || unique.size !== seen.length || missing.length)
      problems.push(
        `${gate}: ${seen.length} results for ${expected.length} subjects` +
          (missing.length
            ? `, missing ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ', …' : ''}`
            : ''),
      )
  }
  return problems
}

export function summarize(results: Result[]) {
  const summary: Record<string, { pass: number; fail: number; unavailable: number }> = {}
  for (const result of results) {
    const entry = summary[result.gate] ?? { pass: 0, fail: 0, unavailable: 0 }
    entry[result.status]++
    summary[result.gate] = entry
  }
  return summary
}

export function printResults(label: string, results: Result[], corpus?: Corpus) {
  const summary = summarize(results)
  console.log(`\n${label}`)
  for (const [gate, counts] of Object.entries(summary))
    console.log(
      `  ${gate.padEnd(11)} ${counts.unavailable ? 'UNAVAILABLE' : counts.fail ? 'FAIL' : 'pass'}  ` +
        `${counts.pass} passed, ${counts.fail} failed${counts.unavailable ? ', not run' : ''}`,
    )
  for (const result of results.filter((r) => r.status === 'fail').slice(0, 40)) {
    const phases =
      corpus && result.pipelines?.length
        ? (corpus.pipelines
            .find((p) => p.id === result.pipelines?.[0])
            ?.phases.slice(0, 2)
            .join(', ') ?? '')
        : ''
    console.log(`  FAIL ${result.gate} ${result.subject}${phases ? ` (${phases})` : ''}`)
    for (const message of result.messages.slice(0, 6)) console.log(`    ${message}`)
    if (result.artifacts?.length) console.log(`    artifacts: ${result.artifacts.join(', ')}`)
  }
}

export function resolveTools(names: ToolName[]) {
  const tools = new Map<ToolName, Tool>()
  const missing: string[] = []
  for (const name of names) {
    const tool = resolveTool(name)
    if (isTool(tool)) tools.set(name, tool)
    else missing.push(`${name}: ${tool.reason}`)
  }
  return { tools, missing }
}

export function parseRequire(value: string | undefined): ToolName[] {
  if (value === undefined) return []
  if (value === 'all') return [...toolNames]
  const names = value.split(',').filter(Boolean)
  if (!names.length) throw new Error('--require needs all or a list of tools')
  return names.map((name) => {
    const tool = toolNames.find((t) => t === name)
    if (!tool) throw new Error(`Unknown tool ${name}`)
    return tool
  })
}

export function parseGates(value: string | undefined) {
  if (value === undefined) return gateNames
  const gates = value.split(',').filter(Boolean)
  for (const gate of gates) if (!gateNames.includes(gate)) throw new Error(`Unknown gate ${gate}`)
  if (!gates.length) throw new Error('No gates selected')
  return gates
}

/** Parallel compiler processes: a positive integer, or the machine's parallelism by default. */
export function parseJobs(value: string | undefined) {
  if (value === undefined) return availableParallelism()
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 1024)
    throw new Error(`--jobs must be a whole number from 1 to 1024, not ${JSON.stringify(value)}`)
  return Number(value)
}

export function freshDirectory(path: string) {
  mkdirSync(join(path, '..'), { recursive: true })
  try {
    mkdirSync(path)
  } catch {
    throw new Error(`${path} already exists. Choose a new --out directory.`)
  }
  return path
}

export function reportDirectory(label: string) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return freshDirectory(join(root, '.shader-reports', `${label}-${stamp}`))
}

export function serializeResults(results: Result[]): SerializedValue {
  return results.map((result) => ({
    gate: result.gate,
    status: result.status,
    subject: result.subject,
    module: result.module ?? null,
    stage: result.stage ?? null,
    entryPoint: result.entryPoint ?? null,
    pipelines: result.pipelines ?? [],
    messages: result.messages,
    artifacts: result.artifacts ?? [],
  }))
}

export function pipelineList(corpus: Corpus): CorpusPipeline[] {
  return corpus.pipelines
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      corpus: { type: 'string', multiple: true },
      gates: { type: 'string' },
      require: { type: 'string' },
      out: { type: 'string' },
      jobs: { type: 'string' },
    },
  })
  const gates = parseGates(values.gates)
  const required = parseRequire(values.require)
  const jobs = parseJobs(values.jobs)
  const { tools, missing } = resolveTools(toolNames)
  for (const name of toolNames) {
    const tool = tools.get(name)
    console.log(`${name.padEnd(10)} ${tool ? tool.version : 'UNAVAILABLE'}`)
  }
  const blocked = required.filter((name) => !tools.has(name))
  if (blocked.length) {
    console.error(`Required tools unavailable:\n  ${missing.join('\n  ')}`)
    process.exit(2)
  }
  const corpusRoot = join(root, '.shader-corpus')
  const dirs = values.corpus?.length
    ? values.corpus.map((dir) => resolve(dir))
    : readdirSync(corpusRoot, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => join(corpusRoot, d.name))
  if (!dirs.length) throw new Error('No captured corpus. Run bun run shaders:capture first.')
  let failed = 0
  const unverified = new Set<string>()
  for (const dir of dirs) {
    const corpus = loadCorpus(dir)
    const out = values.out
      ? freshDirectory(resolve(values.out, corpus.profile))
      : reportDirectory(corpus.profile)
    const started = performance.now()
    const results = await compileCorpus(corpus, { gates, tools, out, jobs })
    // Not a gate: these make every gate's evidence void, so they always fail the corpus.
    const incomplete = [...captureProblems(corpus), ...coverageProblems(corpus, gates, results)]
    for (const message of incomplete)
      results.push({ gate: 'evidence', status: 'fail', subject: corpus.profile, messages: [message] })
    printResults(
      `${corpus.profile}: ${Object.keys(corpus.modules).length} modules, ${corpus.pipelines.length} pipelines, ` +
        `build ${corpus.build.commit.slice(0, 8)}${corpus.build.dirty ? '+dirty' : ''} ` +
        `(${((performance.now() - started) / 1000).toFixed(1)} s)`,
      results,
      corpus,
    )
    writeFileSync(
      join(out, 'report.json'),
      `${JSON.stringify({ profile: corpus.profile, build: corpus.build, browser: corpus.browser, tools: Object.fromEntries([...tools].map(([k, v]) => [k, v.version])), summary: summarize(results), results: serializeResults(results) }, null, 1)}\n`,
    )
    console.log(`  report: ${relative(root, out)}/report.json`)
    failed += results.filter((r) => r.status === 'fail').length
    for (const r of results) if (r.status === 'unavailable') unverified.add(r.gate)
  }
  if (unverified.size)
    console.log(
      `\nUNVERIFIED: ${[...unverified].join(', ')} did not run because their tools are unavailable.`,
    )
  if (failed) {
    console.error(`\n${failed} gate results failed.`)
    process.exit(1)
  }
}
