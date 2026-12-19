import assert from 'node:assert/strict'
import { recordKey } from '../src/records.ts'
import { hz } from '../src/simulation/harvest.ts'
import { currentNight, currentSpeedrun } from './bangkok-route.ts'
import { checkStalls } from './pace.ts'
import { inspect, trackMemory } from './preview.ts'

const trace = currentSpeedrun()
const field = trace.fieldTicks
if (!field) throw new Error('Missing field split')
const cut = trace.ticks - currentNight.ticks
const quality = process.argv[2] ?? 'high'
assert.ok(['low', 'medium', 'high'].includes(quality))
const prepared = process.argv.includes('--prepared')
const cancelled = process.argv.includes('--cancel')
assert.ok(!(prepared && cancelled))

await inspect(
  async (page) => {
    const peak = await trackMemory(page)
    const release = Promise.withResolvers<void>()
    if (prepared) {
      await page.locator('#home [data-do=speedrun]').click()
      await page.locator('#playing:not([hidden])').waitFor({ timeout: 180000 })
      await page.locator('#cityLoad').waitFor({ state: 'hidden' })
      assert.equal(await page.locator('#clock').textContent(), '00:00.000')
      await page.keyboard.press('Escape')
      await page.locator('#pause [data-do=home]').click()
    } else if (cancelled) {
      const sky = '**/textures/bangkok-sky.webp'
      await page.route(sky, async (route) => {
        await release.promise
        await route.continue()
      })
      const requested = page.waitForRequest(sky)
      await page.locator('#home [data-do=practice]').click()
      await page.locator('[data-do=bangkok]').click()
      await requested
      await page.locator('[data-do=cancelLoad]').click()
    }
    await page.locator('#home [data-do=records]').click()
    await page.locator('[data-do=watchSpeedrun]').waitFor()
    const ready = await page.evaluateHandle(() => {
      const app = window.landscape
      const gpu = GPUDevice.prototype
      let render = 0,
        compute = 0,
        pending = 0,
        peak = 0,
        failed = 0
      const create = gpu.createRenderPipelineAsync
      const prepare = gpu.createComputePipelineAsync
      async function track<T>(work: Promise<T>) {
        peak = Math.max(peak, ++pending)
        try {
          return await work
        } catch (error) {
          failed++
          throw error
        } finally {
          pending--
        }
      }
      gpu.createRenderPipelineAsync = function (descriptor) {
        render++
        return track(create.call(this, descriptor))
      }
      gpu.createComputePipelineAsync = function (descriptor) {
        compute++
        return track(prepare.call(this, descriptor))
      }
      document.querySelector<HTMLButtonElement>('[data-do=watchSpeedrun]')?.click()
      app.timeScale = 1
      return () => {
        for (const texture of app.graphicsDevice.textures) if (texture.name === 'Pipeline warm-up') return
        if (!pending) return { render, compute, peak, failed }
      }
    })
    release.resolve()
    const result = await page.evaluate(
      async ({ ready, field, cut, hz, prepared, cancelled }) => {
        const app = window.landscape
        const device = app.graphicsDevice
        const clock = document.getElementById('clock')
        const loader = document.getElementById('cityLoad')
        const rpm = document.getElementById('rpm')
        const night = app.root.findByName('Bangkok')
        if (!clock || !loader || !night || !rpm) throw new Error('Missing HUD or bike scene')
        const ticks = () =>
          Math.round((Number(clock.textContent?.slice(0, 2)) * 60 + Number(clock.textContent?.slice(3))) * hz)
        const frame = () => new Promise<void>((resolve) => app.once('frameend', () => resolve()))
        async function waitForBuild(initial: number, split: number) {
          if (prepared) return
          const end = performance.now() + ((split - ticks()) * 1000) / hz
          for (;;) {
            await frame()
            const state = ready()
            if (
              state &&
              state.render > initial &&
              (!cancelled ||
                (app.root.findByName('Shop and stop signs') && app.root.findByName('Mirror road')))
            )
              return
            if (ticks() >= split || performance.now() > end) throw new Error('Missed preparation deadline')
          }
        }
        async function jump(to: number) {
          app.timeScale = 0
          await frame()
          app.fire('update', (to - ticks() + 1e-6) / hz)
          await frame()
          if (ticks() !== to || !loader?.hidden) throw new Error(`Could not seek to tick ${to}`)
        }
        await waitForBuild(0, field)
        await jump(field + 3)
        for (let i = 0; i < 5; i++) await frame()
        const city = ready()
        if (!city) throw new Error('City warm-up unfinished')
        await jump(field + 11 * hz)
        app.timeScale = 1
        if (!cancelled) await waitForBuild(city.render, cut - hz)
        await jump(cut - hz)
        for (let i = 0; i < 12; i++) await frame()
        if (!app.root.findByName('Luxembourg City')?.enabled) throw new Error('Expected Line 10')
        const gpu = GPUDevice.prototype
        const create = gpu.createRenderPipeline
        const compute = gpu.createComputePipeline
        const misses: string[] = []
        gpu.createRenderPipeline = function (descriptor) {
          const target = device.renderTarget
          misses.push(`${ticks()} ${target?.name} ${descriptor.primitive?.topology}`)
          return create.call(this, descriptor)
        }
        gpu.createComputePipeline = function (descriptor) {
          misses.push(`${ticks()} compute`)
          return compute.call(this, descriptor)
        }
        const intervals: number[] = []
        const stalls: { tick: number; ms: number; at: number }[] = []
        let first = 0,
          waits = 0,
          maxFill = 0
        const warmup = ready()
        app.timeScale = 1
        const deadline = performance.now() + 15000
        // The bike reaches the first upshift within four seconds. Keep the HUD
        // visible throughout, since its first gradient paint can stall the browser GPU.
        while (ticks() < cut + 4 * hz) {
          await frame()
          const tick = ticks()
          if (performance.now() > deadline) throw new Error('Bike cut stalled')
          if (!loader.hidden) waits++
          if (!first && night.enabled) first = tick
          if (night.enabled) maxFill = Math.max(maxFill, Number.parseFloat(rpm.style.transform.slice(7)))
          const ms = app.stats.frameTime
          intervals.push(ms)
          if (ms > 50) stalls.push({ tick, ms, at: performance.now() })
        }
        intervals.sort((a, b) => a - b)
        const frameMs = [0.5, 0.95, 0.99, 1].map((p) =>
          intervals[Math.ceil(intervals.length * p) - 1]?.toFixed(2),
        )
        return {
          first,
          maxFill,
          waits,
          misses,
          warmup,
          after: ready(),
          frames: intervals.length,
          frameMs,
          stalls,
        }
      },
      { ready, field, cut, hz, prepared, cancelled },
    )
    await ready.dispose()
    console.log(JSON.stringify({ quality, prepared, cancelled, cut, ...result, peak: await peak() }, null, 2))
    assert.ok(await page.locator('#playing.night #rpm').isVisible())
    assert.ok(result.first >= cut && result.first < cut + hz)
    assert.ok(result.maxFill > 0.85)
    assert.equal(result.waits, 0)
    assert.deepEqual(result.misses, [])
    assert.ok(result.warmup)
    assert.deepEqual(result.after, result.warmup)
    assert.equal(result.warmup.failed, 0)
    assert.equal(result.warmup.peak, prepared ? 0 : 1)
    assert.equal(result.warmup.compute, prepared ? 0 : 4)
    checkStalls(result.stalls.map(({ at }) => at))
    if (process.argv.includes('--check-pace')) {
      assert.equal(process.env.WEBGPU_HARDWARE, '1')
      assert.deepEqual(result.stalls, [])
    }
  },
  async (page) => {
    await page.addInitScript(
      ({ key, trace, quality }) => {
        // Firefox also runs initialization in the blank page before navigation.
        if (location.protocol !== 'http:') return
        localStorage.setItem(key, JSON.stringify(trace))
        localStorage.setItem(
          'woot.settings.1',
          JSON.stringify({ quality, sound: true, music: true, language: 'en' }),
        )
      },
      { key: recordKey('speedrun', trace.seed), trace, quality },
    )
  },
  true,
)
