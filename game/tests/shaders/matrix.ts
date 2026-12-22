// Run the shader suites on this machine's real GPU with one browser and record which adapter
// actually did the work. Build first.
//   bun tests/shaders/matrix.ts --browser chrome|firefox [--exe path] [--expect apple|intel|nvidia|amd]
//     [--suites capture,numerics,library,webgl,webgl-start] [--presets low,medium,high] [--sessions speedrun,practice]
//     [--label name] [--out dir]
// Windows: the browser must run in the signed-in desktop session (see matrix-windows.ts).
// A preference hint never counts as evidence. Every suite must print the adapter it used, which
// must be the requested browser and not a fallback adapter. Windows also needs GPU memory
// committed by the browser copy's processes on the expected adapter while that suite ran; macOS
// needs a single GPU from the expected vendor (Apple by default).
import { execFile, spawn } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { arch, cpus, platform, release } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import {
  inheritedConflicts,
  matrixBrowsers,
  matrixPresets,
  matrixSessions,
  matrixSuites,
  matrixVendors,
  parseEvidence,
  pickList,
  pickOne,
  type Sample,
  type Suite,
  suiteProblems,
  windowsAdapters,
} from './matrix-evidence.ts'

const run = promisify(execFile)
const { values } = parseArgs({
  options: {
    browser: { type: 'string', default: 'chrome' },
    exe: { type: 'string' },
    expect: { type: 'string' },
    suites: { type: 'string', default: matrixSuites.join(',') },
    label: { type: 'string' },
    out: { type: 'string' },
    presets: { type: 'string', default: matrixPresets.join(',') },
    sessions: { type: 'string', default: matrixSessions.join(',') },
  },
})
const browser = pickOne(values.browser, matrixBrowsers, 'browser')
const suites = pickList(values.suites, matrixSuites, 'suite')
const presets = pickList(values.presets, matrixPresets, 'preset')
const sessions = pickList(values.sessions, matrixSessions, 'session')
const expected = values.expect === undefined ? null : pickOne(values.expect, matrixVendors, 'GPU vendor')
const os = platform()
const expect = expected ?? (os === 'darwin' ? 'apple' : null)
const conflicts = inheritedConflicts(process.env, browser)
if (conflicts.length) throw new Error(`Refusing a hardware matrix run:\n  ${conflicts.join('\n  ')}`)
const label = values.label ?? `${os}-${browser}-${expect ?? 'default'}`
if (!/^[\w.-]+$/.test(label)) throw new Error(`Invalid label ${label}`)
const game = resolve(import.meta.dirname, '../..')
const out = resolve(values.out ?? join(game, '.shader-reports', `matrix-${label}`))
if (existsSync(out)) throw new Error(`${out} exists. Choose a new --out directory.`)
mkdirSync(out, { recursive: true })

const exe = values.exe ? resolve(values.exe) : undefined
const env: Record<string, string> = {
  ...Object.fromEntries(Object.entries(process.env).filter((e): e is [string, string] => e[1] !== undefined)),
  WEBGPU_HARDWARE: '1',
  WEBGPU_ADAPTER_DETAILS: '1',
  SHADER_FLICKER_BASELINE: 'off',
  // Numerics may apply its NVIDIA allowance on Firefox, which hides the vendor; see determinism.ts.
  SHADER_MATRIX_VENDOR: expect ?? '',
  PARITY_OUT: join(out, 'pictures'),
}
delete env.WEBGPU_SOFTWARE
delete env.WEBGPU_CORE
if (browser === 'firefox') {
  env.WEBGPU_BROWSER = 'firefox'
  if (exe) env.WEBGPU_FIREFOX = exe
} else {
  delete env.WEBGPU_BROWSER
  if (exe) env.WEBGPU_CHROME = exe
}

// Windows: sample the GPU memory of the browser copy's processes throughout, tagged by suite.
const evidenceRoot = exe ? dirname(exe) : undefined
const samples: { suite: Suite; sample: Sample }[] = []
let current: Suite | null = null
let sampling = false
if (os === 'win32') {
  if (!evidenceRoot) throw new Error('Windows needs --exe: the evidence is the memory its processes commit')
  // Hold each suite's device for a few seconds so at least one sample sees it.
  env.WEBGPU_EVIDENCE_HOLD_MS = '6000'
  sampling = true
}
async function sampleLoop() {
  while (sampling) {
    const suite = current
    try {
      const { stdout } = await run(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          join(import.meta.dirname, 'windows', 'gpu-evidence.ps1'),
          '-Root',
          evidenceRoot ?? '',
        ],
        { encoding: 'utf8', windowsHide: true },
      )
      const line = stdout.split('\n').find((l) => l.startsWith('{'))
      if (line && suite && suite === current) samples.push({ suite, sample: JSON.parse(line) })
    } catch (error) {
      console.error('GPU evidence sample failed', error)
    }
    await new Promise((done) => setTimeout(done, 1000))
  }
}

function macGpus() {
  if (os !== 'darwin') return []
  return run('system_profiler', ['SPDisplaysDataType', '-json'], { encoding: 'utf8' }).then(({ stdout }) => {
    const parsed: unknown = JSON.parse(stdout)
    const list: unknown =
      parsed && typeof parsed === 'object' ? Reflect.get(parsed, 'SPDisplaysDataType') : []
    return Array.isArray(list)
      ? list.map((gpu: unknown) => {
          const model: unknown = gpu && typeof gpu === 'object' ? Reflect.get(gpu, 'sppci_model') : undefined
          return typeof model === 'string' ? model : 'unknown'
        })
      : []
  })
}

async function runSuite(name: Suite) {
  const script = {
    capture: 'capture.ts',
    numerics: 'numerics-browser.ts',
    library: 'library-browser.ts',
    webgl: '../webgl-parity.ts',
    'webgl-start': '../first-speedrun.ts',
  }[name]
  const args =
    name === 'capture'
      ? [
          '--profile',
          label,
          '--out',
          join(out, 'corpus'),
          '--presets',
          presets.join(','),
          '--sessions',
          sessions.join(','),
        ]
      : name === 'numerics'
        ? [presets.join(',')]
        : name === 'webgl-start'
          ? ['--webgl2', '--opening', ...(presets.length === 1 ? ['--quality', presets[0] ?? ''] : [])]
          : []
  const log = join(out, `${name}.log`)
  const stream = createWriteStream(log)
  const started = performance.now()
  current = name
  const code = await new Promise<number>((done) => {
    const child = spawn(process.execPath, [join(import.meta.dirname, script), ...args], { cwd: game, env })
    child.stdout.pipe(stream, { end: false })
    child.stderr.pipe(stream, { end: false })
    child.on('error', () => done(1))
    child.on('close', (status) => done(status ?? 1))
  })
  current = null
  await new Promise((done) => stream.end(done))
  const seconds = Number(((performance.now() - started) / 1000).toFixed(1))
  const adapters = parseEvidence(readFileSync(log, 'utf8'))
  const suiteSamples = samples.filter((s) => s.suite === name).map((s) => s.sample)
  const problems = suiteProblems({
    platform: os,
    browser,
    expect,
    adapters,
    samples: suiteSamples,
    macGpus: gpus,
  })
  if (code !== 0) problems.unshift(`exited ${code}`)
  const passed = !problems.length
  console.log(`${name}: ${passed ? 'passed' : `FAILED (${problems.join('; ')})`} in ${seconds} s (${log})`)
  return {
    name,
    passed,
    exitCode: code,
    problems,
    seconds,
    log,
    adapters,
    samples: suiteSamples.length,
    // Windows: every adapter the browser copy committed memory on during this suite, by peak MiB.
    windowsAdapters: windowsAdapters(suiteSamples),
  }
}

const gpus = await macGpus()
const sampler = sampling ? sampleLoop() : Promise.resolve()
const results = []
try {
  for (const suite of suites) results.push(await runSuite(suite))
} finally {
  sampling = false
  await sampler
}
const passed = results.length === suites.length && results.every((r) => r.passed)
const report = {
  label,
  machine: { platform: os, release: release(), arch: arch(), cpu: cpus()[0]?.model ?? '', gpus },
  browser,
  executable: exe ?? 'default channel',
  expectedAdapter: expected,
  requiredVendor: expect,
  presets,
  sessions,
  passed,
  results,
}
writeFileSync(join(out, 'matrix.json'), `${JSON.stringify(report, null, 2)}\n`)
writeFileSync(join(out, 'done.txt'), passed ? 'passed\n' : 'failed\n')
console.log(JSON.stringify({ label, passed, suites: results.map((r) => `${r.name}:${r.passed}`) }))
if (!passed) process.exitCode = 1
