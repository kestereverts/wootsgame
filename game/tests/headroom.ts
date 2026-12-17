import assert from 'node:assert/strict'
import { time } from '../src/records.ts'
import { hz } from '../src/simulation/harvest.ts'
import { inspect, sceneReady } from './preview.ts'

const quality = process.argv[2] ?? 'high'
assert.ok(['high', 'medium', 'low'].includes(quality))
const budget = process.argv.includes('--gpu-budget')
if (budget) assert.equal(quality, 'low', 'The integrated GPU budget applies to Low')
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
      async ({ shots, hz, budget }) => {
        const app = window.landscape
        const device = app.graphicsDevice
        const context = document.querySelector('canvas')?.getContext('webgpu')
        if (!(context instanceof GPUCanvasContext)) throw new Error('Missing WebGPU canvas')
        const gpu = context.getConfiguration()?.device
        if (!gpu || gpu.adapterInfo.isFallbackAdapter) throw new Error('Hardware WebGPU required')
        const queue = gpu.queue
        const scene = Array.from(device.textures).find((texture) => texture.name === 'SceneColor')
        const profiler = device.gpuProfiler
        const durations = new Map<number, number>()
        const report = profiler.report
        if (budget) {
          if (!gpu.features.has('timestamp-query')) throw new Error('GPU budget requires timestamp queries')
          if (scene || device.samples !== 1) throw new Error('Expected single-sampled Low canvas')
          profiler.report = (version: number, passes: number[], ms: number | undefined) => {
            report.call(profiler, version, passes, ms)
            if (passes?.length && ms !== undefined && Number.isFinite(ms) && ms > 0)
              durations.set(version, ms)
          }
          profiler.enabled = true
        }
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
          const frames = budget ? 5 : 8
          const batches = budget ? 4 : 11
          const versions: number[] = []
          for (let batch = 0; batch < batches; batch++) {
            const start = performance.now()
            for (let i = 0; i < frames; i++) {
              app.fire('update', 0)
              app.render()
              if (budget && batch > 0) versions.push(device.renderVersion)
            }
            await queue.onSubmittedWorkDone()
            if (!budget && batch >= 2) timings.push((performance.now() - start) / frames)
          }
          if (budget) {
            // Timestamp readbacks can arrive after queue completion, out of submission order.
            const end = performance.now() + 5000
            while (profiler.pastFrameAllocations.size && performance.now() < end)
              await new Promise((resolve) => setTimeout(resolve, 10))
            for (const version of versions) {
              const ms = durations.get(version)
              if (!ms) throw new Error(`Missing GPU time for frame ${version}`)
              timings.push(ms)
            }
          }
          timings.sort((a, b) => a - b)
          const median = timings[Math.floor(timings.length / 2)]
          if (!median || device.isContextLost()) throw new Error('Invalid batch')
          rows.push({
            clock: clock?.textContent,
            camera: view ? 'helmet' : 'chase',
            width: scene?.width ?? device.width,
            height: scene?.height ?? device.height,
            medianMs: budget ? median : Number(median.toFixed(2)),
            samples: timings.length,
            ...(budget
              ? { spareMsAt30Hz: Number((1000 / 30 - median).toFixed(2)) }
              : { spareMsAt60Hz: Number((1000 / 60 - median).toFixed(2)) }),
          })
        }
        if (budget) {
          profiler.enabled = false
          profiler.report = report
        }
        return { width: device.width, height: device.height, rows }
      },
      { shots, hz, budget },
    )
    console.log(
      quality,
      budget ? 'GPU timestamps' : 'fixed-resolution render batches',
      JSON.stringify(results.rows),
    )
    if (budget)
      assert.ok(
        results.width * results.height <= 737_280 && results.width * results.height > 730_000,
        'Use a viewport large enough to exercise the full Low pixel budget',
      )
    for (const [i, row] of results.rows.entries()) {
      assert.equal(row.clock, time((shots[i]?.[0] ?? 0) * hz))
      assert.equal(row.width, results.width)
      assert.equal(row.height, results.height)
      if (budget) {
        assert.equal(row.samples, 15)
        assert.ok(row.medianMs <= 25, `${row.clock} ${row.camera} exceeds 25 ms on Low`)
      }
    }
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
