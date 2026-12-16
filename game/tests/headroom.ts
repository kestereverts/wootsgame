import assert from 'node:assert/strict'
import { time } from '../src/records.ts'
import { hz } from '../src/simulation/harvest.ts'
import { inspect, sceneReady } from './preview.ts'

const quality = process.argv[2] ?? 'high'
assert.ok(['high', 'medium', 'low'].includes(quality))
const shots = [
  [10, 0],
  [34, 0],
  [36, 0],
  [36, 1],
  [40, 0],
  [71, 0],
  [90, 0],
  [143, 0],
  [164, 0],
] as const

// A 60 Hz display hides spare capacity. Time short batches through GPU
// completion at the same frozen poses, outside the presentation loop.
await inspect(
  async (page) => {
    await page.locator('[data-do=practice]').click()
    await page.locator('[data-do=nightDemo]').click()
    await sceneReady(page)
    const results = await page.evaluate(
      async ({ shots, hz }) => {
        const app = window.landscape
        const device = app.graphicsDevice
        const context = document.querySelector('canvas')?.getContext('webgpu')
        if (!(context instanceof GPUCanvasContext)) throw new Error('Missing WebGPU canvas')
        const gpu = context.getConfiguration()?.device
        if (!gpu || gpu.adapterInfo.isFallbackAdapter) throw new Error('Hardware WebGPU required')
        const queue = gpu.queue
        const scene = Array.from(device.textures).find((texture) => texture.name === 'SceneColor')
        const clock = document.getElementById('clock')
        const cycle = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
        for (let i = 0; i < 4; i++) cycle()
        const rows = []
        let last = 0,
          camera = 0
        app.autoRender = false
        for (const [seconds, view] of shots) {
          for (let i = 0; i < (view - camera + 4) % 4; i++) cycle()
          const tick = seconds * hz
          app.fire('update', (tick - last + 1e-6) / hz)
          last = tick
          camera = view
          const timings: number[] = []
          for (let batch = 0; batch < 11; batch++) {
            const start = performance.now()
            for (let i = 0; i < 8; i++) {
              app.fire('update', 0)
              app.render()
            }
            await queue.onSubmittedWorkDone()
            if (batch >= 2) timings.push((performance.now() - start) / 8)
          }
          timings.sort((a, b) => a - b)
          const median = timings[4]
          if (!median || device.isContextLost()) throw new Error('Invalid batch')
          rows.push({
            clock: clock?.textContent,
            camera: view ? 'helmet' : 'chase',
            width: scene?.width ?? device.width,
            height: scene?.height ?? device.height,
            medianMs: Number(median.toFixed(2)),
            spareMsAt60Hz: Number((1000 / 60 - median).toFixed(2)),
          })
        }
        return { width: device.width, height: device.height, rows }
      },
      { shots, hz },
    )
    for (const [i, row] of results.rows.entries()) {
      assert.equal(row.clock, time((shots[i]?.[0] ?? 0) * hz))
      assert.equal(row.width, results.width)
      assert.equal(row.height, results.height)
    }
    console.log(quality, 'fixed-resolution render batches', JSON.stringify(results.rows))
    await page.evaluate(() => window.landscape.destroy())
  },
  async (page) => {
    await page.setViewportSize({
      width: Number(process.env.WIDTH ?? 1920),
      height: Number(process.env.HEIGHT ?? 1080),
    })
    await page.addInitScript(
      (quality) =>
        localStorage.setItem('woot.settings.1', JSON.stringify({ quality, sound: false, music: false })),
      quality,
    )
  },
  true,
)
