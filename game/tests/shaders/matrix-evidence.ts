// What counts as hardware evidence in the matrix. Pure, so bun test can check it without a GPU.
import type { AdapterEvidence } from '../preview.ts'

export const evidenceTag = 'GPU_EVIDENCE'
export const matrixSuites = ['capture', 'numerics', 'library', 'webgl', 'webgl-start'] as const
export const matrixPresets = ['low', 'medium', 'high'] as const
export const matrixSessions = ['speedrun', 'practice'] as const
export const matrixBrowsers = ['chrome', 'firefox'] as const
export const matrixVendors = ['apple', 'intel', 'nvidia', 'amd'] as const
export type Suite = (typeof matrixSuites)[number]
export type MatrixBrowser = (typeof matrixBrowsers)[number]

/** Split a comma list and require every item to be one of `allowed`. */
export function pickList<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  what: string,
): T[] {
  const items = (value ?? '').split(',').filter(Boolean)
  if (!items.length) throw new Error(`No ${what} selected`)
  const picked = items.map((item) => {
    const found = allowed.find((a) => a === item)
    if (!found) throw new Error(`Unknown ${what} ${JSON.stringify(item)}; choose from ${allowed.join(', ')}`)
    return found
  })
  if (new Set(picked).size !== picked.length) throw new Error(`Repeated ${what} in ${value}`)
  return picked
}

export function pickOne<T extends string>(value: string | undefined, allowed: readonly T[], what: string): T {
  const found = allowed.find((a) => a === value)
  if (!found) throw new Error(`Unknown ${what} ${JSON.stringify(value)}; choose from ${allowed.join(', ')}`)
  return found
}

/**
 * Inherited settings that would make the matrix test something other than what it reports:
 * a software or core device, or a different browser or executable than --browser and --exe.
 */
export function inheritedConflicts(env: Record<string, string | undefined>, browser: MatrixBrowser) {
  const conflicts: string[] = []
  if (env.WEBGPU_SOFTWARE === '1')
    conflicts.push('WEBGPU_SOFTWARE=1 selects SwiftShader, not the hardware GPU')
  if (env.WEBGPU_CORE === '1') conflicts.push('WEBGPU_CORE=1 changes the requested features and limits')
  if (env.WEBGPU_BROWSER && env.WEBGPU_BROWSER !== browser)
    conflicts.push(`WEBGPU_BROWSER=${env.WEBGPU_BROWSER} contradicts --browser ${browser}`)
  for (const name of ['WEBGPU_CHROME', 'WEBGPU_FIREFOX'])
    if (env[name]) conflicts.push(`${name} is set; pass the executable with --exe instead`)
  return conflicts
}

/** The adapter lines a suite printed through preview.ts reportAdapter. */
export function parseEvidence(log: string): AdapterEvidence[] {
  const found: AdapterEvidence[] = []
  for (const line of log.split('\n')) {
    if (!line.startsWith(`${evidenceTag} `)) continue
    const parsed: unknown = JSON.parse(line.slice(evidenceTag.length + 1))
    if (!parsed || typeof parsed !== 'object') continue
    const text = (key: string) => {
      const value: unknown = Reflect.get(parsed, key)
      return typeof value === 'string' ? value : ''
    }
    const fallback: unknown = Reflect.get(parsed, 'fallback')
    found.push({
      browser: text('browser'),
      version: text('version'),
      vendor: text('vendor'),
      architecture: text('architecture'),
      description: text('description'),
      fallback: typeof fallback === 'boolean' ? fallback : null,
    })
  }
  return found
}

export interface Sample {
  time: string
  processes: number
  adapters: Record<string, { description: string; vendorId: string; software: boolean }>
  usage: Record<string, { committedMiB: number; processes: number }>
}

/** Windows: the adapter with the most GPU memory committed by the browser copy's processes. */
export function windowsAdapters(samples: Sample[]) {
  const totals = new Map<
    string,
    { luid: string; committed: number; description: string; software: boolean }
  >()
  for (const sample of samples)
    for (const [luid, use] of Object.entries(sample.usage)) {
      const adapter = sample.adapters[luid]
      const entry = totals.get(luid) ?? {
        luid,
        committed: 0,
        description: adapter?.description ?? luid,
        software: adapter?.software ?? true,
      }
      entry.committed = Math.max(entry.committed, use.committedMiB)
      totals.set(luid, entry)
    }
  return [...totals.values()].sort((a, b) => b.committed - a.committed)
}

const browserTypes: Record<MatrixBrowser, string> = { chrome: 'chromium', firefox: 'firefox' }

export interface SuiteCheck {
  platform: string
  browser: MatrixBrowser
  /** The vendor the run must show: --expect, or Apple on macOS. */
  expect: string | null
  adapters: AdapterEvidence[]
  /** Windows memory samples taken while this suite ran. */
  samples: Sample[]
  /** macOS: the GPUs system_profiler lists. */
  macGpus: string[]
}

/** Why a suite's run does not prove the expected hardware adapter did the work. Empty: it does. */
export function suiteProblems(check: SuiteCheck) {
  const problems: string[] = []
  const expect = check.expect?.toLowerCase() ?? null
  if (!check.adapters.length) problems.push('no adapter evidence in the log')
  for (const adapter of check.adapters) {
    if (adapter.browser !== browserTypes[check.browser])
      problems.push(`ran in ${adapter.browser || 'an unknown browser'}, not ${check.browser}`)
    if (adapter.fallback !== false)
      problems.push(
        adapter.fallback
          ? `fallback adapter ${adapter.architecture || adapter.vendor}`
          : 'fallback status undisclosed',
      )
    if (expect && adapter.vendor && !adapter.vendor.toLowerCase().includes(expect))
      problems.push(`adapter vendor ${adapter.vendor}, expected ${expect}`)
  }
  if (check.platform === 'darwin') {
    // A disclosed vendor is checked above. Firefox discloses none, so the only GPU present decides.
    if (check.macGpus.length !== 1) problems.push(`system_profiler lists ${check.macGpus.length} GPUs`)
    else if (expect && !check.macGpus[0]?.toLowerCase().includes(expect))
      problems.push(`the only GPU is ${check.macGpus[0]}, expected ${expect}`)
  } else if (check.platform === 'win32') {
    const [top] = windowsAdapters(check.samples)
    if (!top) problems.push('no GPU memory sample while the suite ran')
    else {
      if (top.software || top.committed <= 16)
        problems.push(`top adapter ${top.description} is software or idle (${top.committed} MiB)`)
      if (expect && !top.description.toLowerCase().includes(expect))
        problems.push(`top adapter ${top.description}, expected ${expect}`)
    }
  } else if (check.adapters.some((a) => !a.vendor))
    problems.push(`no independent adapter evidence on ${check.platform}`)
  return [...new Set(problems)]
}

export interface MatrixReport {
  label: string
  browser: string
  expectedAdapter: string | null
  presets: string[]
  sessions: string[]
  passed: boolean
  results: { name: string; passed: boolean; exitCode: number | null; problems: string[] }[]
}

/** Read a matrix.json as written by matrix.ts, or explain why it is unusable. */
export function readMatrixReport(text: string): MatrixReport | string {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return 'matrix.json is not JSON'
  }
  if (!parsed || typeof parsed !== 'object') return 'matrix.json is not an object'
  const get = (key: string): unknown => Reflect.get(parsed, key)
  const label = get('label'),
    browser = get('browser'),
    expected = get('expectedAdapter'),
    passed = get('passed'),
    results = get('results')
  if (typeof label !== 'string' || typeof browser !== 'string' || typeof passed !== 'boolean')
    return 'matrix.json lacks label, browser or passed'
  if (expected !== null && typeof expected !== 'string') return 'matrix.json has a bad expectedAdapter'
  if (!Array.isArray(results)) return 'matrix.json lacks results'
  const list = (value: unknown) =>
    Array.isArray(value) && value.every((v) => typeof v === 'string') ? value.map(String) : null
  const presets = list(get('presets')),
    sessions = list(get('sessions'))
  if (!presets || !sessions) return 'matrix.json lacks presets or sessions'
  const read: MatrixReport['results'] = []
  for (const result of results) {
    const name: unknown = result && typeof result === 'object' ? Reflect.get(result, 'name') : undefined
    const ok: unknown = result && typeof result === 'object' ? Reflect.get(result, 'passed') : undefined
    const problems: unknown =
      result && typeof result === 'object' ? Reflect.get(result, 'problems') : undefined
    const exitCode: unknown =
      result && typeof result === 'object' ? Reflect.get(result, 'exitCode') : undefined
    const messages = list(problems)
    if (typeof name !== 'string' || typeof ok !== 'boolean' || !messages)
      return 'matrix.json has a malformed suite result'
    read.push({
      name,
      passed: ok,
      exitCode: typeof exitCode === 'number' ? exitCode : null,
      problems: messages,
    })
  }
  return { label, browser, expectedAdapter: expected, presets, sessions, passed, results: read }
}

export interface CellOutcome {
  label: string
  browser: MatrixBrowser
  gpu: string
  /** The exit code the batch recorded, or null if it never wrote one. */
  status: number | null
  /** matrix.json text, or null if it was not retrieved. */
  report: string | null
}

/** Every reason a Windows matrix run did not pass. Empty only when every cell passed in full. */
export function windowsRunProblems(run: {
  finished: boolean
  install: number | null
  suites: Suite[]
  presets: string[]
  sessions: string[]
  cells: CellOutcome[]
}) {
  const problems: string[] = []
  if (!run.finished) problems.push('timed out before the batch finished')
  if (run.install === null) problems.push('bun install recorded no exit code')
  else if (run.install !== 0) problems.push(`bun install exited ${run.install}`)
  for (const cell of run.cells) {
    const fail = (message: string) => problems.push(`${cell.label}: ${message}`)
    if (cell.status === null) fail('no exit code recorded')
    else if (cell.status !== 0) fail(`matrix.ts exited ${cell.status}`)
    if (cell.report === null) {
      fail('no matrix.json')
      continue
    }
    const report = readMatrixReport(cell.report)
    if (typeof report === 'string') {
      fail(report)
      continue
    }
    if (report.label !== cell.label) fail(`report is for ${report.label}`)
    if (report.browser !== cell.browser) fail(`report browser ${report.browser}, expected ${cell.browser}`)
    if (report.expectedAdapter !== cell.gpu)
      fail(`report expected ${report.expectedAdapter}, not ${cell.gpu}`)
    const same = (a: string[], b: string[]) => a.join(',') === b.join(',')
    const names = report.results.map((r) => r.name)
    if (!same(names, run.suites)) fail(`suites ${names.join(',')} instead of ${run.suites.join(',')}`)
    if (!same(report.presets, run.presets))
      fail(`presets ${report.presets.join(',')} instead of ${run.presets.join(',')}`)
    if (!same(report.sessions, run.sessions))
      fail(`sessions ${report.sessions.join(',')} instead of ${run.sessions.join(',')}`)
    for (const result of report.results) {
      if (!result.passed)
        fail(`${result.name} failed${result.problems.length ? `: ${result.problems.join('; ')}` : ''}`)
      else if (result.problems.length || result.exitCode !== 0)
        fail(
          `${result.name} claims to pass with exit code ${result.exitCode} and ${result.problems.length} problems`,
        )
    }
    if (!report.passed) fail('verdict failed')
    else if (report.results.some((r) => !r.passed)) fail('verdict passed although a suite failed')
    if (report.passed && cell.status !== 0) fail('report passed but matrix.ts did not exit 0')
  }
  return problems
}
