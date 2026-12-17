// Run the shader suites on this machine's real GPU with one browser and record which adapter
// actually did the work. Build first.
//   bun tests/shaders/matrix.ts --browser chrome|firefox [--exe path] [--expect intel|nvidia|apple]
//     [--suites capture,numerics,library] [--label name] [--out dir]
// Windows: the browser must run in the signed-in desktop session (see matrix-windows.ts).
// A preference hint never counts as evidence. Windows reads the GPU memory committed by
// the browser's own processes per adapter LUID; macOS records the only GPU present.
import { execFileSync, spawn } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { arch, cpus, platform, release } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: {
    browser: { type: 'string', default: 'chrome' },
    exe: { type: 'string' },
    expect: { type: 'string' },
    suites: { type: 'string', default: 'capture,numerics,library' },
    label: { type: 'string' },
    out: { type: 'string' },
    presets: { type: 'string', default: 'low,medium,high' },
    sessions: { type: 'string', default: 'speedrun,practice' },
  },
})
const browser = values.browser
if (browser !== 'chrome' && browser !== 'firefox') throw new Error(`Unsupported browser ${browser}`)
const suites = (values.suites ?? '').split(',').filter(Boolean)
for (const suite of suites)
  if (!['capture', 'numerics', 'library'].includes(suite)) throw new Error(`Unknown suite ${suite}`)
if (!suites.length) throw new Error('No suites selected')
const label = values.label ?? `${platform()}-${browser}-${values.expect ?? 'default'}`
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
}
if (browser === 'firefox') {
  env.WEBGPU_BROWSER = 'firefox'
  if (exe) env.WEBGPU_FIREFOX = exe
} else if (exe) env.WEBGPU_CHROME = exe

interface Sample {
  time: string
  processes: number
  adapters: Record<string, { description: string; vendorId: string; software: boolean }>
  usage: Record<string, { committedMiB: number; processes: number }>
}
const samples: Sample[] = []
const evidenceRoot = exe ? dirname(exe) : undefined

function sampleWindows() {
  if (platform() !== 'win32' || !evidenceRoot) return
  try {
    const text = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        join(import.meta.dirname, 'windows', 'gpu-evidence.ps1'),
        '-Root',
        evidenceRoot,
      ],
      { encoding: 'utf8', windowsHide: true },
    )
    const line = text.split('\n').find((l) => l.startsWith('{'))
    if (line) samples.push(JSON.parse(line))
  } catch (error) {
    console.error('GPU evidence sample failed', error)
  }
}

function macGpus() {
  if (platform() !== 'darwin') return null
  const text = execFileSync('system_profiler', ['SPDisplaysDataType', '-json'], { encoding: 'utf8' })
  const parsed: unknown = JSON.parse(text)
  const list =
    parsed &&
    typeof parsed === 'object' &&
    'SPDisplaysDataType' in parsed &&
    Array.isArray(parsed.SPDisplaysDataType)
      ? parsed.SPDisplaysDataType
      : []
  return list.map((gpu: unknown) =>
    gpu && typeof gpu === 'object' && 'sppci_model' in gpu ? String(gpu.sppci_model) : 'unknown',
  )
}

function verdict() {
  if (platform() === 'darwin') {
    const gpus = macGpus() ?? []
    // Apple silicon has one GPU and no software WebGPU adapter in Chrome or Firefox on macOS.
    return {
      gpus,
      hardware: gpus.length === 1,
      adapter: gpus[0] ?? 'unknown',
      basis: 'single GPU in system_profiler; adapter not a fallback (checked by preview.ts)',
    }
  }
  const totals = new Map<string, { committed: number; description: string; software: boolean }>()
  for (const sample of samples) {
    for (const [luid, use] of Object.entries(sample.usage)) {
      const adapter = sample.adapters[luid]
      const entry = totals.get(luid) ?? {
        committed: 0,
        description: adapter?.description ?? luid,
        software: adapter?.software ?? false,
      }
      entry.committed = Math.max(entry.committed, use.committedMiB)
      totals.set(luid, entry)
    }
  }
  const ranked = [...totals.values()].sort((a, b) => b.committed - a.committed)
  const [top] = ranked
  const hardware = !!top && !top.software && top.committed > 16
  const expected = values.expect?.toLowerCase()
  const matches = !expected || (top?.description.toLowerCase().includes(expected) ?? false)
  return {
    adapters: ranked,
    hardware: hardware && matches,
    adapter: top?.description ?? 'none',
    basis: `peak GPU memory committed by processes under ${evidenceRoot ?? '(no executable)'}`,
    expected: expected ?? null,
    matches,
  }
}

async function runSuite(name: string) {
  const script =
    name === 'capture' ? 'capture.ts' : name === 'numerics' ? 'numerics-browser.ts' : 'library-browser.ts'
  const args =
    name === 'capture'
      ? [
          '--profile',
          label,
          '--out',
          join(out, 'corpus'),
          '--presets',
          values.presets ?? '',
          '--sessions',
          values.sessions ?? '',
        ]
      : name === 'numerics'
        ? [values.presets ?? 'high']
        : []
  const log = join(out, `${name}.log`)
  const stream = createWriteStream(log)
  const started = performance.now()
  const code = await new Promise<number>((done) => {
    const child = spawn(process.execPath, [join(import.meta.dirname, script), ...args], { cwd: game, env })
    child.stdout.pipe(stream, { end: false })
    child.stderr.pipe(stream, { end: false })
    child.on('close', (status) => done(status ?? 1))
  })
  stream.end()
  const seconds = Number(((performance.now() - started) / 1000).toFixed(1))
  console.log(`${name}: ${code === 0 ? 'passed' : 'FAILED'} in ${seconds} s (${log})`)
  return { name, passed: code === 0, seconds, log }
}

sampleWindows()
const timer = setInterval(sampleWindows, 4000)
const results = []
try {
  for (const suite of suites) results.push(await runSuite(suite))
} finally {
  clearInterval(timer)
}
sampleWindows()
const evidence = verdict()
const report = {
  label,
  machine: { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model ?? '' },
  browser,
  executable: exe ?? 'default channel',
  expectedAdapter: values.expect ?? null,
  evidence,
  samples: samples.length,
  results,
}
writeFileSync(join(out, 'matrix.json'), `${JSON.stringify(report, null, 2)}\n`)
console.log(JSON.stringify({ label, adapter: evidence.adapter, hardware: evidence.hardware }, null, 0))
writeFileSync(
  join(out, 'done.txt'),
  results.every((r) => r.passed) && evidence.hardware ? 'passed\n' : 'failed\n',
)
if (!results.every((r) => r.passed) || !evidence.hardware) process.exitCode = 1
