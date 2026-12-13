import assert from 'node:assert/strict'
import { recordKey, time } from '../src/records.ts'
import { dischargeTime, hz } from '../src/simulation/harvest.ts'
import { night } from './bangkok-route.ts'
import { busReplay } from './bus-route.ts'
import { inspect } from './preview.ts'
import { profile } from './profile.ts'
import { fieldRun } from './route.ts'

declare global {
  interface Window {
    submitted: number
  }
}
const bike = process.argv.includes('bangkok')
const city = process.argv.includes('bus') || bike
const replay = bike ? night : city ? busReplay(!!process.env.LONG) : fieldRun(true)
const settings = process.argv[2] ?? 'high'
if (!['low', 'medium', 'high'].includes(settings)) throw new Error('Invalid preset')
await inspect(async (page) => {
  await page.evaluate(
    ({ record, key, quality }) => {
      localStorage.setItem(key, JSON.stringify(record))
      localStorage.setItem('woot.settings.1', JSON.stringify({ quality }))
    },
    { record: replay, key: recordKey(replay.mode, replay.seed, replay.rules), quality: settings },
  )
  await page.reload()
  await page.locator('#home [data-do=records]').click()
  if (city) {
    await page.evaluate(() => {
      window.landscape.timeScale = 0
    })
    await page.locator(bike ? '[data-do=watchBangkok]' : '[data-do=watchBus]').click()
    await page.waitForFunction(
      (name) => window.landscape.root.findByName(name)?.enabled,
      bike ? 'Bangkok' : 'Luxembourg City',
    )
  }
  await page.waitForTimeout(1000)
  // Instrument only this bench page. Count the submitted triangles of every
  // pass, including the instances and all shadow cascades.
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    if (!gl) throw new Error('Expected WebGL 2')
    window.submitted = 0
    const elements = gl.drawElements.bind(gl)
    const instances = gl.drawElementsInstanced.bind(gl)
    gl.drawElements = (mode, count, type, offset) => {
      if (mode === gl.TRIANGLES) window.submitted += count / 3
      else if (mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN)
        window.submitted += Math.max(0, count - 2)
      elements(mode, count, type, offset)
    }
    gl.drawElementsInstanced = (mode, count, type, offset, n) => {
      if (mode === gl.TRIANGLES) window.submitted += (n * count) / 3
      else if (mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN)
        window.submitted += n * Math.max(0, count - 2)
      instances(mode, count, type, offset, n)
    }
    const arrays = gl.drawArrays.bind(gl)
    const repeated = gl.drawArraysInstanced.bind(gl)
    gl.drawArrays = (mode, first, count) => {
      if (mode === gl.TRIANGLES) window.submitted += count / 3
      else if (mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN)
        window.submitted += Math.max(0, count - 2)
      arrays(mode, first, count)
    }
    gl.drawArraysInstanced = (mode, first, count, n) => {
      if (mode === gl.TRIANGLES) window.submitted += (n * count) / 3
      else if (mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN)
        window.submitted += n * Math.max(0, count - 2)
      repeated(mode, first, count, n)
    }
  })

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
        memory = 0
      window.submitted = 0
      return new Promise<{
        width: number
        height: number
        frames: number
        fps: number
        frameMs: number[]
        draws: number[]
        triangles: number[]
        over50ms: number
        engineMiB: number
        textureMiB: number
        peaks: typeof peaks
      }>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Replay timeout')), 350000)
        function sample() {
          const ms = app.stats.frameTime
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
          const { width, height } = app.graphicsDevice
          resolve({
            width,
            height,
            frames: frames.length,
            fps: (frames.length * 1000) / frames.reduce((a, b) => a + b, 0),
            frameMs: metrics(frames),
            draws: metrics(draws),
            triangles: metrics(triangles),
            over50ms: frames.filter((t) => t > 50).length,
            engineMiB: memory / 1048576,
            textureMiB: textures / 1048576,
            peaks,
          })
        }
        app.timeScale = rate
        app.on('frameend', sample)
        if (!city) document.querySelector<HTMLButtonElement>('[data-do=watchLegacy]')?.click()
        if (cabOnly) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
      })
    },
    {
      transfer: (replay.ticks - dischargeTime) / hz,
      rate: Number(process.env.RATE ?? 1),
      city,
      bike,
      cabOnly: process.argv.includes('cab'),
    },
  )
  if (process.env.PROFILE) {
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
  }
  assert.equal(await page.locator('#resultTime').textContent(), time(replay.ticks))
  console.log(settings, 'median / p95 / p99 / max', JSON.stringify(result, null, 2))
  if ((result.frameMs[1] ?? Infinity) > 16.7 || result.over50ms) {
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
