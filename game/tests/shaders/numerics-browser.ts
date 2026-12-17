// Numerical and visual checks on the real intermediate render targets of every job.
//   bun tests/shaders/numerics-browser.ts [high,medium,low] [--update-baseline]
// Build first. Per scene: frozen-frame determinism, non-finite and negative values in HDR
// radiance and depth targets, black specks after tone mapping, an MSAA edge sweep, sub-pixel
// temporal stability and, on Medium and High, the 100/90/80% resolution and sharpening sweep.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Entity } from 'playcanvas'
import type { Page } from 'playwright-core'
import { inspect, software } from '../preview.ts'
import { installNumerics, type TargetScan } from './numerics-hooks.ts'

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
  cameras: number
}

// Representative poses: the harvest at 10 s, Line 10's demonstration at 20 s and Bangkok's
// demonstration at the first train (36 s), each from every camera the job offers.
const jobs: Job[] = [
  { action: 'harvest', root: 'Gutland', seconds: 10, drive: 'KeyW', cameras: 3 },
  { action: 'ride', root: 'Luxembourg City', seconds: 20, cameras: 4 },
  { action: 'nightDemo', root: 'Bangkok', seconds: 36, cameras: 4 },
]

interface SceneResult {
  deterministic: boolean
  targets: TargetScan[]
  specks: number
  black: number
  lowerMean: number
  sweep: { nonFinite: number; negative: number; specks: number }[]
  flicker: { lower: number; whole: number }
  size: [number, number] | null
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
    const render = () => app.render()
    render()
    const first = n.capture()
    render()
    const second = n.capture()
    const deterministic = first.every((v, i) => v === second[i])
    const targets = await n.scanTargets()
    const image = n.stats(first)
    const sweep: SceneResult['sweep'] = []
    const canvas = document.querySelector('canvas')
    const pixelAngle = eye.camera.fov / (canvas?.height ?? 1080)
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
    const frames: Uint8ClampedArray[] = []
    for (let k = 0; k < 9; k++) {
      eye.setRotation(rotation)
      eye.rotateLocal(0, k * pixelAngle * 0.25, 0)
      render()
      frames.push(n.capture())
    }
    const flicker = n.flicker(frames)
    eye.setPosition(position)
    eye.setRotation(rotation)
    render()
    return {
      deterministic,
      targets,
      specks: image.specks,
      black: image.black,
      lowerMean: image.lowerMean,
      sweep,
      flicker,
      size: n.sceneSize(),
    }
  }, msaa)
}

function checkScene(label: string, result: SceneResult, failures: string[]) {
  if (!result.deterministic) failures.push(`${label}: two renders of a frozen frame differ`)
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
  const key = `${renderer}/${label}`
  measured[`${key}/flicker`] = Number(result.flicker.whole.toFixed(3))
  const reference = baseline[`${key}/flicker`]
  // The committed flicker baseline is from the M5. Other GPUs report their values only.
  if (process.env.SHADER_FLICKER_BASELINE === 'off') return
  if (reference === undefined) {
    if (!update) failures.push(`${label}: no ${renderer} flicker baseline; run with --update-baseline`)
  } else if (result.flicker.whole > reference * 1.25 + 0.3)
    failures.push(`${label}: flicker ${result.flicker.whole.toFixed(3)} exceeds baseline ${reference}`)
}

const failures: string[] = []
for (const preset of presets) {
  assert.ok(['low', 'medium', 'high'].includes(preset), preset)
  const msaa = preset !== 'low'
  await inspect(
    async (page) => {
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
        let filtered: number | undefined
        for (let camera = 0; camera < job.cameras; camera++) {
          const label = `${preset}/${job.root}/camera-${camera}`
          const result = await scene(page, msaa && camera < 2)
          checkScene(label, result, failures)
          console.log(
            `${label}: ${result.deterministic ? 'deterministic' : 'NONDETERMINISTIC'}, ` +
              `${result.targets.length} targets, specks ${result.specks}, ` +
              `flicker ${result.flicker.whole.toFixed(3)} (lower ${result.flicker.lower.toFixed(3)}), ` +
              `sweep ${result.sweep.map((s) => s.nonFinite + s.negative + s.specks).join('/') || 'n/a'}`,
          )
          for (const target of result.targets.filter((t) => t.nonFinite || t.negative))
            console.log(
              `  ${target.name} ${target.width}x${target.height}: ${JSON.stringify(target.samples)}`,
            )
          if (camera === 0) filtered = result.flicker.whole
          await page.keyboard.press('c')
        }
        // Adaptive resolution and sharpening run only in Bangkok (main.ts pacing).
        if (msaa && job.root === 'Bangkok') {
          // Sustained 34 ms frames take the real resolution controller through 90% and 80%.
          const full = await page.evaluate(() => window.shaderNumerics?.sceneSize() ?? null)
          for (const step of [0.9, 0.8]) {
            await page.evaluate(() => {
              const app = window.landscape
              app.timeScale = 1
              app.autoRender = true
              for (let i = 0; i < 8; i++) app.fire('frameupdate', 34)
              app.autoRender = false
              app.timeScale = 0
            })
            const result = await scene(page, true)
            const label = `${preset}/${job.root}/scale-${step}`
            checkScene(label, result, failures)
            const expected = full ? Math.floor(full[0] * step) : 0
            if (!result.size || Math.abs(result.size[0] - expected) > 1)
              failures.push(`${label}: scene ${result.size?.join('x')} instead of ${expected} wide`)
            console.log(
              `${label}: scene ${result.size?.join('x')}, specks ${result.specks}, flicker ` +
                `${result.flicker.whole.toFixed(3)}, lower mean ${result.lowerMean.toFixed(2)}`,
            )
          }
        }
        // Negative control: drop mipmaps and linear filtering from every sampled map. The
        // flicker metric must rise, or it could not have seen the dotted pavement either.
        if (job.root === 'Bangkok' && filtered !== undefined) {
          const maps = await page.evaluate(() => {
            const app = window.landscape
            app.timeScale = 0
            let count = 0
            for (const texture of app.graphicsDevice.textures) {
              if (texture.name.includes('Scene') || texture.name.includes('Bloom')) continue
              Reflect.set(texture, '_numericsFilters', [texture.minFilter, texture.magFilter])
              texture.minFilter = 0
              texture.magFilter = 0
              count++
            }
            return count
          })
          const control = await scene(page, false)
          await page.evaluate(() => {
            for (const texture of window.landscape.graphicsDevice.textures) {
              const saved: unknown = Reflect.get(texture, '_numericsFilters')
              if (!Array.isArray(saved)) continue
              texture.minFilter = Number(saved[0])
              texture.magFilter = Number(saved[1])
            }
          })
          const ratio = control.flicker.whole / filtered
          console.log(`${preset}/Bangkok unfiltered control: ${maps} maps, flicker ratio ${ratio.toFixed(2)}`)
          if (ratio < 1.1)
            failures.push(`${preset}: unfiltered control raised flicker only ${ratio.toFixed(2)}x`)
        }
        await page.evaluate(() => {
          const app = window.landscape
          app.autoRender = true
          app.timeScale = 1
        })
        await page.locator('#playing [data-do=pause]').click()
        await page.locator('#pause [data-do=home]').click()
      }
    },
    async (page) => {
      await page.addInitScript(installNumerics)
      await page.addInitScript(
        (quality) =>
          isSecureContext &&
          localStorage.setItem('woot.settings.1', JSON.stringify({ quality, sound: false, music: false })),
        preset,
      )
    },
  )
}

if (update) {
  writeFileSync(baselinePath, `${JSON.stringify({ ...baseline, ...measured }, null, 2)}\n`)
  console.log(`Updated ${baselinePath}`)
}
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('Shader numerics passed')
