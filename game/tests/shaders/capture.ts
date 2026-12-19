// Capture the production WGSL corpus. Build first, then run
//   bun tests/shaders/capture.ts [--profile name] [--presets low,medium,high] [--out dir]
// WEBGPU_CORE=1 requests no optional features and default limits.
// WEBGPU_SOFTWARE=1 uses SwiftShader. --device-profile reproduces another browser's features.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import type { Entity } from 'playcanvas'
import type { Page } from 'playwright-core'
import { recordKey } from '../../src/records.ts'
import { hz } from '../../src/simulation/harvest.ts'
import { currentNight, currentSpeedrun } from '../bangkok-route.ts'
import { inspect } from '../preview.ts'
import {
  type Corpus,
  type CorpusPipeline,
  corpusSchema,
  readDeviceProfile,
  stageEntryPoints,
  writeCorpus,
} from './corpus.ts'
import { type Capture, type FeatureSet, installCaptureHooks, type SerializedValue } from './hooks.ts'

const { values } = parseArgs({
  options: {
    profile: { type: 'string' },
    presets: { type: 'string', default: 'low,medium,high' },
    out: { type: 'string' },
    sessions: { type: 'string', default: 'speedrun,practice' },
    'device-profile': { type: 'string' },
  },
})
const core = process.env.WEBGPU_CORE === '1'
const firefoxBrowser = process.env.WEBGPU_BROWSER === 'firefox'
// Reproduce another browser's WGSL from its recorded features, e.g. tests/shaders/devices/firefox-162-macos.json.
const allowedFeatures: FeatureSet | null = values['device-profile']
  ? readDeviceProfile(resolve(values['device-profile']))
  : null
const software = process.env.WEBGPU_SOFTWARE === '1'
const profile =
  values.profile ??
  `${firefoxBrowser ? 'firefox' : 'chrome'}-${software ? 'software' : 'hardware'}-${core ? 'core' : allowedFeatures ? 'emulated' : 'full'}`
if (!/^[\w.-]+$/.test(profile)) throw new Error(`Invalid profile name ${profile}`)
const out = resolve(values.out ?? join(import.meta.dirname, '../../.shader-corpus', profile))
const presets = (values.presets ?? '').split(',').filter(Boolean)
const sessions = (values.sessions ?? '').split(',').filter(Boolean)
if (!presets.length || !sessions.length) throw new Error('Choose at least one preset and one session')
for (const preset of presets) if (!['low', 'medium', 'high'].includes(preset)) throw new Error(preset)
for (const session of sessions) if (!['speedrun', 'practice'].includes(session)) throw new Error(session)

// A copy on a test machine may lack .git. Its runner passes the source commit instead.
function buildIdentity() {
  try {
    return {
      commit: execFileSync('git', ['rev-parse', 'HEAD'], { stdio: 'pipe' }).toString().trim(),
      dirty:
        execFileSync('git', ['status', '--porcelain', '--', '.'], { stdio: 'pipe' }).toString().trim()
          .length > 0,
    }
  } catch {
    const commit = process.env.SHADER_BUILD_COMMIT
    if (!commit) throw new Error('No git checkout. Set SHADER_BUILD_COMMIT to the source revision.')
    return { commit, dirty: process.env.SHADER_BUILD_DIRTY === '1' }
  }
}

const trace = currentSpeedrun()
const fieldTicks = trace.fieldTicks ?? 0
if (!fieldTicks) throw new Error('Missing field split')
const busEnd = trace.ticks - currentNight.ticks

/** Evidence that each job, camera and photo view actually rendered. */
interface Visit {
  label: string
  root: string
  ticks: number
  poses: number
  trail: string[]
  photo: boolean
  photoPoses: number
  requests: number
}

/** Cameras each job offers, from nextCamera in main.ts. Photo needs a city or Bangkok. */
const expectedPoses: Record<string, { poses: number; photo: boolean }> = {
  field: { poses: 3, photo: false },
  bus: { poses: 5, photo: true },
  bangkok: { poses: 4, photo: true },
}

async function drive(page: Page, session: string, preset: string) {
  return page.evaluate(
    async ({ session, preset, fieldTicks, busEnd, hz }) => {
      const app = window.landscape
      const capture = window.shaderCapture
      const clock = document.getElementById('clock')
      const photoScreen = document.getElementById('photo')
      const player = app.root.findByName('Player') as Entity | null
      if (!capture || !clock || !photoScreen || !player) throw new Error('Capture hooks or HUD missing')
      const visits: Visit[] = []
      const frame = () =>
        new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Capture frame timed out')), 120000)
          app.once('frameend', () => {
            clearTimeout(timeout)
            resolve()
          })
        })
      const frames = async (n: number) => {
        for (let i = 0; i < n; i++) await frame()
      }
      const key = (code: string, type: 'keydown' | 'keyup') =>
        window.dispatchEvent(new KeyboardEvent(type, { code }))
      const press = (code: string) => {
        key(code, 'keydown')
        key(code, 'keyup')
      }
      const click = (selector: string) => {
        const button = document.querySelector<HTMLButtonElement>(selector)
        if (!button || button.hidden) throw new Error(`Missing ${selector}`)
        button.click()
      }
      const ticks = () =>
        Math.round((Number(clock.textContent?.slice(0, 2)) * 60 + Number(clock.textContent?.slice(3))) * hz)
      const until = async (label: string, done: () => boolean, seconds = 300) => {
        const start = performance.now()
        while (!done()) {
          if (performance.now() - start > seconds * 1000) throw new Error(`Timed out: ${label}`)
          await frame()
        }
      }
      const enabled = (root: string) => !!app.root.findByName(root)?.enabled
      const shown = (root: string) => enabled(root) && !!document.getElementById('cityLoad')?.hidden
      // The warm-up renders into targets named 'Pipeline warm-up' and destroys them when every
      // stage is submitted and no request is pending. Require at least one new warm-up request.
      const warmed = async (label: string, since: number) =>
        until(`${label} warm-up`, () => {
          const a = capture.activity()
          return a.warmRequests > since && a.warmTargets === 0 && a.pending === 0
        })
      const pose = () => {
        const p = player.getPosition()
        const r = player.getRotation()
        return [p.x, p.y, p.z, r.x, r.y, r.z, r.w, player.camera?.fov ?? 0].map((v) => v.toFixed(3)).join(',')
      }
      // Freeze the clock so each pose difference comes from a camera change.
      const views = async (label: string, root: string, photo: boolean) => {
        const before = capture.activity().requests
        app.timeScale = 0
        const poses = new Set<string>()
        const trail: string[] = []
        for (let i = 0; i < 6; i++) {
          capture.phase = `${preset}/${session}/${label}/camera-${i}`
          await frames(12)
          poses.add(pose())
          trail.push(pose())
          press('KeyC')
        }
        const photoPoses = new Set<string>()
        let opened = false
        if (photo) {
          capture.phase = `${preset}/${session}/${label}/photo`
          press('KeyV')
          await frames(12)
          opened = !photoScreen.hidden
          for (let i = 0; i < 6 && opened; i++) {
            press('KeyC')
            await frames(12)
            photoPoses.add(pose())
          }
          press('KeyV')
          await frames(6)
          capture.phase = `${preset}/${session}/${label}/photo-kerb`
          key('ShiftLeft', 'keydown')
          press('KeyV')
          await frames(12)
          photoPoses.add(pose())
          key('ShiftLeft', 'keyup')
          press('KeyV')
          await frames(6)
        }
        app.timeScale = 1
        visits.push({
          label,
          root,
          ticks: ticks(),
          poses: poses.size,
          trail,
          photo: opened,
          photoPoses: photoPoses.size,
          requests: capture.activity().requests - before,
        })
      }
      const jump = async (target: number) => {
        app.timeScale = 0
        await frame()
        const skip = target - ticks()
        if (skip <= 0) throw new Error(`Already past tick ${target}`)
        app.fire('update', (skip + 1e-6) / hz)
        await frames(4)
        app.timeScale = 1
      }
      capture.phase = `${preset}/${session}/menu`
      await frames(36)
      if (session === 'speedrun') {
        click('#home [data-do=records]')
        await until('saved speedrun', () => !!document.querySelector('[data-do=watchSpeedrun]:not([hidden])'))
        click('[data-do=watchSpeedrun]')
        app.timeScale = 1
        capture.phase = `${preset}/${session}/field`
        await until('field', () => shown('Gutland'))
        await warmed('Line 10', 0)
        await views('field', 'Gutland', false)
        const busWarm = capture.activity().warmRequests
        await jump(fieldTicks - 2 * hz)
        capture.phase = `${preset}/${session}/bus-handover`
        await until('bus', () => shown('Luxembourg City'))
        await views('bus', 'Luxembourg City', true)
        capture.phase = `${preset}/${session}/bus`
        await warmed('Bangkok', busWarm)
        await jump(busEnd - 2 * hz)
        capture.phase = `${preset}/${session}/bike-handover`
        await until('bangkok', () => shown('Bangkok'))
        await views('bangkok', 'Bangkok', true)
        for (const seconds of [36, 143]) {
          await jump(busEnd + seconds * hz)
          await views(`bangkok-${seconds}s`, 'Bangkok', true)
        }
      } else {
        for (const [action, root, label] of [
          ['harvest', 'Gutland', 'field'],
          ['bus', 'Luxembourg City', 'bus'],
          ['bangkok', 'Bangkok', 'bangkok'],
        ] as const) {
          capture.phase = `${preset}/${session}/${label}`
          click('#home [data-do=practice]')
          click(`[data-do=${action}]`)
          await until(label, () => shown(root))
          await frames(30)
          await views(label, root, label !== 'field')
          click('#playing [data-do=pause]')
          click('#pause [data-do=home]')
          await frames(12)
        }
      }
      capture.phase = 'done'
      await until('idle', () => capture.activity().pending === 0, 60)
      return { visits, capture: capture.drain() }
    },
    { session, preset, fieldTicks, busEnd, hz },
  )
}

/** Fail the capture unless every expected view was actually reached. */
function checkVisits(preset: string, session: string, visits: Visit[]) {
  const problems: string[] = []
  const expected =
    session === 'speedrun'
      ? ['field', 'bus', 'bangkok', 'bangkok-36s', 'bangkok-143s']
      : ['field', 'bus', 'bangkok']
  for (const label of expected) {
    const visit = visits.find((v) => v.label === label)
    const job = label.split('-')[0] ?? label
    const want = expectedPoses[job]
    if (!visit || !want) {
      problems.push(`${label}: not visited`)
      continue
    }
    if (visit.poses < want.poses)
      problems.push(`${label}: ${visit.poses} of ${want.poses} camera poses\n  ${visit.trail.join('\n  ')}`)
    if (want.photo && !visit.photo) problems.push(`${label}: photo mode did not open`)
    if (want.photo && visit.photoPoses < 3) problems.push(`${label}: ${visit.photoPoses} photo poses`)
  }
  if (problems.length) throw new Error(`Incomplete ${preset}/${session} capture:\n${problems.join('\n')}`)
}

const sha = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)

function remap(value: SerializedValue, modules: string[], layouts: string[][]): SerializedValue {
  if (Array.isArray(value)) return value.map((v) => remap(v, modules, layouts))
  if (value && typeof value === 'object') {
    const module = value.module
    if (typeof module === 'number' && Object.keys(value).length === 1) return modules[module] ?? 'missing'
    const layout = value.pipelineLayout
    if (typeof layout === 'number' && Object.keys(value).length === 1) return layouts[layout] ?? 'missing'
    const out: { [key: string]: SerializedValue } = {}
    for (const [key, field] of Object.entries(value)) out[key] = remap(field, modules, layouts)
    return out
  }
  return value
}

const corpus: Corpus = {
  schema: corpusSchema,
  profile,
  captured: new Date().toISOString(),
  build: buildIdentity(),
  browser: '',
  device: null,
  modules: {},
  bindGroupLayouts: {},
  pipelines: [],
}
const pipelineIndex = new Map<string, CorpusPipeline>()

function merge(capture: Capture) {
  if (capture.device) corpus.device = capture.device
  const modules = capture.modules.map((module) => {
    const hash = sha(module.code)
    const existing = corpus.modules[hash]
    if (existing) {
      for (const name of module.names) if (!existing.names.includes(name)) existing.names.push(name)
      for (const phase of module.phases) if (!existing.phases.includes(phase)) existing.phases.push(phase)
    } else {
      corpus.modules[hash] = {
        file: `modules/${hash}.wgsl`,
        bytes: Buffer.byteLength(module.code),
        names: [...module.names],
        phases: [...module.phases],
        entryPoints: stageEntryPoints(module.code),
        code: module.code,
      }
    }
    return hash
  })
  const groups = capture.bindGroupLayouts.map((entries) => {
    const hash = sha(JSON.stringify(entries))
    corpus.bindGroupLayouts[hash] = entries
    return hash
  })
  const layouts = capture.pipelineLayouts.map((ids) => ids.map((id) => groups[id] ?? 'missing'))
  for (const pipeline of capture.pipelines) {
    const descriptor = remap(pipeline.descriptor, modules, layouts)
    if (JSON.stringify(descriptor).includes('"missing"'))
      throw new Error(`Pipeline refers to an unrecorded module or layout: ${JSON.stringify(descriptor)}`)
    const key = `${pipeline.kind}:${JSON.stringify(descriptor)}`
    const existing = pipelineIndex.get(key)
    if (existing) {
      existing.count += pipeline.count
      existing.async &&= pipeline.async
      for (const phase of pipeline.phases) if (!existing.phases.includes(phase)) existing.phases.push(phase)
      if (pipeline.failure) existing.failure = pipeline.failure
      continue
    }
    const entry: CorpusPipeline = {
      id: sha(key),
      kind: pipeline.kind,
      async: pipeline.async,
      count: pipeline.count,
      phases: [...pipeline.phases],
      descriptor,
      ...(pipeline.failure ? { failure: pipeline.failure } : {}),
    }
    pipelineIndex.set(key, entry)
    corpus.pipelines.push(entry)
  }
}

for (const preset of presets) {
  for (const session of sessions) {
    const started = performance.now()
    await inspect(
      async (page) => {
        corpus.browser = await page.evaluate(() => navigator.userAgent)
        const { visits, capture } = await drive(page, session, preset)
        checkVisits(preset, session, visits)
        merge(capture)
        for (const visit of visits)
          console.log(
            `  ${visit.label}: ${visit.poses} poses, photo ${visit.photo ? visit.photoPoses : 'n/a'}, ` +
              `${visit.requests} pipeline requests`,
          )
      },
      async (page) => {
        await page.addInitScript(installCaptureHooks, allowedFeatures)
        await page.addInitScript(
          ({ key, run, quality }) => {
            if (!isSecureContext) return
            localStorage.setItem(key, JSON.stringify(run))
            localStorage.setItem(
              'woot.settings.1',
              JSON.stringify({ quality, sound: false, music: false, language: 'en' }),
            )
          },
          { key: recordKey('speedrun', trace.seed), run: trace, quality: preset },
        )
      },
    )
    console.log(
      `${profile} ${preset}/${session}: ${Object.keys(corpus.modules).length} modules, ` +
        `${corpus.pipelines.length} pipelines (${((performance.now() - started) / 1000).toFixed(1)} s)`,
    )
  }
}

const failures = corpus.pipelines.filter((p) => p.failure)
if (!corpus.device) throw new Error('The capture did not observe device creation')
writeCorpus(out, corpus)
console.log(
  `Wrote ${out}: ${Object.keys(corpus.modules).length} modules, ` +
    `${Object.keys(corpus.bindGroupLayouts).length} bind group layouts, ${corpus.pipelines.length} pipelines ` +
    `(${corpus.pipelines.filter((p) => p.kind === 'compute').length} compute), ${failures.length} failed`,
)
if (failures.length) {
  for (const failure of failures) console.error(failure.id, failure.failure)
  process.exit(1)
}
