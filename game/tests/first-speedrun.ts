import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'
import { recordKey, time } from '../src/records.ts'
import { Brake, Header, Horn, Pipe, Recover } from '../src/simulation/commands.ts'
import { hz } from '../src/simulation/harvest.ts'
import { readReplay } from '../src/simulation/replay.ts'
import { currentSpeedrun } from './bangkok-route.ts'
import { checkStalls } from './pace.ts'
import { emulatePhone, inspect, speedrunReady, trackMemory } from './preview.ts'

const trace = currentSpeedrun()
const field = trace.fieldTicks
const bus = trace.stops?.at(-1)
if (!field || !bus) throw new Error('Missing speedrun splits')
const bike = field + bus
const opening = process.argv.includes('--opening')
const full = opening || process.env.FULL === '1'
// A phone-sized page with a coarse pointer, so only the current job stays on the GPU.
const phone = process.argv.includes('--phone')
const phoneMemory = 210
const quality = process.argv[process.argv.indexOf('--quality') + 1]
const preset = process.argv.includes('--quality') ? quality : undefined

const drive = async (page: Page) => {
  const peak = await trackMemory(page)
  const memory = await page.evaluateHandle(() => {
    const app = window.landscape
    const peaks: Record<string, number> = {}
    app.on('frameend', () => {
      const root = ['Luxembourg City', 'Bangkok'].find((name) => app.root.findByName(name)?.enabled)
      const job = root ?? 'Gutland'
      peaks[job] = Math.max(peaks[job] ?? 0, Math.round(app.stats.vramTotalBytes / 1048576))
    })
    return () => {
      const seen = { ...peaks }
      for (const job of Object.keys(peaks)) delete peaks[job]
      return seen
    }
  })
  const begin = performance.now()
  await page.locator('#home [data-do=speedrun]').click()
  await speedrunReady(page)
  console.log('Preparation time (ms)', Math.round(performance.now() - begin))
  const prepared = await memory.evaluate((read) => read())
  const monitor = await page.evaluateHandle(
    ({ commands, ticks, field, bike, hz, flags, full, phone }) => {
      const app = window.landscape
      const update = app.update.bind(app)
      const held = new Set<string>()
      const loader = document.getElementById('cityLoad')
      if (!loader) throw new Error('Missing speedrun UI')
      let warmups = 0
      if (app.graphicsDevice.isWebGPU) {
        const gpu = GPUDevice.prototype
        const compile = gpu.createRenderPipelineAsync
        gpu.createRenderPipelineAsync = function (descriptor) {
          const target = app.graphicsDevice.renderTarget
          if ((target?.colorBuffer ?? target?.depthBuffer)?.name === 'Pipeline warm-up') warmups++
          return compile.call(this, descriptor)
        }
      }
      const link = WebGL2RenderingContext.prototype.linkProgram
      let links = 0
      WebGL2RenderingContext.prototype.linkProgram = function (program) {
        links++
        return link.call(this, program)
      }
      const samples: Record<string, number[]> = {}
      const hitches: number[] = []
      const times: number[] = []
      let tick = 0,
        index = 0,
        remainder = 0,
        waits = 0,
        data = 0
      function key(code: string, down: boolean) {
        if (held.has(code) === down) return
        if (down) held.add(code)
        else held.delete(code)
        window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
      }
      function controls() {
        const drive = (data << 24) >> 24
        const turn = (data << 16) >> 24
        key('KeyW', drive > 0)
        key('KeyS', drive < 0)
        key('KeyA', turn < 0)
        key('KeyD', turn > 0)
        key('Space', !!(data & flags.Brake))
        for (const [code, flag] of [
          ['KeyE', flags.Header],
          ['KeyQ', flags.Pipe],
          ['KeyR', flags.Recover],
          ['KeyF', flags.Horn],
        ] as const) {
          key(code, !!(data & flag))
          if (!(flag === flags.Header && tick >= bike) && !(flag === flags.Horn && tick < field))
            key(code, false)
        }
      }
      // Split only at input and vehicle boundaries. The production input adapter
      // still has to generate every recorded command from the live key events.
      app.update = (dt) => {
        if (tick >= ticks) return update(dt)
        const cut = tick < field ? field : tick < bike ? bike : ticks
        const elapsed = (tick - (tick < field ? 0 : tick < bike ? field : bike)) / hz
        const opening = phone ? 5 : tick < bike ? 22 : 50
        const fast = !full && elapsed >= opening && tick < cut - 4 * hz
        if (!loader.hidden) waits++
        if (!fast && tick > 0) {
          const label =
            Math.abs(tick - field) <= hz
              ? 'fieldToBus'
              : Math.abs(tick - bike) <= hz
                ? 'busToBike'
                : tick < field
                  ? 'field'
                  : tick < bike
                    ? 'bus'
                    : 'bike'
          const ms = app.stats.frameTime
          samples[label] ??= []
          samples[label].push(ms)
          if (ms > 50) {
            hitches.push(tick)
            times.push(performance.now())
          }
        }
        remainder += dt * hz * (fast ? 10 : 1)
        let count = Math.floor(remainder)
        remainder -= count
        if (!count) return update(0)
        while (count && tick < ticks) {
          if (commands[index] === tick) {
            data = commands[index + 1] ?? 0
            index += 2
            controls()
          } else if (tick === field || tick === bike) controls()
          const boundary = tick < field ? field : tick < bike ? bike : ticks
          const n = Math.min(count, (commands[index] ?? ticks) - tick, boundary - tick)
          if (n <= 0) throw new Error('Non-increasing command trace')
          update(n / hz)
          tick += n
          count -= n
          if (tick === field || tick === bike || tick === ticks) {
            for (const code of held) key(code, false)
          }
        }
      }
      return () => ({
        samples,
        hitches,
        times,
        waits,
        tick,
        warmups,
        links,
        clock: document.getElementById('clock')?.textContent,
      })
    },
    {
      commands: trace.commands,
      ticks: trace.ticks,
      field,
      bike,
      hz,
      full,
      phone,
      flags: { Brake, Header, Pipe, Recover, Horn },
    },
  )
  if (opening)
    await page.waitForFunction(
      ({ read, end }) => read().tick >= end,
      { read: monitor, end: 38 * hz },
      { timeout: 90000 },
    )
  else await page.locator('#results').waitFor({ timeout: (full ? trace.ticks / hz + 90 : 300) * 1000 })
  const { samples, hitches, times, waits, tick, warmups, links, clock } = await monitor.evaluate((read) =>
    read(),
  )
  await monitor.dispose()
  for (const [name, values] of Object.entries(samples)) {
    values.sort((a, b) => a - b)
    console.log(
      name,
      values.length,
      [0.5, 0.95, 0.99, 1].map((q) => values[Math.ceil(values.length * q) - 1]?.toFixed(2)),
    )
  }
  console.log({ opening, full, tick, waits, warmups, links, hitches, peak: await peak() })
  const running = await memory.evaluate((read) => read())
  console.log('Tracked MiB', { prepared, running })
  if (phone)
    for (const [job, used] of [...Object.entries(prepared), ...Object.entries(running)])
      assert.ok(used <= phoneMemory, `${job} tracks ${used} MiB`)
  assert.equal(warmups, 0, 'Background render pipeline preparation after the start')
  assert.equal(waits, 0)
  assert.equal(links, 0, 'WebGL2 programs linked after the start')
  checkStalls(times)
  if (opening) {
    assert.ok(tick >= 38 * hz)
    assert.equal(clock, time(tick), 'The game clock must advance with live input')
    assert.ok((samples.field?.length ?? 0) > 0)
    return
  }
  const saved = await page.evaluate((key) => localStorage.getItem(key), recordKey('speedrun', trace.seed))
  assert.ok(saved)
  assert.deepEqual(readReplay(JSON.parse(saved)), trace)
  assert.equal(Object.keys(samples).length, 5)
}

await inspect(
  drive,
  async (page) => {
    if (phone) await emulatePhone(page)
    if (preset)
      await page.addInitScript((quality) => {
        if (origin !== 'null') localStorage.setItem('woot.settings.1', JSON.stringify({ quality }))
      }, preset)
  },
  false,
  phone || process.argv.includes('--webgl2') ? 'webgl2' : 'webgpu',
)
