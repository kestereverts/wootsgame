// Draw the same moments with both renderers and compare the pixels.
//   bun tests/webgl-parity.ts [field|city|night|wheat ...]
// The phone profile is compared with WebGPU on Low, so a parked or shrunk resource cannot go missing.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { recordKey } from '../src/records.ts'
import { cells } from '../src/simulation/field.ts'
import { harvestRules, hz } from '../src/simulation/harvest.ts'
import { PatchMasks, WheatLists } from '../src/world/wheat-select.ts'
import { sites } from '../src/world/wheat-visibility.ts'
import { emulatePhone, inspect, sceneReady } from './preview.ts'
import { fieldRun } from './route.ts'

const replay = fieldRun(true, harvestRules)
const size = { width: 640, height: 360 }
type Profile = 'webgpu' | 'webgl2' | 'phone' | 'half'

// Seconds into each demonstration, then how many times to press C.
const jobs = {
  field: {
    poses: [
      [10, 0],
      [10, 1],
      [86.8, 1],
    ],
    async open(page: Page) {
      await page.locator('#home [data-do=records]').click()
      await page.locator('[data-do=watchPractice]').click()
    },
  },
  city: {
    poses: [
      [20, 1],
      [83, 3],
    ],
    async open(page: Page) {
      await page.locator('[data-do=practice]').click()
      await page.locator('[data-do=ride]').click()
      await sceneReady(page, 'Luxembourg City')
    },
  },
  night: {
    poses: [
      [10, 4],
      [26, 1],
      [128, 3],
    ],
    async open(page: Page) {
      await page.locator('[data-do=practice]').click()
      await page.locator('[data-do=nightDemo]').click()
      await sceneReady(page)
    },
  },
}

async function setup(page: Page, profile: Profile, quality: string) {
  if (profile === 'phone') await emulatePhone(page)
  // iPhones only draw to half floats, so PlayCanvas packs the depth prepass into bytes.
  if (profile === 'half')
    await page.addInitScript(() => {
      const full = 'EXT_color_buffer_float'
      const half = 'EXT_color_buffer_half_float'
      const { getExtension, getSupportedExtensions } = WebGL2RenderingContext.prototype
      WebGL2RenderingContext.prototype.getSupportedExtensions = function () {
        const names = getSupportedExtensions.call(this) ?? []
        return [...new Set([...names.filter((name) => name !== full), half])]
      }
      WebGL2RenderingContext.prototype.getExtension = new Proxy(getExtension, {
        apply(target, self, [name]: [string]) {
          if (name === full) return null
          const found = Reflect.apply(target, self, [name])
          // Firefox only has the full extension, which also enables half floats.
          return found ?? (name === half ? Reflect.apply(target, self, [full]) : null)
        },
      })
    })
  await page.setViewportSize(size)
  await page.addInitScript(
    ({ key, run, quality }) => {
      // The game pauses when its window loses focus, as a visible window can.
      document.hasFocus = () => true
      window.addEventListener('blur', (event) => event.stopImmediatePropagation())
      // Firefox refuses storage on the blank page that comes first.
      if (origin === 'null') return
      localStorage.setItem(key, JSON.stringify(run))
      localStorage.setItem('woot.settings.1', JSON.stringify({ quality, sound: false, music: false }))
    },
    { key: recordKey(replay.mode, replay.seed, replay.rules), run: replay, quality },
  )
}

// Draw twice a second, as play would. Advancing 63 s of Line 10 without a frame queues 4.7 GB of uploads,
// and Firefox on the UHD 770 then loses its WebGPU device.
async function seek(page: Page, seconds: number, presses: number) {
  await page.evaluate(
    async ({ ticks, presses, hz }) => {
      const app = window.landscape
      app.autoRender = false
      for (let i = 0; i < presses; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
      for (let t = 0; t < ticks; t += 2) {
        app.fire('update', 2 / hz)
        if (t % (hz / 2)) continue
        app.render()
        await new Promise(requestAnimationFrame)
      }
      app.fire('update', 0)
      if (document.getElementById('playing')?.hidden || !document.getElementById('pause')?.hidden)
        throw new Error('The game paused during the comparison')
    },
    { ticks: Math.round(seconds * hz), presses, hz },
  )
}

async function pictures(job: keyof typeof jobs, profile: Profile, quality: string) {
  const shots: Uint8Array[] = []
  const { poses, open } = jobs[job]
  await inspect(
    async (page) => {
      const started = performance.now()
      await open(page)
      console.log('opened', job, profile, quality, `${Math.round(performance.now() - started)} ms`)
      let clock = 0
      for (const [until = 0, presses = 0] of poses) {
        await seek(page, until - clock, presses)
        clock = until
        const pixels = await page.evaluate(async ({ width, height }) => {
          const app = window.landscape
          const copy = document.createElement('canvas')
          copy.width = width
          copy.height = height
          const context = copy.getContext('2d', { willReadFrequently: true })
          if (!context) throw new Error('No readback')
          // Two draws let exposure targets and reflections settle.
          app.render()
          app.render()
          context.drawImage(app.graphicsDevice.canvas, 0, 0, width, height)
          const { data } = context.getImageData(0, 0, width, height)
          let text = ''
          for (let i = 0; i < data.length; i += 0x8000)
            text += String.fromCharCode(...data.subarray(i, i + 0x8000))
          return btoa(text)
        }, size)
        shots.push(new Uint8Array(Buffer.from(pixels, 'base64')))
      }
    },
    (page) => setup(page, profile, quality),
    true,
    profile === 'webgpu' ? 'webgpu' : 'webgl2',
  )
  return shots
}

// Average blocks first. The two APIs place their antialiasing samples differently.
const block = 8
function compare(a: Uint8Array, b: Uint8Array, limit: number) {
  const columns = size.width / block,
    rows = size.height / block
  let total = 0,
    worst = 0
  const spots = new Set<number>()
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns; x++)
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0
        for (let j = 0; j < block; j++)
          for (let i = 0; i < block; i++) {
            const at = 4 * ((y * block + j) * size.width + x * block + i) + channel
            sum += (a[at] ?? 0) - (b[at] ?? 0)
          }
        const difference = Math.abs(sum) / block ** 2
        total += difference
        worst = Math.max(worst, difference)
        if (difference > limit) spots.add(y * columns + x)
      }
  return { mean: total / (rows * columns * 3), worst, spots: spots.size }
}

const differences: string[] = []
const folder = process.env.PARITY_OUT ?? join(import.meta.dirname, '../.shader-reports/parity')
/** Keep both pictures of a mismatch as binary PPM files. */
function save(name: string, pixels: Uint8Array) {
  mkdirSync(folder, { recursive: true })
  const rgb = pixels.filter((_, i) => i % 4 !== 3)
  writeFileSync(
    join(folder, `${name}.ppm`),
    Buffer.concat([Buffer.from(`P6\n${size.width} ${size.height}\n255\n`), rgb]),
  )
}

async function matching(job: keyof typeof jobs) {
  // Fog and occlusion dither from the top of the screen on one API and the bottom on the other.
  const spread = job === 'night' ? 2 : 1
  for (const [profile, quality, mean, limit] of [
    ['webgl2', 'high', 0.65 * spread, 32],
    ['phone', 'low', 0.3, 20],
    ...(job === 'night' ? ([['half', 'medium', 1.3, 32]] as const) : []),
  ] as const) {
    const reference = await pictures(job, 'webgpu', quality)
    const actual = await pictures(job, profile, quality)
    for (const [i, image] of reference.entries()) {
      const other = actual[i]
      assert.ok(other)
      const result = compare(image, other, limit)
      const name = [job, profile, quality, ...(jobs[job].poses[i] ?? [])].join('-')
      console.log(name, result)
      // Rounding can move one close raindrop (four blocks) or switch a distant window on another card.
      if (result.mean < mean && result.spots <= 8) continue
      differences.push(name)
      save(`${name}-webgpu`, image)
      save(name, other)
    }
  }
}

/** The CPU selection against the compute shader's own lists, including both mirrors. */
async function matchingWheat() {
  const land = sites()
  const masks = new PatchMasks()
  const lists = new WheatLists(land, masks)
  await inspect(
    async (page) => {
      await jobs.field.open(page)
      let clock = 0
      for (const [seconds, presses] of [
        [2, 1],
        [28.5, 0],
        [86.8, 0],
        [150, 0],
      ] as const) {
        await seek(page, seconds - clock, presses)
        clock = seconds
        const frame = await page.evaluate(async () => {
          const { sampleLists } = window
          return sampleLists()
        })
        masks.update(new Uint8Array(Buffer.from(frame.mask, 'base64')))
        assert.equal(frame.views.length, 3)
        for (const view of frame.views) {
          lists.select(view.planes, view.eye[0] ?? 0, view.eye[1] ?? 0, view.eye[2] ?? 0, view.range)
          for (const { kind, ids } of view.draws) {
            const gpu = new Set(ids)
            assert.equal(gpu.size, ids.length, 'The compute list repeats a plant')
            const own = lists.ids[kind as 0]?.subarray(0, lists.counts[kind])
            assert.ok(own)
            let different = 0
            for (const id of own) if (!gpu.delete(id)) different++
            different += gpu.size
            // Plants exactly on a frustum plane or range limit may round either way.
            assert.ok(
              different <= Math.max(2, ids.length * 0.001),
              `${view.name} list ${kind} at ${seconds} s: ${different} of ${ids.length} differ`,
            )
          }
          console.log('wheat', seconds, view.name, view.draws.map(({ ids }) => ids.length).join(' '))
        }
      }
    },
    async (page) => {
      await setup(page, 'webgpu', 'high')
      await page.addInitScript(installSampler, cells)
    },
    true,
  )
}

type Sample = {
  mask: string
  views: {
    name: string
    eye: number[]
    planes: number[]
    range: number[]
    draws: { kind: number; ids: number[] }[]
  }[]
}
declare global {
  interface Window {
    sampleLists: () => Promise<Sample>
  }
}
function installSampler(cells: number) {
  window.sampleLists = async () => {
    const app = window.landscape
    const value = (parameters: unknown, key: string): unknown => {
      const entry = Reflect.get(Object(parameters), key)
      return entry && typeof entry === 'object' && 'data' in entry ? entry.data : undefined
    }
    const names = [
      ['Wheat ears', 'Wheat stalks', 'Wheat canopy', 'Stubble'],
      ['', '', 'Reflected wheat', 'Reflected stubble'],
    ]
    const views: (Omit<Sample['views'][number], 'draws'> & {
      draws: { kind: number; base: number; slot: number }[]
    })[] = []
    let storage: { byteSize: number; read: (...args: unknown[]) => Promise<unknown> } | undefined
    let mask: Uint8Array | undefined
    app.once('postrender', () => {
      for (const name of ['Player', 'Left mirror', 'Right mirror']) {
        const camera = app.root.findByName(name)
        const component: unknown = camera && 'camera' in camera ? camera.camera : undefined
        if (!camera || !component || typeof component !== 'object') continue
        const list = names[name === 'Player' ? 0 : 1] ?? []
        const draws: { kind: number; base: number; slot: number }[] = []
        let range: number[] = []
        app.root.forEach((node) => {
          const kind = list.indexOf(node.name)
          if (kind < 0 || !node.name || !('render' in node)) return
          const [instance] = Reflect.get(Object(node.render), 'meshInstances')
          if (!instance.isVisibleFunc(Reflect.get(component, 'camera'))) return
          const command = instance.getDrawCommands(Reflect.get(component, 'camera'))
          if (!command) return
          const base = instance.getParameter('wheatBase').data
          range = Array.from(instance.getParameter('wheatRange').data)
          storage ??= instance.material.getParameter('wheatIds').data
          mask ??= Object(value(instance.material.parameters, 'cropMap')).getSource()
          draws.push({ kind, base, slot: command.slotIndex })
        })
        const { x, y, z } = camera.getPosition()
        const planes = Array.from(Object(Reflect.get(component, 'frustum')).planeData as Float32Array)
        views.push({ name, eye: [x, y, z].map(Math.fround), planes, range, draws })
      }
    })
    app.render()
    const commands = Reflect.get(app.graphicsDevice, 'indirectDrawBuffer')
    if (!storage || !commands || mask?.length !== cells) throw new Error('Missing wheat frame')
    const args = new Uint32Array(commands.byteSize / 4)
    const words = new Uint32Array(storage.byteSize / 4)
    await Promise.all([
      commands.read(0, commands.byteSize, args, true),
      storage.read(0, storage.byteSize, words, true),
    ])
    let text = ''
    for (let i = 0; i < mask.length; i += 0x8000) text += String.fromCharCode(...mask.subarray(i, i + 0x8000))
    return {
      mask: btoa(text),
      views: views.map((view) => ({
        ...view,
        draws: view.draws.map(({ kind, base, slot }) => ({
          kind,
          ids: Array.from(words.subarray(base, base + (args[slot * 5 + 1] ?? 0))),
        })),
      })),
    }
  }
}

const chosen = process.argv.slice(2)
const wanted = (name: string) => !chosen.length || chosen.includes(name)
if (wanted('wheat')) await matchingWheat()
for (const job of ['field', 'city', 'night'] as const) if (wanted(job)) await matching(job)
assert.deepEqual(differences, [], `Pictures differ. See ${folder}`)
