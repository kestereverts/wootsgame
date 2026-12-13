import { hz } from '../src/simulation/harvest.ts'
import { inspect } from './preview.ts'

const folder = process.env.CAPTURES ?? '/tmp/bangkok'
const shots =
  process.env.SHOTS ?? '0:0,1.3:0,4:0,10:0,13:1,17:3,22:2,33:0,51:0,77:0,89:0,127:0,148:0,164:0,176:0,182:0'
const quality = process.env.QUALITY ?? 'high'
await inspect(
  async (page) => {
    await page.setViewportSize({
      width: Number(process.env.WIDTH ?? 1440),
      height: Number(process.env.HEIGHT ?? 864),
    })
    if (process.env.HOME_SHOT) await page.screenshot({ path: `${folder}/home.png` })
    await page.locator('[data-do=practice]').click()
    await page.locator('[data-do=nightDemo]').click()
    await page.waitForFunction(() => window.landscape.root.findByName('Bangkok')?.enabled, undefined, {
      timeout: 15000,
    })
    if (!process.env.DIRECTED)
      await page.evaluate(() => {
        for (let i = 0; i < 4; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
      })
    let last = 0,
      current = 0
    for (const item of shots.split(',')) {
      const [when = 0, mode = 0] = item.split(':').map(Number)
      const ticks = Math.round(when * hz)
      const stats = await page.evaluate(
        async ({ dt, cycles, hud }) => {
          const app = window.landscape
          for (let i = 0; i < cycles; i++)
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
          const ui = document.getElementById('playing')
          if (ui) ui.style.visibility = hud ? 'visible' : 'hidden'
          app.fire('update', dt)
          for (let i = 0; i < 4; i++)
            await new Promise<void>((resolve) => app.once('frameend', () => resolve()))
          return [
            document.getElementById('clock')?.textContent,
            app.stats.drawCallCount,
            app.stats.frameTime,
            Math.round(app.stats.vramTotalBytes / 1048576),
          ]
        },
        { dt: (ticks - last + 0.0000001) / hz, cycles: (mode - current + 4) % 4, hud: !!process.env.HUD },
      )
      console.log(item, stats)
      await page.screenshot({ path: `${folder}/${item.replace(':', '-')}.png` })
      current = mode
      last = ticks
    }
    await page.evaluate(() => window.landscape.destroy())
  },
  async (page) => {
    await page.addInitScript(
      (q) =>
        localStorage.setItem('woot.settings.1', JSON.stringify({ quality: q, music: false, sound: false })),
      quality,
    )
  },
  true,
)
