import assert from 'node:assert/strict'
import { recordKey, time } from '../src/records.ts'
import { hz } from '../src/simulation/harvest.ts'
import { currentNight, currentSpeedrun, night } from './bangkok-route.ts'
import { inspect, sceneReady, speedrunReady } from './preview.ts'

const record = currentSpeedrun()
const key = recordKey(record.mode, record.seed)
const endBus = record.ticks - currentNight.ticks
const bus = record.fieldTicks
if (!bus) throw new Error('Missing harvest split')
await inspect(
  async (page) => {
    const press = (key: string) => page.keyboard.press(key)
    const click = (key: string) => page.locator(`[data-do="${key}"]:visible`).click({ timeout: 4000 })
    const advance = (seconds: number) => page.evaluate((dt) => window.landscape.fire('update', dt), seconds)
    const clock = () => page.locator('#clock').textContent()
    const capture = async (name: string) => {
      if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/replay-${name}.jpg` })
    }
    async function seek(tick: number) {
      const start = performance.now()
      await page.locator('#transport input').evaluate((slider: HTMLInputElement, tick) => {
        slider.value = String(tick)
        slider.dispatchEvent(new Event('input'))
        slider.dispatchEvent(new Event('change'))
      }, tick)
      await page.waitForFunction(
        () => !document.getElementById('transport')?.hasAttribute('aria-busy'),
        undefined,
        { timeout: 15000 },
      )
      assert.equal(await clock(), time(tick))
      console.log('Seek', time(tick), Math.round(performance.now() - start), 'ms')
    }
    await click('records')
    await click('watchSpeedrun')
    let tick = 0
    for (const speed of [1, 2, 4, 8]) {
      await page.locator(`[data-rate="${speed}"]`).click()
      await advance(1)
      tick += speed * hz
      assert.equal(await clock(), time(tick))
    }
    await capture('8x')
    await press('Space')
    await advance(1)
    assert.equal(await clock(), time(tick))
    await press('ArrowLeft')
    await page.waitForFunction(() => document.getElementById('clock')?.textContent === '00:05.000')
    await press('ArrowRight')
    await page.waitForFunction(() => document.getElementById('clock')?.textContent === '00:15.000')
    const track = await page.locator('#transport input').boundingBox()
    assert.ok(track)
    await page.mouse.move(track.x + 20, track.y + track.height / 2)
    await page.mouse.down()
    await page.mouse.move(track.x + track.width * 0.2, track.y + track.height / 2, { steps: 5 })
    await advance(0.5)
    assert.equal(await clock(), time(tick))
    await page.mouse.up()
    await page.waitForFunction(() => document.getElementById('clock')?.textContent?.startsWith('01:'))
    await seek(bus + 25 * hz)
    await sceneReady(page, 'Luxembourg City')
    await capture('city')
    await seek(endBus + 34 * hz)
    await sceneReady(page)
    const snapshot = () =>
      page.evaluate(() =>
        ['clock', 'speed', 'gearbox', 'header', 'pipe', 'district', 'rideLeft'].map(
          (id) => document.getElementById(id)?.textContent,
        ),
      )
    const first = await snapshot()
    await page.setViewportSize({ width: 390, height: 844 })
    await capture('phone')
    await page.setViewportSize({ width: 844, height: 390 })
    await capture('landscape')
    await page.setViewportSize({ width: 1280, height: 768 })
    await seek(0)
    await sceneReady(page, 'Gutland')
    assert.equal(await page.locator('#percent').textContent(), '0%')
    await seek(endBus - 2 * hz)
    await press('2')
    await press('Space')
    await advance(18)
    assert.deepEqual(await snapshot(), first)
    await press('8')
    await advance(record.ticks / hz)
    assert.equal(await page.locator('#resultTime').textContent(), time(record.ticks))
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), JSON.stringify(record))
    await click('retry')
    await speedrunReady(page)
    assert.equal(await page.locator('#transport').isVisible(), false)
    await page.keyboard.down('w')
    await advance(1)
    assert.equal(await clock(), time(hz))
    await page.keyboard.up('w')
    await press('Escape')
    await click('home')
    await click('practice')
    await click('nightDemo')
    await sceneReady(page)
    assert.equal(await page.locator('[data-rate="1"]').getAttribute('aria-pressed'), 'true')
    await press('4')
    await advance(1)
    assert.equal(await clock(), time(4 * hz))
    await seek(night.ticks)
    assert.equal(await page.locator('#resultTime').textContent(), time(night.ticks))
    console.log('Replay controls, seeking, handovers, saved time and retry passed')
  },
  async (page) => {
    await page.addInitScript(
      ({ key, record }) => {
        if (location.protocol === 'http:') localStorage.setItem(key, JSON.stringify(record))
      },
      {
        key,
        record,
      },
    )
    await page.setViewportSize({ width: 1280, height: 768 })
  },
  true,
  process.argv.includes('--webgl2') ? 'webgl2' : 'webgpu',
)
