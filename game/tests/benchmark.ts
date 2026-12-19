import assert from 'node:assert/strict'
import { recordKey, time } from '../src/records.ts'
import { harvestRules, hz } from '../src/simulation/harvest.ts'
import { night } from './bangkok-route.ts'
import { busReplay } from './bus-route.ts'
import { checkLowPace, checkStalls } from './pace.ts'
import { inspect, sceneReady } from './preview.ts'
import { profile } from './profile.ts'
import { fieldRun } from './route.ts'

declare global {
  interface Window {
    submitted: number
  }
}

// Count encoded draws, including mip generation and instancing, in this benchmark page only.
function countTriangles() {
  window.submitted = 0
  const topologies = new WeakMap<GPURenderPipeline, GPUPrimitiveTopology>()
  const active = new WeakMap<GPURenderPassEncoder, GPUPrimitiveTopology>()
  const gpu = GPUDevice.prototype
  const create = gpu.createRenderPipeline
  const compile = gpu.createRenderPipelineAsync
  gpu.createRenderPipeline = function (descriptor) {
    const pipeline = create.call(this, descriptor)
    topologies.set(pipeline, descriptor.primitive?.topology ?? 'triangle-list')
    return pipeline
  }
  gpu.createRenderPipelineAsync = async function (descriptor) {
    const pipeline = await compile.call(this, descriptor)
    topologies.set(pipeline, descriptor.primitive?.topology ?? 'triangle-list')
    return pipeline
  }
  const pass = GPURenderPassEncoder.prototype
  const { setPipeline, draw, drawIndexed } = pass
  pass.setPipeline = function (pipeline) {
    const topology = topologies.get(pipeline)
    if (!topology) throw new Error('Untracked WebGPU render pipeline')
    active.set(this, topology)
    setPipeline.call(this, pipeline)
  }
  function count(encoder: GPURenderPassEncoder, vertices: number, instances = 1) {
    const topology = active.get(encoder)
    if (topology === 'triangle-list') window.submitted += instances * Math.floor(vertices / 3)
    if (topology === 'triangle-strip') window.submitted += instances * Math.max(0, vertices - 2)
  }
  pass.draw = function (vertices, instances, ...rest) {
    count(this, vertices, instances)
    draw.call(this, vertices, instances, ...rest)
  }
  pass.drawIndexed = function (indices, instances, ...rest) {
    count(this, indices, instances)
    drawIndexed.call(this, indices, instances, ...rest)
  }
  pass.drawIndirect = pass.drawIndexedIndirect = () => {
    throw new Error('Indirect commands need a GPU counter readback')
  }
}

const bike = process.argv.includes('bangkok')
const city = process.argv.includes('bus') || bike
const replay = bike ? night : city ? busReplay(!!process.env.LONG) : fieldRun(true, harvestRules)
const settings = process.argv[2] ?? 'high'
if (!['low', 'medium', 'high'].includes(settings)) throw new Error('Invalid preset')
const checkPace = checkLowPace(settings)
await inspect(async (page) => {
  await page.evaluate(
    ({ record, key, quality }) => {
      localStorage.setItem(key, JSON.stringify(record))
      localStorage.setItem('woot.settings.1', JSON.stringify({ quality }))
    },
    { record: replay, key: recordKey(replay.mode, replay.seed, replay.rules), quality: settings },
  )
  await page.addInitScript(countTriangles)
  await page.reload()
  await page.locator('#home [data-do=records]').click()
  if (city) {
    await page.evaluate(() => {
      window.landscape.timeScale = 0
    })
    await page.locator(bike ? '[data-do=watchBangkok7]' : '[data-do=watchBus3]').click()
    await sceneReady(page, bike ? 'Bangkok' : 'Luxembourg City')
  }
  await page.waitForTimeout(1000)
  if (process.env.PROFILE) await page.evaluate(profile)
  const result = await page.evaluate(
    async ({ rate, cabOnly, transfer, city, bike }) => {
      const app = window.landscape
      const clock = document.getElementById('clock')
      const results = document.getElementById('results')
      if (!clock || !results) throw new Error('Missing race UI')
      const frames: number[] = [],
        triangles: number[] = [],
        draws: number[] = []
      const modes =
        bike && !cabOnly
          ? ['chase', 'cab', 'high', 'scenic', 'chase', 'cab', 'high', 'scenic', 'chase']
          : city
            ? cabOnly
              ? ['cab']
              : [
                  'chase',
                  'cab',
                  'high',
                  'scenic',
                  'saloon',
                  'chase',
                  'cab',
                  'high',
                  'scenic',
                  'saloon',
                  'chase',
                ]
            : cabOnly
              ? ['cab', 'transfer']
              : ['chase', 'cab', 'high', 'chase', 'cab', 'chase', 'transfer']
      const timings =
        bike && !cabOnly
          ? [24, 43, 59, 72, 100, 123, 137, 156]
          : city
            ? cabOnly
              ? []
              : [22, 47, 63, 86, 109, 122, 151, 179, 191, 205]
            : cabOnly
              ? [transfer, 180]
              : [22, 58, 87, 119, 145, transfer, 180]
      let mode = 0
      const peaks = modes.map((name) => ({
        name,
        draws: 0,
        triangles: 0,
        worst: 0,
        atSeconds: 0,
        over25ms: 0,
        hitches: 0,
      }))
      const metrics = (v: number[]) => {
        v.sort((a, b) => a - b)
        return [0.5, 0.95, 0.99, 1].map((q) => Number(v[Math.ceil(v.length * q) - 1]?.toFixed(2)))
      }
      let textures = 0,
        memory = 0,
        elapsedMs = 0
      const stalls: number[] = []
      const scene = Array.from(app.graphicsDevice.textures).find((texture) => texture.name === 'SceneColor')
      const sceneSizes = new Map<number, { width: number; height: number; frames: number }>()
      window.submitted = 0
      window.profileRun?.start()
      return new Promise<{
        width: number
        height: number
        frames: number
        fps: number
        frameMs: number[]
        draws: number[]
        triangles: number[]
        over50ms: number
        stalls: number[]
        engineMiB: number
        textureMiB: number
        sceneSizes: { width: number; height: number; frames: number }[]
        peaks: typeof peaks
      }>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Replay timeout')), 350000)
        function sample() {
          const ms = app.stats.frameTime
          elapsedMs += ms
          if (ms > 50) stalls.push(elapsedMs)
          const target = scene ?? app.graphicsDevice
          const size = sceneSizes.get(target.width)
          if (size) size.frames++
          else sceneSizes.set(target.width, { width: target.width, height: target.height, frames: 1 })
          const elapsed = clock?.textContent ?? ''
          const seconds = Number(elapsed.slice(0, 2)) * 60 + Number(elapsed.slice(3))
          const peak = peaks[mode]
          if (peak) {
            peak.draws = Math.max(peak.draws, app.stats.drawCallCount)
            peak.triangles = Math.max(peak.triangles, window.submitted)
            if (ms > peak.worst) {
              peak.atSeconds = seconds
              peak.worst = ms
            }
            if (ms > 25) peak.over25ms++
            if (ms > 50) peak.hitches++
          }
          frames.push(ms)
          draws.push(app.stats.drawCallCount)
          triangles.push(window.submitted)
          window.submitted = 0
          textures = Math.max(textures, app.stats.vramTextureBytes)
          memory = Math.max(memory, app.stats.vramTotalBytes)
          if (seconds >= (timings[mode] ?? Infinity)) {
            mode++
            window.profileRun?.cut(modes[mode] ?? 'end', seconds)
            if (!cabOnly && (city || mode < 6)) {
              window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
              if (!city && mode === 5) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
            }
          }
          if (results?.hidden) return
          clearTimeout(timer)
          app.off('frameend', sample)
          if (window.profileRun) app.autoRender = false
          const { width, height } = app.graphicsDevice
          resolve({
            width,
            height,
            frames: frames.length,
            fps: (frames.length * 1000) / elapsedMs,
            frameMs: metrics(frames),
            draws: metrics(draws),
            triangles: metrics(triangles),
            over50ms: stalls.length,
            stalls,
            engineMiB: memory / 1048576,
            textureMiB: textures / 1048576,
            sceneSizes: Array.from(sceneSizes.values()),
            peaks,
          })
        }
        app.timeScale = rate
        app.on('frameend', sample)
        if (!city) document.querySelector<HTMLButtonElement>('[data-do=watchPractice]')?.click()
        if (cabOnly) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
      })
    },
    {
      transfer: (replay.commands.at(-2) ?? replay.ticks) / hz + 1,
      rate: Number(process.env.RATE ?? 1),
      city,
      bike,
      cabOnly: process.argv.includes('cab'),
    },
  )
  if (process.env.PROFILE) {
    // Let the final timestamp mappings finish without submitting extra frames.
    await page.waitForFunction(
      () => window.landscape.graphicsDevice.gpuProfiler.pastFrameAllocations.size === 0,
      undefined,
      { timeout: 5000 },
    )
    const diagnostics = await page.evaluate(() => {
      if (!window.profileRun) throw new Error('Missing GPU profile')
      const { intervals, ...rest } = window.profileRun.finish()
      intervals.sort((a, b) => a - b)
      return {
        ...rest,
        samples: intervals.length,
        gpuMs: [0.5, 0.95, 0.99, 1].map((q) => intervals[Math.ceil(intervals.length * q) - 1]?.toFixed(2)),
      }
    })
    console.log('GPU median / p95 / p99 / max', JSON.stringify(diagnostics))
    assert.equal(diagnostics.samples, diagnostics.timer ? result.frames : 0)
  }
  assert.equal(await page.locator('#resultTime').textContent(), time(replay.ticks))
  console.log(settings, 'median / p95 / p99 / max', JSON.stringify(result, null, 2))
  assert.ok((result.triangles[0] ?? 0) > 0)
  const p95 = result.frameMs[1] ?? Infinity
  if (checkPace) {
    checkStalls(result.stalls)
    assert.ok(result.fps >= 30, `Low averaged ${result.fps.toFixed(1)} fps`)
    assert.ok(p95 <= 33.5, `Low p95 was ${p95} ms`)
  }
  if (p95 > (settings === 'low' ? 33.5 : 16.7) || result.over50ms) {
    console.warn('Check p95 and hitches against a run on the same hardware.')
  }
  if (
    (result.draws[0] ?? Infinity) > 200 ||
    (result.draws[3] ?? Infinity) > 300 ||
    (result.triangles[3] ?? Infinity) > 1_500_000 ||
    result.engineMiB > 512 ||
    result.textureMiB > 256
  ) {
    throw new Error('Run exceeds the resource budgets in docs/PERFORMANCE.md')
  }
})
