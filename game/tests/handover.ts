import assert from 'node:assert/strict'
import { recordKey } from '../src/records.ts'
import { hz } from '../src/simulation/harvest.ts'
import { campaignReplay } from './bus-route.ts'
import { inspect } from './preview.ts'

const trace = campaignReplay()
const at = trace.fieldTicks
if (!at) throw new Error('Missing field split')

await inspect(
  async (page) => {
    await page.locator('#home [data-do=records]').click()
    const stats = await page.evaluate(
      async ({ at, hz }) => {
        const app = window.landscape
        const loader = document.getElementById('cityLoad')
        const clock = document.getElementById('clock')
        const gl = document.querySelector('canvas')?.getContext('webgl2')
        if (!clock || !loader || !gl) throw new Error('Missing HUD or graphics')
        let links = 0
        const link = gl.linkProgram.bind(gl)
        gl.linkProgram = (program) => {
          links++
          link(program)
        }
        const frame = () => new Promise<void>((resolve) => app.once('frameend', () => resolve()))
        async function measure(count: number) {
          const begin = performance.now()
          const data: number[] = []
          const hitches: string[] = []
          let waits = 0
          let ready = 0
          let lastLink = 0
          links = 0
          for (let i = 0; i < count; i++) {
            await frame()
            if (!loader?.hidden) waits++
            const dt = app.stats.frameTime
            data.push(dt)
            if (!ready && app.root.findByName('Shop and stop signs')) ready = performance.now() - begin
            if (links > lastLink || dt > 50)
              hitches.push(`${clock?.textContent} ${dt.toFixed(1)}ms ${links - lastLink} links`)
            lastLink = links
          }
          data.sort((a, b) => a - b)
          return {
            ready,
            waits,
            links,
            frameMs: [0.5, 0.95, 0.99, 1].map((q) => Number(data[Math.ceil(count * q) - 1]?.toFixed(2))),
            over50ms: data.filter((v) => v > 50).length,
            hitches,
          }
        }
        for (let i = 0; i < 36; i++) await frame()
        const watch = document.querySelector<HTMLButtonElement>('[data-do=watchCampaign]')
        if (!watch || watch.hidden) throw new Error('Missing campaign trace')
        watch.click()
        app.timeScale = 1
        const generation = await measure(210)
        app.timeScale = 0
        await frame()
        const seconds = Number(clock.textContent?.slice(0, 2)) * 60 + Number(clock.textContent?.slice(3))
        const skip = at - Math.round(seconds * hz) - hz
        if (skip <= 0) throw new Error('Unexpected elapsed time')
        app.fire('update', (skip + 1e-6) / hz)
        for (let i = 0; i < 18; i++) await frame()
        app.timeScale = 1
        const transfer = await measure(188)
        const cityActive = app.root.findByName('Luxembourg City')?.enabled
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
        const cab = await measure(90)
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
        const high = await measure(60)
        return { generation, transfer, cab, high, cityActive }
      },
      { at, hz },
    )
    console.log(JSON.stringify(stats, null, 2))
    assert.equal(stats.cityActive, true)
    assert.equal(stats.transfer.waits, 0)
  },
  async (page) => {
    await page.addInitScript(
      ({ key, run }) => {
        localStorage.setItem(key, JSON.stringify(run))
        localStorage.setItem(
          'woot.settings.1',
          JSON.stringify({ quality: 'high', sound: false, music: false }),
        )
      },
      { key: recordKey('campaign', trace.seed), run: trace },
    )
  },
  true,
)
