import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { recordKey, time } from '../src/records.ts'
import { harvestRules, hz } from '../src/simulation/harvest.ts'
import { inspect } from './preview.ts'
import { fieldRun } from './route.ts'

const folder = process.env.CAPTURES
if (!folder) throw new Error('Set CAPTURES to the output directory')
await mkdir(folder, { recursive: true })
const replay = fieldRun(true, harvestRules)
const poses = [
  [0, 'menu'],
  [10, 'chase'],
  [10, 'cab'],
  [22, 'cab'],
  [27, 'cab'],
  [27, 'chase'],
  [29, 'chase'],
  [31, 'chase'],
  [33, 'chase'],
  [35, 'chase'],
  [51, 'cab'],
  [86.8, 'cab'],
  [86.8, 'high'],
  [130, 'cab'],
  [155, 'cab'],
  [155, 'chase'],
  [161, 'chase'],
  [164, 'transfer'],
] as const
await inspect(
  async (page) => {
    let tick = 0,
      camera = 0
    await page.evaluate(() => {
      window.landscape.autoRender = false
    })
    for (const [seconds, view] of poses) {
      if (tick === 0 && seconds > 0) {
        await page.locator('#home [data-do=records]').click()
        await page.locator('[data-do=watchPractice]').click()
      }
      const target = Math.round(seconds * hz)
      const next = view === 'cab' ? 1 : view === 'high' ? 2 : 0
      const result = await page.evaluate(
        ({ cycles, count, frequency }) => {
          const app = window.landscape
          for (let i = 0; i < cycles; i++)
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
          for (let i = 0; i < count; i += 2) app.fire('update', Math.min(2, count - i) / frequency)
          app.fire('update', 0)
          app.render()
          const canvas = document.querySelector('canvas')
          if (!canvas) throw new Error('Missing harvest frame')
          return {
            image: canvas.toDataURL('image/jpeg', 0.97),
            clock: document.querySelector('#clock')?.textContent,
          }
        },
        { cycles: (next - camera + 3) % 3, count: target - tick, frequency: hz },
      )
      if (seconds > 0) assert.equal(result.clock, time(target))
      const path = join(folder, `${String(target).padStart(5, '0')}-${view}`)
      await writeFile(`${path}.jpg`, Buffer.from(result.image.slice(result.image.indexOf(',') + 1), 'base64'))
      await page.screenshot({ path: `${path}-hud.jpg`, quality: 95 })
      tick = target
      camera = next
    }
    console.log(poses.length, 'matching clean and HUD captures in', folder)
  },
  async (page) => {
    await page.addInitScript(
      ({ key, run }) => {
        if (origin === 'null') return
        localStorage.setItem(key, JSON.stringify(run))
        localStorage.setItem(
          'woot.settings.1',
          JSON.stringify({ quality: 'high', sound: false, music: false }),
        )
      },
      { key: recordKey(replay.mode, replay.seed, replay.rules), run: replay },
    )
  },
  true,
  process.argv.includes('--webgl2') ? 'webgl2' : 'webgpu',
)
