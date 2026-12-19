import assert from 'node:assert/strict'
import { recordKey, time } from '../src/records.ts'
import { approachRules } from '../src/simulation/approaches.ts'
import { routeRules } from '../src/simulation/bus.ts'
import { harvestRules, hz } from '../src/simulation/harvest.ts'
import { currentNight, night } from './bangkok-route.ts'
import { busReplay } from './bus-route.ts'
import { checkLowPace, checkStalls } from './pace.ts'
import { inspect, sceneReady } from './preview.ts'
import { profile } from './profile.ts'
import { fieldRun } from './route.ts'
import { installTriangleCounter } from './triangle-counter.ts'

const bike = process.argv.includes('bangkok')
const city = process.argv.includes('bus') || bike
const legacy = process.argv.includes('--legacy')
const replay = bike
  ? legacy
    ? night
    : currentNight
  : city
    ? busReplay(!!process.env.LONG, 0, legacy ? routeRules : approachRules)
    : fieldRun(true, harvestRules)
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
  await page.addInitScript(installTriangleCounter)
  await page.reload()
  await page.locator('#home [data-do=records]').click()
  await page.locator('#records[aria-busy=false]').waitFor()
  if (city) {
    await page.evaluate(() => {
      window.landscape.timeScale = 0
    })
    const watch = bike ? 'watchBangkok' : 'watchBus'
    await page.locator(`[data-do=${watch}${legacy ? replay.rules : ''}]`).click()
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
        frameModes: number[] = [],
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
      const context = document.querySelector('canvas')?.getContext('webgpu')
      if (!(context instanceof GPUCanvasContext)) throw new Error('Missing WebGPU canvas')
      const device: unknown = context.getConfiguration?.()?.device ?? Reflect.get(app.graphicsDevice, 'wgpu')
      if (!(device instanceof GPUDevice)) throw new Error('Missing WebGPU device for triangle measurement')
      const counter = window.countTriangles(device, !!window.profileRun && !city)
      window.profileRun?.start()
      await new Promise<void>((resolve, reject) => {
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
          // PlayCanvas publishes this counter as stats.drawCallCount at the start of the next tick.
          const drawCalls = app.graphicsDevice._drawCallsPerFrame
          const peak = peaks[mode]
          if (peak) {
            peak.draws = Math.max(peak.draws, drawCalls)
            if (ms > peak.worst) {
              peak.atSeconds = seconds
              peak.worst = ms
            }
            if (ms > 25) peak.over25ms++
            if (ms > 50) peak.hitches++
          }
          frames.push(ms)
          draws.push(drawCalls)
          frameModes.push(mode)
          counter.sample()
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
          resolve()
        }
        app.timeScale = rate
        app.on('frameend', sample)
        if (!city) document.querySelector<HTMLButtonElement>('[data-do=watchPractice]')?.click()
        if (cabOnly) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
      })
      const { width, height } = app.graphicsDevice
      const { triangles, indirectDraws, indirectTriangles, peakMirrorTriangles } = await counter.finish()
      for (const [i, n] of triangles.entries()) {
        const peak = peaks[frameModes[i] ?? -1]
        if (peak) peak.triangles = Math.max(peak.triangles, n)
      }
      return {
        width,
        height,
        frames: frames.length,
        fps: (frames.length * 1000) / elapsedMs,
        frameMs: metrics(frames),
        draws: metrics(draws),
        triangles: metrics(triangles),
        indirectDraws,
        indirectTriangles,
        peakMirrorTriangles: window.profileRun && !city ? peakMirrorTriangles : undefined,
        over50ms: stalls.length,
        stalls,
        engineMiB: memory / 1048576,
        textureMiB: textures / 1048576,
        sceneSizes: Array.from(sceneSizes.values()),
        peaks,
      }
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
    if (result.peakMirrorTriangles !== undefined) diagnostics.peakMirrorTriangles = result.peakMirrorTriangles
    console.log('GPU median / p95 / p99 / max', JSON.stringify(diagnostics))
    assert.equal(diagnostics.samples, diagnostics.timer ? result.frames : 0)
  }
  assert.equal(await page.locator('#resultTime').textContent(), time(replay.ticks))
  console.log(
    settings,
    'median / p95 / p99 / max',
    JSON.stringify({ rules: replay.rules, ...result }, null, 2),
  )
  assert.ok((result.draws[0] ?? 0) > 0, 'Missing PlayCanvas draw counts')
  assert.ok((result.triangles[0] ?? 0) > 0)
  if (!city) assert.ok(result.indirectDraws && result.indirectTriangles, 'Missing submitted wheat')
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
