// Prove the gates detect each defect class. Every fixture lists the gates that must fail and
// the diagnostic they must report. Every other gate must pass, so each fixture is also a control.
//   bun tests/shaders/fixtures.ts [--require all|tool,...]
import { readdirSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { waterNormalsMain } from '../../src/bangkok/ripples.ts'
import { waterNormalWGSL } from '../../src/bangkok/water-normal.generated.ts'
import {
  captureProblems,
  compileCorpus,
  coverageProblems,
  freshDirectory,
  gateNames,
  gateTools,
  parseRequire,
  type Result,
  reportDirectory,
  resolveTools,
} from './compile.ts'
import { type Corpus, corpusSchema, readDeviceProfile, stageEntryPoints } from './corpus.ts'
import type { SerializedValue } from './hooks.ts'
import { libraryModule } from './library.ts'
import { toolNames } from './toolchain.ts'

const directory = join(import.meta.dirname, 'fixtures')
const defaultProfile = join(import.meta.dirname, 'devices', 'firefox-162-macos.json')

export interface Expectation {
  gate: RegExp
  message: RegExp
  source: string
}

export function parseFixture(name: string, code: string) {
  const header = (key: string) =>
    [...code.matchAll(new RegExp(`^// ${key}:\\s*(.+)$`, 'gm'))].map((m) => m[1] ?? '')
  const expectations: Expectation[] = header('expect').map((line) => {
    const [gate = '', ...rest] = line.trim().split(/\s+/)
    if (!gateNames.some((g) => new RegExp(`^${gate.replace('*', '.*')}$`).test(g)))
      throw new Error(`${name}: unknown gate ${gate}`)
    return {
      gate: new RegExp(`^${gate.replace('*', '.*')}$`),
      message: new RegExp(rest.join(' '), 'i'),
      source: line,
    }
  })
  const features = header('features')[0]
    ?.split(',')
    .map((f) => f.trim())
  const targets = header('targets')[0]
    ?.split(',')
    .map((f) => f.trim()) ?? ['rgba8unorm']
  const layouts: SerializedValue[] = []
  for (const match of code.matchAll(/^\/\/ layout (\d+):\s*(.+)$/gm)) {
    const parsed: SerializedValue = JSON.parse(match[2] ?? 'null')
    layouts[Number(match[1])] = parsed
  }
  const device = features ? { features, languageFeatures: [] } : readDeviceProfile(defaultProfile)
  const hash = name.replace(/\.wgsl$/, '')
  const entryPoints = stageEntryPoints(code)
  const layout = layouts.length ? layouts.map((_, i) => `${hash}-group${i}`) : 'auto'
  const pipelines: Corpus['pipelines'] = []
  const [vertex] = entryPoints.vertex
  const [fragment] = entryPoints.fragment
  if (vertex) {
    const descriptor: Record<string, SerializedValue> = {
      layout,
      vertex: { module: hash, entryPoint: vertex },
      multisample: { count: 1 },
    }
    if (fragment)
      descriptor.fragment = {
        module: hash,
        entryPoint: fragment,
        targets: targets.map((format) => ({ format })),
      }
    pipelines.push({
      id: `${hash}-render`,
      kind: 'render',
      async: true,
      count: 1,
      phases: ['fixture'],
      descriptor,
    })
  }
  for (const entryPoint of entryPoints.compute)
    pipelines.push({
      id: `${hash}-${entryPoint}`,
      kind: 'compute',
      async: true,
      count: 1,
      phases: ['fixture'],
      descriptor: { layout, compute: { module: hash, entryPoint } },
    })
  const corpus: Corpus = {
    schema: corpusSchema,
    profile: `fixture-${hash}`,
    captured: '',
    build: { commit: 'fixture', dirty: false },
    browser: 'fixture',
    device: {
      features: device.features,
      limits: {},
      adapter: {},
      wgslLanguageFeatures: device.languageFeatures,
    },
    modules: {
      [hash]: { file: name, bytes: code.length, names: [name], phases: ['fixture'], entryPoints, code },
    },
    bindGroupLayouts: Object.fromEntries(layouts.map((entries, i) => [`${hash}-group${i}`, entries])),
    pipelines,
  }
  return { corpus, expectations }
}

/** Compare gate results with a fixture's expectations. */
export function judge(results: Result[], expectations: Expectation[]) {
  const problems: string[] = []
  const unverified: string[] = []
  let detected = 0
  for (const expectation of expectations) {
    const relevant = results.filter((r) => expectation.gate.test(r.gate))
    if (relevant.length && relevant.every((r) => r.status === 'unavailable')) {
      unverified.push(expectation.source)
      continue
    }
    const hit = relevant.some(
      (r) => r.status === 'fail' && r.messages.some((message) => expectation.message.test(message)),
    )
    if (hit) detected++
    else problems.push(`expected failure not detected: ${expectation.source}`)
  }
  for (const result of results) {
    if (result.status !== 'fail') continue
    if (!expectations.some((e) => e.gate.test(result.gate)))
      problems.push(`unexpected ${result.gate} failure: ${result.messages.join(' | ').slice(0, 300)}`)
  }
  return { problems, unverified, detected }
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { require: { type: 'string' }, out: { type: 'string' } } })
  const required = parseRequire(values.require)
  const { tools, missing } = resolveTools(toolNames)
  const blocked = required.filter((name) => !tools.has(name))
  if (blocked.length) {
    console.error(`Required tools unavailable:\n  ${missing.join('\n  ')}`)
    process.exit(2)
  }
  const out = values.out ? freshDirectory(values.out) : reportDirectory('fixtures')
  let failed = 0
  const unverified: string[] = []
  const sources = readdirSync(directory)
    .filter((f) => f.endsWith('.wgsl'))
    .sort()
    .map((name) => ({ name, code: readFileSync(join(directory, name), 'utf8') }))
  // The shared WGSL library is a positive control: every gate must accept it.
  sources.push({ name: 'shared-library.wgsl', code: libraryModule() })
  // The live Water normals kernel with the TypeGPU-generated helper, bound explicitly here.
  sources.push({
    name: 'water-normals-typegpu.wgsl',
    code: `@group(0) @binding(0) var<storage, read> crest: array<i32>;
@group(0) @binding(1) var waves: texture_storage_2d<rgba8unorm, write>;
${waterNormalWGSL}${waterNormalsMain}`,
  })
  for (const { name, code } of sources) {
    const { corpus, expectations } = parseFixture(name, code)
    const results = await compileCorpus(corpus, {
      gates: gateNames,
      tools,
      out: join(out, name.replace(/\.wgsl$/, '')),
      jobs: availableParallelism(),
    })
    const verdict = judge(results, expectations)
    // A fixture run must still cover every gate's subjects, or a skipped gate would look clean.
    for (const problem of [...captureProblems(corpus), ...coverageProblems(corpus, gateNames, results)])
      verdict.problems.push(`incomplete evidence: ${problem}`)
    const label = expectations.length
      ? `${verdict.detected}/${expectations.length} expected failures detected`
      : 'control'
    console.log(`${verdict.problems.length ? 'FAIL' : 'ok  '} ${name}: ${label}`)
    for (const problem of verdict.problems) console.log(`     ${problem}`)
    for (const line of verdict.unverified) {
      console.log(`     UNVERIFIED (tools unavailable): ${line}`)
      unverified.push(`${name}: ${line}`)
    }
    failed += verdict.problems.length
  }
  const missingGates = gateNames.filter((gate) => (gateTools[gate] ?? []).some((tool) => !tools.has(tool)))
  if (missingGates.length) console.log(`\nUNVERIFIED gates: ${missingGates.join(', ')}`)
  if (failed) process.exit(1)
}
