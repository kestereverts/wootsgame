import assert from 'node:assert/strict'
import { recordKey, time } from '../src/records.ts'
import { hz } from '../src/simulation/harvest.ts'
import { text } from '../src/text.ts'
import { currentNight, currentSpeedrun } from './bangkok-route.ts'
import { checkLowPace, checkStalls } from './pace.ts'
import { inspect, trackMemory } from './preview.ts'

const trace = currentSpeedrun()
const quality = process.argv[2] ?? 'high'
assert.ok(['low', 'medium', 'high'].includes(quality))
const checkPace = checkLowPace(quality)
const full = process.env.FULL === '1'
const at = trace.fieldTicks
if (!at) throw new Error('Missing field split')

await inspect(
  async (page) => {
    const finishMemory = await trackMemory(page)
    await page.locator('#home [data-do=records]').click()
    await page.locator('[data-do=watchSpeedrun]').waitFor()
    const construction = await page.evaluateHandle(() => {
      const app = window.landscape
      let bus = 0,
        roads = 0
      const frames = app.on('frameend', () => {
        const city = app.root.findByName('Luxembourg City')
        if (!city?.findByName('Fleet 317')) return
        if (!city.findByName('Driver · 317')) bus++
        else if (!city.findByName('Carriageway')) roads++
        else frames.off()
      })
      return () => ({ bus, roads })
    })
    const stats = await page.evaluate(
      async ({ at, hz, busEnd, full, quality }) => {
        const app = window.landscape
        const loader = document.getElementById('cityLoad')
        const clock = document.getElementById('clock')
        if (!clock || !loader || !app.graphicsDevice.isWebGPU) throw new Error('Missing HUD or WebGPU')
        const device = GPUDevice.prototype
        const stalls: number[] = []
        const started = performance.now()
        const create = device.createRenderPipeline
        const compile = device.createRenderPipelineAsync
        const createCompute = device.createComputePipeline
        const compileCompute = device.createComputePipelineAsync
        let pipelines = 0,
          compute = 0,
          background = 0,
          blocking = 0,
          cityShadows = 0,
          pending = 0,
          peakPending = 0,
          failed = 0
        function warming() {
          const target = app.graphicsDevice.renderTarget
          return (target?.colorBuffer ?? target?.depthBuffer)?.name === 'Pipeline warm-up'
        }
        device.createRenderPipeline = function (descriptor) {
          pipelines++
          if (warming()) blocking++
          if (
            app.graphicsDevice.renderTarget?.depthBuffer?.name.startsWith('ShadowMap2D') &&
            app.root.findByName('Luxembourg City')?.enabled
          )
            cityShadows++
          return create.call(this, descriptor)
        }
        device.createComputePipeline = function (descriptor) {
          blocking++
          return createCompute.call(this, descriptor)
        }
        device.createComputePipelineAsync = async function (descriptor) {
          compute++
          pending++
          peakPending = Math.max(peakPending, pending)
          try {
            return await compileCompute.call(this, descriptor)
          } catch (error) {
            failed++
            throw error
          } finally {
            pending--
          }
        }
        device.createRenderPipelineAsync = async function (descriptor) {
          if (!warming()) return compile.call(this, descriptor)
          if (quality === 'low' && (descriptor.multisample?.count ?? 1) !== 1) failed++
          background++
          pending++
          peakPending = Math.max(peakPending, pending)
          try {
            return await compile.call(this, descriptor)
          } catch (error) {
            failed++
            throw error
          } finally {
            pending--
          }
        }
        const frame = () =>
          new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Handover frame timed out')), 15000)
            app.once('frameend', () => {
              clearTimeout(timeout)
              resolve()
            })
          })
        const ticks = () =>
          Math.round((Number(clock.textContent?.slice(0, 2)) * 60 + Number(clock.textContent?.slice(3))) * hz)
        async function measure(until: number | (() => boolean), readyName = 'Shop and stop signs') {
          const begin = performance.now()
          const data: number[] = []
          const hitches: string[] = []
          let waits = 0
          let ready = 0
          let previous = 0
          pipelines = 0
          const initial = background
          do {
            await frame()
            if (performance.now() - begin > 350000) throw new Error('Replay stalled during handover check')
            if (!loader?.hidden) waits++
            const dt = app.stats.frameTime
            if (dt > 50) stalls.push(performance.now() - started)
            data.push(dt)
            if (!ready && app.root.findByName(readyName)) ready = performance.now() - begin
            if (pipelines > previous || dt > 50)
              hitches.push(`${clock?.textContent} ${dt.toFixed(1)}ms ${pipelines - previous} pipelines`)
            previous = pipelines
          } while (typeof until === 'number' ? data.length < until : !until())
          data.sort((a, b) => a - b)
          return {
            ready,
            waits,
            pipelines,
            background: background - initial,
            over25ms: data.filter((v) => v > 25).length,
            frames: data.length,
            frameMs: [0.5, 0.95, 0.99, 1].map((q) =>
              Number(data[Math.ceil(data.length * q) - 1]?.toFixed(2)),
            ),
            over50ms: data.filter((v) => v > 50).length,
            hitches,
          }
        }
        async function approach(split: number, settle: number, readyName: string, initial: number) {
          const target = split - hz
          if (full) return measure(() => ticks() >= target, readyName)
          // A slow driver can spread compilation over much of the preceding leg.
          // Skip only the quiet part, keeping the real deadline and measuring every extra frame.
          const prepared = () => {
            if (background === initial || pending) return false
            for (const texture of app.graphicsDevice.textures)
              if (texture.name === 'Pipeline warm-up') return false
            return true
          }
          const extra = prepared()
            ? undefined
            : await measure(() => ticks() >= target || prepared(), readyName)
          if (!prepared()) throw new Error(`Background preparation missed the handover at tick ${split}`)
          if (ticks() >= target) return extra
          app.timeScale = 0
          await frame()
          const skip = target - ticks()
          if (skip <= 0) throw new Error('Unexpected elapsed time')
          app.fire('update', (skip + 1e-6) / hz)
          for (let i = 0; i < settle; i++) await frame()
          app.timeScale = 1
          return extra
        }
        for (let i = 0; i < 36; i++) await frame()
        const watch = document.querySelector<HTMLButtonElement>('[data-do=watchSpeedrun]')
        if (!watch || watch.hidden) throw new Error('Missing speedrun trace')
        watch.click()
        app.timeScale = 1
        const generation = await measure(480)
        const field = await approach(at, 18, 'Shop and stop signs', 0)
        const preparedCity = background
        const transfer = await measure(188)
        const cityActive = app.root.findByName('Luxembourg City')?.enabled
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
        const cab = await measure(90)
        const nightBuild = await measure(480, 'Mirror road')
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
        const high = await measure(60)
        const bus = await approach(busEnd, 1, 'Mirror road', preparedCity)
        const bikeTransfer = await measure(188, 'Mirror road')
        const nightActive = app.root.findByName('Bangkok')?.enabled
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
        const helmet = await measure(90, 'Mirror road')
        const results = document.getElementById('results')
        const ride = full ? await measure(() => results?.hidden === false, 'Mirror road') : undefined
        device.createRenderPipeline = create
        device.createRenderPipelineAsync = compile
        device.createComputePipeline = createCompute
        device.createComputePipelineAsync = compileCompute
        const resident = { textures: app.stats.vramTextureBytes, tracked: app.stats.vramTotalBytes }
        return {
          warmup: { background, compute, blocking, cityShadows, peakPending, failed },
          stalls,
          generation,
          field,
          transfer,
          cab,
          high,
          cityActive,
          nightBuild,
          bus,
          bikeTransfer,
          helmet,
          ride,
          nightActive,
          resident,
        }
      },
      { at, hz, busEnd: trace.ticks - currentNight.ticks, full, quality },
    )
    console.log(JSON.stringify({ ...stats, peak: await finishMemory() }, null, 2))
    const slices = await construction.evaluate((read) => read())
    await construction.dispose()
    assert.ok(slices.bus > 1 && slices.roads > 1, 'Bus and road construction must each span multiple frames')
    assert.ok(stats.generation.background > 0)
    assert.ok(stats.nightBuild.background + stats.cab.background + stats.transfer.background > 0)
    assert.equal(stats.warmup.blocking, 0)
    assert.equal(
      stats.warmup.cityShadows,
      0,
      'City shadow pipelines must use the destination sun during warm-up',
    )
    assert.ok(stats.warmup.compute >= 4)
    assert.equal(stats.warmup.failed, 0)
    assert.equal(stats.warmup.peakPending, 1)
    if (checkPace) {
      checkStalls(stats.stalls)
      assert.ok(stats.transfer.pipelines <= 1, 'Only the bellows morph pipeline should remain at the bus cut')
    }
    assert.equal(stats.cityActive, true)
    assert.equal(stats.nightActive, true)
    for (const phase of Object.values(stats))
      if (phase && typeof phase === 'object' && 'waits' in phase) assert.equal(phase.waits, 0)
    if (full) {
      assert.equal(await page.locator('#resultTime').textContent(), time(trace.ticks))
      assert.equal(await page.locator('#cutTime').textContent(), time(at))
      assert.equal(
        await page.locator('#finishTime').textContent(),
        time(trace.ticks - currentNight.ticks - at),
      )
      assert.equal(await page.locator('#rideTime').textContent(), time(currentNight.ticks))
      const t = text('en')
      assert.equal(
        await page.locator('#rideStats').textContent(),
        `${t.closePass} ${trace.passes} · ${t.strikes} ${trace.strikes}`,
      )
      assert.deepEqual(
        await page.locator('#stopTimes time').allTextContents(),
        [...(trace.stops ?? []), ...(trace.districts ?? [])].map(time),
      )
    }
  },
  async (page) => {
    await page.addInitScript(
      ({ key, run, full, quality }) => {
        if (location.protocol !== 'http:') return
        localStorage.setItem(key, JSON.stringify(run))
        localStorage.setItem(
          'woot.settings.1',
          JSON.stringify({ quality, sound: full, music: full, language: 'en' }),
        )
      },
      { key: recordKey('speedrun', trace.seed), run: trace, full, quality },
    )
  },
  true,
)
