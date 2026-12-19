import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Entity } from 'playcanvas'
import { recordKey, time } from '../src/records.ts'
import { hz } from '../src/simulation/harvest.ts'
import { busReplay } from './bus-route.ts'
import { inspect } from './preview.ts'

const folder = process.env.CAPTURES
if (!folder) throw new Error('Supply CAPTURES directory')
await mkdir(folder, { recursive: true })
const png = !!process.env.PNG
const replay = busReplay(!!process.env.LONG)
const shots = (
  process.env.SHOTS ??
  '0:0,2.1:0,15:0,20:0,23:1,39:0,43:3,59:2,72:0,80:3,83:1,124:0,128:3,163:0,164:1,180:0,210:0,219:3'
).split(',')
await inspect(
  async (page) => {
    await page.locator('#home [data-do=records]').click()
    await page.locator('[data-do=watchBus3]').click({ timeout: 3000 })
    await page.waitForFunction(
      () => window.landscape.root.findByName('Luxembourg City')?.enabled,
      undefined,
      { timeout: 15000 },
    )
    await page.evaluate(() => {
      window.landscape.autoRender = false
    })
    let tick = 0,
      camera = 0
    for (const shot of shots) {
      const [seconds = 0, mode = 0] = shot.split(':').map(Number)
      const target = Math.round(seconds * hz)
      if (target < tick || target > replay.ticks || mode < 0 || mode > 4)
        throw new Error(`Invalid capture request ${shot}`)
      const result = await page.evaluate(
        ({ cycles, count, hz, png }) => {
          const app = window.landscape
          for (let i = 0; i < cycles; i++)
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
          for (let t = 0; t < count; t += 12) app.fire('update', Math.min(12, count - t) / hz)
          app.fire('update', 0)
          app.render()
          const e = app.root.findByName('Fleet 317') as Entity
          const p = e.getPosition(),
            eye = app.root.findByName('Player')?.getPosition()
          const canvas = document.querySelector('canvas')
          if (!canvas) throw new Error('No canvas')
          return {
            image: png ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.965),
            clock: document.getElementById('clock')?.textContent,
            bus: [p.x, p.y, p.z],
            cam: [eye?.x, eye?.y, eye?.z],
            draws: app.stats.drawCallCount,
            bytes: app.stats.vramTotalBytes,
          }
        },
        { cycles: (mode - camera + 5) % 5, count: target - tick, hz, png },
      )
      const file = join(folder, `bus-${seconds}-${mode}`)
      await writeFile(
        `${file}.${png ? 'png' : 'jpg'}`,
        Buffer.from(result.image.slice(result.image.indexOf(',') + 1), 'base64'),
      )
      if (process.env.HUD) await page.screenshot({ path: `${file}-hud.jpg`, quality: 94 })
      console.log(
        shot,
        result.clock,
        result.bus.map((v) => v.toFixed(1)),
        result.draws,
        (result.bytes / 1048576).toFixed(1),
      )
      if (result.clock !== time(target)) throw new Error('Clock divergence')
      camera = mode
      tick = target
    }
  },
  async (page) => {
    if (process.env.WIDE) await page.setViewportSize({ width: 1920, height: 960 })
    await page.addInitScript(
      ({ key, run, quality }) => {
        localStorage.setItem(key, JSON.stringify(run))
        localStorage.setItem('woot.settings.1', JSON.stringify({ quality, sound: false, music: false }))
      },
      {
        key: recordKey('bus', replay.seed, replay.rules),
        run: replay,
        quality: process.env.QUALITY ?? 'high',
      },
    )
  },
  true,
)
