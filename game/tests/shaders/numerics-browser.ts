// Numerical and visual checks on the real intermediate render targets of every job.
//   bun tests/shaders/numerics-browser.ts [high,medium,low] [--update-baseline]
// Build first. Per manual camera: frozen-frame determinism and black specks at the canvas's own
// resolution, non-finite and negative values in HDR radiance and depth targets, an MSAA edge
// sweep on Medium and High, and sub-pixel temporal stability against the M5 baseline. Bangkok's
// chase camera adds the unfiltered control and, on Medium and High, the 90/80% resolution sweep.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Entity } from 'playcanvas'
import type { Page } from 'playwright-core'
import { inspect, software } from '../preview.ts'
import { determinism, oneLevelAllowed } from './determinism.ts'
import { numericsScript, type TargetScan } from './numerics-hooks.ts'

const presets = (process.argv[2]?.startsWith('--') ? undefined : process.argv[2])?.split(',') ?? [
  'high',
  'low',
]
const update = process.argv.includes('--update-baseline')
const baselinePath = join(import.meta.dirname, '../fixtures/shader-numerics.json')
const renderer = software ? 'software' : 'hardware'
const parsedBaseline: unknown = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : {}
const baseline: Record<string, number> = {}
if (parsedBaseline && typeof parsedBaseline === 'object')
  for (const [key, value] of Object.entries(parsedBaseline))
    if (typeof value === 'number') baseline[key] = value
const measured: Record<string, number> = {}

interface Job {
  action: string
  root: string
  seconds: number
  drive?: string
  /** The demonstrations start under the replay director. One press of C leaves it. */
  directed: boolean
  /** Manual cameras in the order C cycles through them (nextCamera in main.ts). */
  cameras: string[]
}

// Representative poses: the harvest at 10 s, Line 10's demonstration at 20 s and Bangkok's
// demonstration at the first train (36 s), each from every manual camera the job offers.
const jobs: Job[] = [
  {
    action: 'harvest',
    root: 'Gutland',
    seconds: 10,
    drive: 'KeyW',
    directed: false,
    cameras: ['chase', 'cab', 'high'],
  },
  {
    action: 'ride',
    root: 'Luxembourg City',
    seconds: 20,
    directed: true,
    cameras: ['cab', 'high', 'scenic', 'saloon', 'chase'],
  },
  {
    action: 'nightDemo',
    root: 'Bangkok',
    seconds: 36,
    directed: true,
    cameras: ['cab', 'high', 'scenic', 'chase'],
  },
]
/** Bangkok's unfiltered control and resolution sweep use the chase camera, the player's view. */
const sweepCamera = 'chase'

interface SceneResult {
  deterministic: boolean
  /** Channels that differ between the sampled pair, and by how much at most. */
  differing: number
  largest: number
  channels: number
  targets: TargetScan[]
  specks: number
  black: number
  lowerMean: number
  resolution: [number, number]
  sweep: { nonFinite: number; negative: number; specks: number }[]
  flicker: { lower: number; whole: number }
  size: [number, number] | null
  pose: string
}

/** The rendering camera's pose, and every camera component that draws to the canvas. */
async function camera(page: Page) {
  return page.evaluate(() => {
    const app = window.landscape
    app.fire('update', 0)
    const eye = app.root.findByName('Player') as Entity | null
    const p = eye?.getPosition()
    const r = eye?.getRotation()
    const screen = app.root
      .findComponents('camera')
      .filter((c) => 'renderTarget' in c && !c.renderTarget && c.enabled && c.entity.enabled)
      .map((c) => c.entity.name)
    return {
      pose:
        p && r && eye?.camera
          ? [p.x, p.y, p.z, r.x, r.y, r.z, r.w, eye.camera.fov].map((v) => v.toFixed(3)).join(',')
          : '',
      screen,
    }
  })
}

/**
 * Diagnostic only, after a frozen-frame difference: render twice and name the render targets
 * whose bytes changed, to locate the pass. The verdict above stands either way.
 */
async function changedTargets(page: Page) {
  return page.evaluate(async () => {
    const app = window.landscape
    const n = window.shaderNumerics
    if (!n) throw new Error('Missing numerics hooks')
    app.render()
    const before = await n.targetHashes()
    app.render()
    const after = await n.targetHashes()
    const changed = Object.keys(after).filter((key) => before[key] !== after[key])
    return changed.length ? changed.join(', ') : 'none'
  })
}

async function scene(page: Page, msaa: boolean) {
  return page.evaluate(async (msaa): Promise<SceneResult> => {
    const app = window.landscape
    const n = window.shaderNumerics
    const eye = app.root.findByName('Player') as Entity | null
    if (!n || !eye?.camera) throw new Error('Missing numerics hooks or camera')
    app.fire('update', 0)
    const position = eye.getPosition().clone()
    const rotation = eye.getRotation().clone()
    const pose = [
      position.x,
      position.y,
      position.z,
      rotation.x,
      rotation.y,
      rotation.z,
      rotation.w,
      eye.camera.fov,
    ]
      .map((v) => v.toFixed(3))
      .join(',')
    const render = () => app.render()
    // Two fixed settling draws, then the sampled pair, all in this one task: an await here would
    // let the app's own tick run update in between. Without them, the first draw after loading
    // differed in one of four fresh Medium sessions. Nothing is retried.
    render()
    render()
    render()
    const first = n.capture()
    render()
    const second = n.capture()
    let differing = 0,
      largest = 0
    if (first.width === second.width && first.height === second.height)
      for (let i = 0; i < first.pixels.length; i++) {
        const d = Math.abs((first.pixels[i] ?? 0) - (second.pixels[i] ?? 0))
        if (d) differing++
        largest = Math.max(largest, d)
      }
    else differing = -1
    const deterministic = differing === 0
    const targets = await n.scanTargets()
    // Count specks in both renders: a tolerated one-level difference must not hide a pixel that
    // turns pure black in the second.
    const image = n.stats(first)
    const other = differing ? n.stats(second) : image
    const sweep: SceneResult['sweep'] = []
    const pixelAngle = eye.camera.fov / first.height
    if (msaa) {
      // Rotate in sub-pixel steps so silhouettes cross different MSAA sample patterns.
      for (let k = 0; k < 8; k++) {
        eye.setRotation(rotation)
        eye.rotateLocal(0, k * pixelAngle * 0.37, 0)
        render()
        const [scene] = await n.scanTargets('^SceneColor$')
        sweep.push({
          nonFinite: scene?.nonFinite ?? -1,
          negative: scene?.negative ?? -1,
          specks: n.stats(n.capture()).specks,
        })
      }
    }
    const frames = []
    for (let k = 0; k < 9; k++) {
      eye.setRotation(rotation)
      eye.rotateLocal(0, k * pixelAngle * 0.25, 0)
      render()
      frames.push(n.captureSmall())
    }
    const flicker = n.flicker(frames)
    eye.setPosition(position)
    eye.setRotation(rotation)
    render()
    return {
      deterministic,
      differing,
      largest,
      channels: first.pixels.length,
      targets,
      specks: Math.max(image.specks, other.specks),
      black: Math.max(image.black, other.black),
      lowerMean: image.lowerMean,
      resolution: [first.width, first.height],
      sweep,
      flicker,
      size: n.sceneSize(),
      pose,
    }
  }, msaa)
}

/** Problems found by the checks. A missing baseline is listed separately so it can be recorded. */
const failures: string[] = []
const missing: string[] = []
/** One-level differences accepted under the NVIDIA Windows allowance, all reported at the end. */
const tolerated: string[] = []
let allowOneLevel = false

function checkScene(label: string, result: SceneResult) {
  const verdict = determinism(result, allowOneLevel)
  const difference = `two renders of a frozen frame differ in ${result.differing} channels, by up to ${result.largest}`
  if (verdict === 'failed') failures.push(`${label}: ${difference}`)
  else if (verdict === 'tolerated') tolerated.push(`${label}: ${difference} (of ${result.channels})`)
  for (const target of result.targets) {
    if (target.nonFinite) failures.push(`${label}: ${target.name} has ${target.nonFinite} non-finite values`)
    if (target.negative)
      failures.push(`${label}: ${target.name} has ${target.negative} negative ${target.domain} values`)
  }
  if (result.specks) failures.push(`${label}: ${result.specks} isolated black specks after tone mapping`)
  result.sweep.forEach((step, k) => {
    if (step.nonFinite || step.negative || step.specks)
      failures.push(`${label}: MSAA sweep step ${k} ${JSON.stringify(step)}`)
  })
  const key = `${renderer}/${label}/flicker`
  measured[key] = Number(result.flicker.whole.toFixed(3))
  const reference = baseline[key]
  // The committed flicker baseline is from the M5. Other GPUs report their values only.
  if (process.env.SHADER_FLICKER_BASELINE === 'off') return
  if (reference === undefined) missing.push(`${label}: no ${renderer} flicker baseline`)
  else if (result.flicker.whole > reference * 1.25 + 0.3)
    failures.push(`${label}: flicker ${result.flicker.whole.toFixed(3)} exceeds baseline ${reference}`)
}

function log(label: string, result: SceneResult) {
  console.log(
    `${label}: ${result.deterministic ? 'deterministic' : 'NONDETERMINISTIC'} at ${result.resolution.join('x')}, ` +
      `scene ${result.size?.join('x')}, ${result.targets.length} targets, specks ${result.specks}, ` +
      `flicker ${result.flicker.whole.toFixed(3)} (lower ${result.flicker.lower.toFixed(3)}), ` +
      `sweep ${result.sweep.map((s) => s.nonFinite + s.negative + s.specks).join('/') || 'n/a'}`,
  )
  for (const target of result.targets.filter((t) => t.nonFinite || t.negative))
    console.log(`  ${target.name} ${target.width}x${target.height}: ${JSON.stringify(target.samples)}`)
}

/**
 * Negative control: drop mipmaps and linear filtering from every sampled map at the same pose
 * and scale. The flicker metric must rise, or it could not have seen the dotted pavement either.
 */
async function unfilteredControl(page: Page, label: string, filtered: SceneResult) {
  const maps = await page.evaluate(() => {
    let count = 0
    for (const texture of window.landscape.graphicsDevice.textures) {
      if (texture.name.includes('Scene') || texture.name.includes('Bloom')) continue
      Reflect.set(texture, '_numericsFilters', [texture.minFilter, texture.magFilter])
      texture.minFilter = 0
      texture.magFilter = 0
      count++
    }
    return count
  })
  let control: SceneResult
  try {
    control = await scene(page, false)
  } finally {
    const unrestored = await page.evaluate(() => {
      let unrestored = 0
      for (const texture of window.landscape.graphicsDevice.textures) {
        const saved: unknown = Reflect.get(texture, '_numericsFilters')
        if (!Array.isArray(saved)) continue
        texture.minFilter = Number(saved[0])
        texture.magFilter = Number(saved[1])
        if (texture.minFilter !== saved[0] || texture.magFilter !== saved[1]) unrestored++
        Reflect.deleteProperty(texture, '_numericsFilters')
      }
      return unrestored
    })
    if (unrestored) failures.push(`${label}: ${unrestored} maps kept the control's nearest filtering`)
  }
  // Low has no SceneColor, so the canvas resolution is the only scale it reports.
  const scale = (result: SceneResult) =>
    `canvas ${result.resolution.join('x')}, scene ${result.size?.join('x') ?? 'none'}`
  if (control.pose !== filtered.pose || scale(control) !== scale(filtered))
    failures.push(
      `${label}: control at ${scale(control)} ${control.pose}, filtered at ${scale(filtered)} ${filtered.pose}`,
    )
  const ratio = control.flicker.whole / filtered.flicker.whole
  console.log(
    `${label} unfiltered control: ${maps} maps, ${scale(control)}, flicker ratio ${ratio.toFixed(2)}`,
  )
  if (!maps) failures.push(`${label}: the control found no maps to unfilter`)
  if (!(ratio >= 1.1)) failures.push(`${label}: unfiltered control raised flicker only ${ratio.toFixed(2)}x`)
}

for (const preset of presets) {
  assert.ok(['low', 'medium', 'high'].includes(preset), preset)
  const msaa = preset !== 'low'
  await inspect(
    async (page) => {
      const vendor = await page.evaluate(() => {
        const adapter: unknown = Reflect.get(window.landscape.graphicsDevice, 'gpuAdapter')
        return adapter instanceof GPUAdapter ? adapter.info.vendor : ''
      })
      allowOneLevel = oneLevelAllowed({
        platform: process.platform,
        preset,
        vendor,
        matrixVendor: process.env.WEBGPU_HARDWARE === '1' ? process.env.SHADER_MATRIX_VENDOR : undefined,
      })
      if (allowOneLevel)
        console.log(
          `${preset}: NVIDIA on Windows; up to one level in sparse channels is tolerated and reported`,
        )
      for (const job of jobs) {
        await page.locator('#home [data-do=practice]').click()
        await page.locator(`[data-do=${job.action}]`).click()
        await page.waitForFunction(
          (root) =>
            window.landscape.root.findByName(root)?.enabled && document.getElementById('cityLoad')?.hidden,
          job.root,
          { timeout: software ? 300000 : 60000 },
        )
        await page.evaluate(
          ({ seconds, drive }) => {
            const app = window.landscape
            app.timeScale = 0
            app.autoRender = false
            if (drive) window.dispatchEvent(new KeyboardEvent('keydown', { code: drive }))
            app.fire('update', seconds)
            if (drive) window.dispatchEvent(new KeyboardEvent('keyup', { code: drive }))
          },
          { seconds: job.seconds, drive: job.drive },
        )
        // Two real frames at the frozen time before sampling: some GPU-side setup after loading
        // (not traced) made the first synchronous draws on Low differ in some fresh sessions.
        await page.evaluate(async () => {
          const app = window.landscape
          for (let i = 0; i < 2; i++)
            await new Promise<void>((done) => {
              app.once('frameend', () => done())
              app.renderNextFrame = true
            })
        })
        const directed = await camera(page)
        if (job.directed) await page.keyboard.press('c')
        const poses: string[] = []
        for (const [index, name] of job.cameras.entries()) {
          if (index) await page.keyboard.press('c')
          const label = `${preset}/${job.root}/${name}`
          const view = await camera(page)
          if (view.screen.join() !== 'Player')
            failures.push(
              `${label}: the canvas is drawn by ${view.screen.join(', ') || 'no camera'}, not Player`,
            )
          if (!view.pose || poses.includes(view.pose))
            failures.push(
              `${label}: pose ${view.pose} repeats camera ${job.cameras[poses.indexOf(view.pose)]}`,
            )
          poses.push(view.pose)
          const result = await scene(page, msaa)
          if (result.pose !== view.pose) failures.push(`${label}: measured pose moved to ${result.pose}`)
          checkScene(label, result)
          log(label, result)
          if (result.differing)
            console.log(`  targets that differ between two renders: ${await changedTargets(page)}`)
          // Adaptive resolution and sharpening run only in Bangkok (main.ts pacing).
          if (job.root !== 'Bangkok' || name !== sweepCamera) continue
          await unfilteredControl(page, label, result)
          if (!msaa) continue
          // Sustained 34 ms frames take the real resolution controller through 90% and 80%.
          const full = result.size
          for (const step of [0.9, 0.8]) {
            await page.evaluate(() => {
              const app = window.landscape
              app.timeScale = 1
              app.autoRender = true
              for (let i = 0; i < 8; i++) app.fire('frameupdate', 34)
              app.autoRender = false
              app.timeScale = 0
            })
            const scaled = await scene(page, true)
            const scaledLabel = `${label}/scale-${step}`
            checkScene(scaledLabel, scaled)
            log(scaledLabel, scaled)
            if (scaled.pose !== result.pose) failures.push(`${scaledLabel}: pose moved to ${scaled.pose}`)
            const expected = full ? Math.floor(full[0] * step) : 0
            if (!scaled.size || Math.abs(scaled.size[0] - expected) > 1)
              failures.push(`${scaledLabel}: scene ${scaled.size?.join('x')} instead of ${expected} wide`)
          }
        }
        // One more press must close the cycle on the first manual camera: no camera was skipped,
        // repeated or left to the director.
        await page.keyboard.press('c')
        const closed = await camera(page)
        if (closed.pose !== poses[0])
          failures.push(
            `${preset}/${job.root}: C after ${job.cameras.at(-1)} did not return to ${job.cameras[0]}`,
          )
        if (job.directed && !poses.includes(directed.pose))
          console.log(`${preset}/${job.root}: the director's opening pose is not a manual camera pose`)
        // Keep the clock frozen on the way home: only the resolution sweep lets it run.
        await page.evaluate(() => {
          window.landscape.autoRender = true
        })
        await page.locator('#playing [data-do=pause]').click()
        await page.locator('#pause [data-do=home]').click()
      }
    },
    async (page) => {
      await page.addInitScript({ content: numericsScript() })
      await page.addInitScript(
        (quality) =>
          isSecureContext &&
          localStorage.setItem('woot.settings.1', JSON.stringify({ quality, sound: false, music: false })),
        preset,
      )
    },
    // Frozen from startup: the menu advances the world's sun and wind with real time, so any
    // unfrozen moment before a job would change the pose each run.
    true,
  )
}

if (failures.length) {
  console.error([...failures, ...missing].join('\n'))
  if (update) console.error('Baseline not updated: fix the failures first.')
  process.exit(1)
}
if (update) {
  // Replace this renderer's entries for the presets just measured, dropping poses that no
  // longer exist. Other renderers and presets keep their values.
  const scope = presets.map((preset) => `${renderer}/${preset}/`)
  const kept = Object.entries(baseline).filter(([key]) => !scope.some((prefix) => key.startsWith(prefix)))
  const next = Object.fromEntries([...kept, ...Object.entries(measured)])
  for (const [key, value] of Object.entries(measured))
    if (baseline[key] !== value) console.log(`  ${key}: ${baseline[key] ?? 'new'} -> ${value}`)
  for (const key of Object.keys(baseline))
    if (!(key in next)) console.log(`  ${key}: ${baseline[key]} removed`)
  writeFileSync(baselinePath, `${JSON.stringify(next, null, 2)}\n`)
  console.log(`Updated ${baselinePath}`)
} else if (missing.length) {
  console.error(`${missing.join('\n')}\nRun with --update-baseline after reviewing the values.`)
  process.exit(1)
}
if (tolerated.length)
  console.log(`Tolerated one-level differences (NVIDIA on Windows):\n  ${tolerated.join('\n  ')}`)
console.log(
  `Shader numerics passed${tolerated.length ? `, ${tolerated.length} frames within the one-level allowance` : ''}`,
)
