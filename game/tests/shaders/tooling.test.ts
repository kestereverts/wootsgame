// Regression checks for the shader tooling that need no GPU, browser, compiler or SSH.
import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isCurrent } from '../../gpu/fresh.ts'
import type { AdapterEvidence } from '../preview.ts'
import {
  captureProblems,
  coverageProblems,
  parseGates,
  parseJobs,
  parseRequire,
  type Result,
} from './compile.ts'
import { type Corpus, corpusSchema } from './corpus.ts'
import { determinism, oneLevelAllowed } from './determinism.ts'
import { bindingProblem, descriptorProblems, layoutStageProblems, parseTintBindings } from './gates.ts'
import {
  type CellOutcome,
  inheritedConflicts,
  parseEvidence,
  type Sample,
  suiteProblems,
  windowsRunProblems,
} from './matrix-evidence.ts'
import { batchScript, parseSelection, readStatus } from './matrix-windows.ts'
import { flickerScore, imageStats } from './numerics-hooks.ts'

const game = join(import.meta.dirname, '../..')

describe('numerics image checks', () => {
  const white = (width: number, height: number) => new Uint8ClampedArray(width * height * 4).fill(255)

  test('a single black pixel on white 1920 × 1080 is one speck', () => {
    const pixels = white(1920, 1080)
    pixels.fill(0, (400 * 1920 + 500) * 4, (400 * 1920 + 500) * 4 + 3)
    const stats = imageStats({ pixels, width: 1920, height: 1080 })
    expect([stats.specks, stats.black]).toEqual([1, 1])
    expect(imageStats({ pixels: white(1920, 1080), width: 1920, height: 1080 }).specks).toBe(0)
  })

  test('flicker needs frames of one size', () => {
    const frame = { pixels: white(8, 8), width: 8, height: 8 }
    expect(flickerScore([frame, frame, frame]).whole).toBe(0)
    expect(() => flickerScore([frame, { pixels: white(4, 4), width: 4, height: 4 }, frame])).toThrow('size')
  })
})

describe('compiler gate coverage', () => {
  const corpus = (): Corpus => ({
    schema: corpusSchema,
    profile: 'test',
    captured: '',
    build: { commit: 'abc', dirty: false },
    browser: 'test',
    device: { features: [], limits: {}, adapter: {}, wgslLanguageFeatures: [] },
    modules: {
      m: {
        file: 'modules/m.wgsl',
        bytes: 1,
        names: [],
        phases: [],
        entryPoints: { vertex: [], fragment: [], compute: ['main'] },
        code: '@compute @workgroup_size(1) fn main() {}',
      },
    },
    bindGroupLayouts: {},
    pipelines: [
      {
        id: 'p',
        kind: 'compute',
        async: true,
        count: 1,
        phases: [],
        descriptor: { layout: 'auto', compute: { module: 'm', entryPoint: 'main' } },
      },
    ],
  })
  const result = (gate: string, extra: Partial<Result>): Result => ({
    gate,
    status: 'pass',
    subject: '',
    messages: [],
    ...extra,
  })
  const use = { module: 'm', stage: 'compute' as const, entryPoint: 'main' }

  test('every selected gate must report on every subject', () => {
    const complete = [
      result('naga', { module: 'm' }),
      result('tint-hlsl', use),
      result('limits', use),
      result('limits', { pipelines: ['p'] }),
    ]
    expect(coverageProblems(corpus(), ['naga', 'tint-hlsl', 'limits'], complete)).toEqual([])
    // What --jobs 0 produced: the pooled gates silently returned nothing.
    expect(coverageProblems(corpus(), ['naga', 'tint-hlsl', 'limits'], complete.slice(2))).toEqual([
      'naga: 0 results for 1 subjects, missing m',
      'tint-hlsl: 0 results for 1 subjects, missing m:compute:main',
    ])
    expect(coverageProblems(corpus(), ['naga'], [result('naga', { status: 'unavailable' })])).toEqual([])
    const duplicate = [result('naga', { module: 'm' }), result('naga', { module: 'm' })]
    expect(coverageProblems(corpus(), ['naga'], duplicate)[0]).toContain('2 results for 1 subjects')
  })

  test('an empty or failed capture is not evidence', () => {
    const empty = corpus()
    empty.modules = {}
    empty.pipelines = []
    expect(captureProblems(empty)).toEqual(['the corpus has no modules', 'the corpus has no pipelines'])
    expect(coverageProblems(empty, ['limits', 'features'], [])).toEqual([
      'limits: nothing to check',
      'features: nothing to check',
    ])
    const failed = corpus()
    const [pipeline] = failed.pipelines
    if (pipeline) pipeline.failure = 'GPUValidationError'
    failed.device = null
    expect(captureProblems(failed)).toEqual([
      'the capture never observed device creation',
      'pipeline p failed in the browser: GPUValidationError',
    ])
    expect(captureProblems(corpus())).toEqual([])
  })

  test('options reject values that would skip work', () => {
    for (const bad of ['0', '-1', '1.5', 'NaN', '', 'four', '2000'])
      expect(() => parseJobs(bad)).toThrow('--jobs')
    expect(parseJobs('3')).toBe(3)
    expect(() => parseGates('')).toThrow('No gates')
    expect(() => parseGates(',')).toThrow('No gates')
    expect(() => parseRequire('')).toThrow('--require')
    expect(parseRequire(undefined)).toEqual([])
    const run = spawnSync(process.execPath, ['tests/shaders/compile.ts', '--jobs', '0', '--require', 'all'], {
      cwd: game,
      encoding: 'utf8',
    })
    expect(run.status).not.toBe(0)
    expect(run.stderr).toContain('--jobs must be')
  })
})

describe('binding and layout gates', () => {
  const [storage] =
    parseTintBindings(`Entry Point = main
\t[0][1]:
\t\t resource_type = WriteOnlyStorageTexture
\t\t dim = 2d
\t\t sampled_kind = Float
\t\t sampler_type = filtering
\t\t image_format = Rgba16Float
`).get('main') ?? []

  test('a storage texture must match the layout format', () => {
    if (!storage) throw new Error('No reflected binding')
    const entry = (format?: string) => ({
      binding: 1,
      visibility: 4,
      storageTexture: { access: 'write-only', viewDimension: '2d', ...(format ? { format } : {}) },
    })
    expect(bindingProblem(storage, entry('rgba16float'), 'compute')).toBe('')
    expect(bindingProblem(storage, entry('rgba8unorm'), 'compute')).toBe(
      'storage format rgba16float against layout rgba8unorm',
    )
    expect(bindingProblem(storage, entry(), 'compute')).toContain('no format')
    expect(bindingProblem({ ...storage, format: '' }, entry('rgba16float'), 'compute')).toContain(
      'not reflected',
    )
  })

  test('layout limits count every visible entry across groups', () => {
    const textures = (count: number, visibility: number) =>
      Array.from({ length: count }, (_, binding) => ({
        binding,
        visibility,
        texture: { sampleType: 'float' },
      }))
    const layouts = { a: textures(9, 2), b: textures(8, 3), c: textures(7, 1) }
    expect(layoutStageProblems(['a', 'b'], layouts)).toEqual([
      '17 entries visible to the fragment stage exceed maxSampledTexturesPerShaderStage 16',
    ])
    expect(layoutStageProblems(['a', 'c'], layouts)).toEqual([])
    expect(layoutStageProblems(['a', 'missing'], layouts)[0]).toContain('no recorded layout')
    expect(
      layoutStageProblems(['x'], { x: [{ binding: 0, visibility: 2, externalTexture: {} }] })[0],
    ).toContain('unreviewed')
    expect(descriptorProblems({ layout: ['a', 'b'] }, layouts)).toHaveLength(1)
    expect(descriptorProblems({ layout: 'auto' }, layouts)).toEqual([])
    expect(descriptorProblems({ layout: 7 }, layouts)[0]).toContain('neither auto nor recorded')
  })
})

describe('hardware matrix evidence', () => {
  const adapter = (extra: Partial<AdapterEvidence>): AdapterEvidence => ({
    browser: 'chromium',
    version: '159',
    vendor: 'apple',
    architecture: 'metal-3',
    description: '',
    fallback: false,
    ...extra,
  })
  const mac = { platform: 'darwin', browser: 'chrome' as const, samples: [], macGpus: ['Apple M5'] }

  test('SwiftShader on an M5 is not Apple or Intel hardware', () => {
    // The log of WEBGPU_SOFTWARE=1 bun tests/shaders/matrix.ts --expect intel --suites library.
    const log =
      'Shader library\nGPU_EVIDENCE {"browser":"chromium","version":"159","vendor":"google","architecture":"swiftshader","description":"","fallback":true}\n'
    const adapters = parseEvidence(log)
    expect(adapters).toHaveLength(1)
    expect(suiteProblems({ ...mac, expect: 'intel', adapters })).toEqual([
      'fallback adapter swiftshader',
      'adapter vendor google, expected intel',
      'the only GPU is Apple M5, expected intel',
    ])
    expect(suiteProblems({ ...mac, expect: 'apple', adapters })).toContain('fallback adapter swiftshader')
    expect(inheritedConflicts({ WEBGPU_SOFTWARE: '1' }, 'chrome')).toHaveLength(1)
    expect(inheritedConflicts({ WEBGPU_BROWSER: 'firefox', WEBGPU_CHROME: '/x' }, 'chrome')).toHaveLength(2)
    expect(inheritedConflicts({ WEBGPU_BROWSER: 'firefox' }, 'firefox')).toEqual([])
  })

  test('each suite needs its own evidence, from the requested browser', () => {
    expect(suiteProblems({ ...mac, expect: 'apple', adapters: [] })).toEqual([
      'no adapter evidence in the log',
    ])
    expect(suiteProblems({ ...mac, expect: 'apple', adapters: [adapter({})] })).toEqual([])
    const firefox = adapter({ browser: 'firefox', vendor: '', architecture: '' })
    expect(suiteProblems({ ...mac, browser: 'firefox', expect: 'apple', adapters: [firefox] })).toEqual([])
    expect(suiteProblems({ ...mac, expect: 'apple', adapters: [firefox] })).toEqual([
      'ran in firefox, not chrome',
    ])
    expect(suiteProblems({ ...mac, expect: 'apple', adapters: [adapter({ fallback: null })] })).toEqual([
      'fallback status undisclosed',
    ])
  })

  test('Windows evidence is the top adapter while that suite ran', () => {
    const sample = (luid: string, description: string, software: boolean, committedMiB: number): Sample => ({
      time: '',
      processes: 3,
      adapters: { [luid]: { description, vendorId: '', software } },
      usage: { [luid]: { committedMiB, processes: 2 } },
    })
    const win = { platform: 'win32', browser: 'firefox' as const, expect: 'intel', macGpus: [] }
    const firefox = [adapter({ browser: 'firefox', vendor: '' })]
    const uhd = sample('0x0_0x1', 'Intel(R) UHD Graphics 770', false, 1020)
    const rtx = sample('0x0_0x2', 'NVIDIA GeForce RTX 5080', false, 111)
    expect(suiteProblems({ ...win, adapters: firefox, samples: [uhd, rtx] })).toEqual([])
    expect(suiteProblems({ ...win, adapters: firefox, samples: [] })).toEqual([
      'no GPU memory sample while the suite ran',
    ])
    expect(suiteProblems({ ...win, expect: 'nvidia', adapters: firefox, samples: [uhd, rtx] })).toEqual([
      'top adapter Intel(R) UHD Graphics 770, expected nvidia',
    ])
    const basic = sample('0x0_0x3', 'Microsoft Basic Render Driver', true, 2000)
    expect(suiteProblems({ ...win, adapters: firefox, samples: [uhd, basic] })[0]).toContain(
      'software or idle',
    )
  })
})

describe('Windows matrix runner', () => {
  const selection = parseSelection({
    cells: 'firefox:intel,chrome:nvidia',
    suites: 'numerics,library',
    presets: 'high',
    sessions: 'practice',
    timeout: '30',
  })
  const work = 'C:\\Users\\me\\AppData\\Local\\Temp\\woots-matrix-20261218120000'
  const executables = [`${work}\\firefox-intel\\firefox.exe`, `${work}\\chrome-nvidia\\chrome.exe`]
  const script = (commit = 'a'.repeat(64)) =>
    batchScript({ work, bunExe: `${work}\\bun\\bun.exe`, commit, dirty: false, selection, executables })

  test('selections are validated before they reach the batch file', () => {
    for (const bad of [
      { suites: 'library&calc' },
      { suites: '' },
      { presets: 'high,ultra' },
      { sessions: 'practice|x' },
      { cells: 'firefox:intel:x' },
      { cells: 'edge:intel' },
      { cells: 'firefox:intel,firefox:intel' },
      { timeout: '0' },
      { timeout: '2.5' },
      { timeout: 'NaN' },
    ])
      expect(() =>
        parseSelection({
          cells: 'firefox:intel',
          suites: 'library',
          presets: 'high',
          sessions: 'practice',
          timeout: '9',
          ...bad,
        }),
      ).toThrow()
    expect(() =>
      batchScript({
        work: 'C:\\w&x',
        bunExe: 'C:\\b.exe',
        commit: 'a'.repeat(40),
        dirty: false,
        selection,
        executables,
      }),
    ).toThrow('Unsafe')
    expect(() => script('abc')).toThrow('Bad commit')
    expect(() =>
      batchScript({
        work,
        bunExe: `${work}\\bun.exe`,
        commit: 'a'.repeat(40),
        dirty: true,
        selection,
        executables: ['C:\\Program Files\\Mozilla Firefox\\firefox.exe', executables[1] ?? ''],
      }),
    ).toThrow('not inside')
  })

  test('the batch records every exit code and writes finished.txt last', () => {
    const lines = script().split('\r\n')
    expect(lines.filter((l) => l.includes('.status" echo %ERRORLEVEL%'))).toHaveLength(3)
    const install = lines.findIndex((l) => l.includes('install --frozen-lockfile'))
    expect(lines[install + 1]).toBe(`>"${work}\\install.status" echo %ERRORLEVEL%`)
    expect(lines[install + 2]).toBe('if errorlevel 1 goto finish')
    const cell = lines.findIndex((l) => l.includes('--label windows-firefox-intel'))
    expect(lines[cell]).toContain('--suites numerics,library --presets high --sessions practice')
    expect(lines[cell + 1]).toBe(`>"${work}\\windows-firefox-intel.status" echo %ERRORLEVEL%`)
    expect(lines.slice(-3)).toEqual([':finish', `>"${work}\\finished.txt" echo finished`, ''])
    expect(lines.filter((l) => l.includes('finished.txt'))).toHaveLength(1)
  })

  const report = (overrides: Record<string, unknown> = {}) =>
    JSON.stringify({
      label: 'windows-firefox-intel',
      browser: 'firefox',
      expectedAdapter: 'intel',
      presets: ['high'],
      sessions: ['practice'],
      passed: true,
      results: [
        { name: 'numerics', passed: true, exitCode: 0, problems: [] },
        { name: 'library', passed: true, exitCode: 0, problems: [] },
      ],
      ...overrides,
    })
  const cell = (extra: Partial<CellOutcome> = {}): CellOutcome => ({
    label: 'windows-firefox-intel',
    browser: 'firefox',
    gpu: 'intel',
    status: 0,
    report: report(),
    ...extra,
  })
  const run = (cells: CellOutcome[], extra = {}) =>
    windowsRunProblems({
      finished: true,
      install: 0,
      suites: ['numerics', 'library'],
      presets: ['high'],
      sessions: ['practice'],
      cells,
      ...extra,
    })

  test('only a complete, consistent, passing run passes', () => {
    expect(run([cell()])).toEqual([])
    expect(run([cell()], { finished: false })).toEqual(['timed out before the batch finished'])
    expect(run([cell()], { install: null })).toEqual(['bun install recorded no exit code'])
    expect(run([cell()], { install: 1 })).toEqual(['bun install exited 1'])
    expect(readStatus('0\r\n')).toBe(0)
    expect(readStatus('ECHO is off.')).toBeNull()
    expect(readStatus('')).toBeNull()
    expect(readStatus(null)).toBeNull()
    const label = 'windows-firefox-intel'
    expect(run([cell({ status: null })])).toContain(`${label}: no exit code recorded`)
    expect(run([cell({ status: 1 })])).toContain(`${label}: matrix.ts exited 1`)
    expect(run([cell({ report: null })])).toEqual([`${label}: no matrix.json`])
    expect(run([cell({ report: '{"label":' })])).toEqual([`${label}: matrix.json is not JSON`])
    expect(run([cell({ report: report({ presets: undefined }) })])).toEqual([
      `${label}: matrix.json lacks presets or sessions`,
    ])
    expect(run([cell({ report: report({ results: [{ name: 'library' }] }) })])).toEqual([
      `${label}: matrix.json has a malformed suite result`,
    ])
    expect(run([cell({ report: report({ browser: 'chrome', expectedAdapter: 'nvidia' }) })])).toEqual([
      `${label}: report browser chrome, expected firefox`,
      `${label}: report expected nvidia, not intel`,
    ])
    expect(run([cell({ report: report({ presets: ['low'], sessions: ['speedrun'] }) })])).toEqual([
      `${label}: presets low instead of high`,
      `${label}: sessions speedrun instead of practice`,
    ])
    const failed = { name: 'library', passed: false, exitCode: 1, problems: ['fallback adapter'] }
    const numerics = { name: 'numerics', passed: true, exitCode: 0, problems: [] }
    expect(run([cell({ report: report({ results: [numerics] }) })])).toEqual([
      `${label}: suites numerics instead of numerics,library`,
    ])
    expect(run([cell({ report: report({ results: [numerics, failed] }) })])).toEqual([
      `${label}: library failed: fallback adapter`,
      `${label}: verdict passed although a suite failed`,
    ])
    const claims = { name: 'library', passed: true, exitCode: 3, problems: [] }
    expect(run([cell({ report: report({ results: [numerics, claims] }) })])).toEqual([
      `${label}: library claims to pass with exit code 3 and 0 problems`,
    ])
    expect(run([cell({ status: 1 })])).toContain(`${label}: report passed but matrix.ts did not exit 0`)
  })
})

describe('frozen-frame determinism', () => {
  const channels = 1920 * 1080 * 4

  test('exact everywhere unless NVIDIA on Windows at High is verified', () => {
    const allowed = (platform: string, preset: string, vendor: string, matrixVendor?: string) =>
      oneLevelAllowed({ platform, preset, vendor, matrixVendor })
    expect(allowed('win32', 'high', 'nvidia')).toBe(true)
    expect(allowed('win32', 'high', 'NVIDIA', 'intel')).toBe(true)
    // Firefox discloses no vendor: only the hardware matrix's verified expectation counts.
    expect(allowed('win32', 'high', '', 'nvidia')).toBe(true)
    expect(allowed('win32', 'high', '')).toBe(false)
    expect(allowed('win32', 'high', 'intel', 'nvidia')).toBe(false)
    for (const preset of ['medium', 'low']) expect(allowed('win32', preset, 'nvidia', 'nvidia')).toBe(false)
    expect(allowed('darwin', 'high', 'nvidia', 'nvidia')).toBe(false)
    expect(allowed('linux', 'high', 'nvidia', 'nvidia')).toBe(false)
    expect(determinism({ differing: 0, largest: 0, channels }, false)).toBe('exact')
    expect(determinism({ differing: 1, largest: 1, channels }, false)).toBe('failed')
  })

  test('the allowance is one level in sparse channels, nothing more', () => {
    // The Windows RTX 5080 observations: 1 to 16 channels, one level each.
    for (const differing of [1, 4, 16, 64])
      expect(determinism({ differing, largest: 1, channels }, true)).toBe('tolerated')
    expect(determinism({ differing: 65, largest: 1, channels }, true)).toBe('failed')
    expect(determinism({ differing: 1, largest: 2, channels }, true)).toBe('failed')
    expect(determinism({ differing: -1, largest: 0, channels }, true)).toBe('failed')
    // At most one in 100,000: a small frame allows fewer.
    expect(determinism({ differing: 30, largest: 1, channels: 1144 * 643 * 4 }, true)).toBe('failed')
    expect(determinism({ differing: 29, largest: 1, channels: 1144 * 643 * 4 }, true)).toBe('tolerated')
  })
})

describe('Bangkok carriage glass', () => {
  // Windows RTX 5080, Chrome 159 and Firefox 162: High, manual scenic camera, first train at 36 s.
  // Two MSAA sweep steps wrote NaN RGBA at (841, 34) and (842, 34). Mesh bisection isolated the
  // carriage glass. There |ray.z| of the normalized eye ray is within 1e-8 of 1, so f32 rounding
  // can push 1 - vn below zero, and pow of a negative base is NaN.
  const source = readFileSync(join(game, 'src/bangkok/commuter.ts'), 'utf8')
  const f = Math.fround
  const opacity = (vn: number, rain: number) => {
    const glance = Math.max(f(1 - vn), 0)
    return f(f(0.29 + f(0.5 * f(f(glance * glance) * glance))) + f(rain * 0.36))
  }

  test('the grazing term clamps its base before cubing it', () => {
    expect(source).toContain('let glance = max(1.0 - vn, 0.0);')
    expect(source).toContain('let opacity = 0.29 + 0.5 * glance * glance * glance + rain.y * 0.36;')
    expect(source).not.toMatch(/pow\(\s*1\.0\s*-\s*vn/)
  })

  test('just above 1, the clamped term is zero, not NaN; inside the domain it is the cube', () => {
    const above = f(1 + 2 ** -23)
    expect(f(1 - above)).toBeLessThan(0)
    // What pow(1 - vn, 3) evaluates to in the shader: exp2(3 * log2(base)).
    expect(2 ** (3 * Math.log2(f(1 - above)))).toBeNaN()
    expect(opacity(above, 0)).toBe(f(0.29))
    expect(opacity(1, 0.1)).toBe(opacity(above, 0.1))
    for (const vn of [0, 0.25, 0.5, 0.9999999873])
      expect(Math.abs(opacity(vn, 0) - (0.29 + 0.5 * (1 - vn) ** 3))).toBeLessThan(1e-6)
  })
})

describe('generated file freshness', () => {
  test('CRLF line ends pass, any other difference fails', () => {
    const generated = '// Generated\nexport const a = "fn a() {}\\n"\n'
    expect(isCurrent(generated, generated)).toBe(true)
    expect(isCurrent(generated.replaceAll('\n', '\r\n'), generated)).toBe(true)
    expect(isCurrent(generated.replaceAll('\n', '\r\n').replace('a()', 'b()'), generated)).toBe(false)
    expect(isCurrent(generated.replaceAll('\n', '\r'), generated)).toBe(false)
    expect(isCurrent(`${generated}\n`, generated)).toBe(false)
    expect(isCurrent(null, generated)).toBe(false)
  })
})
