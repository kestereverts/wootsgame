import assert from 'node:assert/strict'
import { hz } from '../src/simulation/harvest.ts'
import { night } from './bangkok-route.ts'
import { inspect } from './preview.ts'

declare global {
  interface Window {
    audioOutput?: AudioContext
    sampleMix: () => {
      peak: number
      state: AudioContextState
      voices: number
      media: string[]
      active: string[]
      decoded: number
      time: number
    }
  }
}

await inspect(
  async (page) => {
    const click = (key: string) => page.locator(`[data-do="${key}"]:visible`).click({ timeout: 5000 })
    const read = () => page.evaluate(() => window.sampleMix())
    const playing = (song: string) =>
      page.waitForFunction(
        (name) => {
          const { peak, active } = window.sampleMix()
          return active.length === 1 && active[0] === name && peak > 0.001
        },
        song,
        { timeout: 10000 },
      )
    const silent = () => page.waitForFunction(() => window.sampleMix().peak < 0.0001)
    const requests: string[] = []
    await page.route('**/audio/field.flac', (route) => {
      requests.push('field')
      if (requests.length === 1) return route.fulfill({ contentType: 'audio/flac', body: 'incomplete bank' })
      return route.continue()
    })
    const prepared = await page.evaluateHandle(() => window.audioOutput)
    assert.equal(await prepared.evaluate((context) => context?.state), 'suspended')
    assert.equal(await page.evaluate(() => typeof window.sampleMix), 'undefined')
    await click('settings')
    assert.ok(await prepared.evaluate((context) => context === window.audioOutput))
    await prepared.dispose()
    assert.equal(await page.locator('#musicLevel').inputValue(), '50')
    assert.equal(await page.locator('#music').textContent(), '50%')
    await playing('title')
    await page.waitForFunction(() => window.sampleMix().decoded >= 4)
    assert.equal(requests.length, 2)
    await click('vehicles')
    await click('ambience')
    await page.waitForTimeout(360)
    assert.ok((await read()).peak > 0.001)
    console.log('Score only', await read())
    await click('music')
    await silent()
    await page.waitForFunction(() => !window.sampleMix().active.length)
    await click('ambience')
    await page.waitForFunction(() => window.sampleMix().peak > 0.001)
    await click('ambience')
    await silent()
    await click('vehicles')
    await page.locator('#vehiclesLevel').focus()
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.locator('#vehiclesLevel').inputValue(), '75')
    await page.waitForFunction(() => window.sampleMix().peak > 0.003)
    await silent()
    await click('music')
    await click('ambience')
    await page.locator('#musicLevel').focus()
    await page.evaluate(() => {
      let bits = 0
      const pad = {
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, i) => ({
          get pressed() {
            return !!(bits & (1 << i))
          },
          value: 0,
        })),
      }
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
      window.landscape.fire('update', 0)
      bits = 1 << 14
      window.landscape.fire('update', 0)
      bits = 0
    })
    assert.equal(await page.locator('#music').textContent(), '45%')
    await page.keyboard.press('Home')
    assert.equal(await page.locator('#music').textContent(), '0%')
    await page.keyboard.press('End')
    await page.reload()
    await click('settings')
    assert.equal(await page.locator('#vehiclesLevel').inputValue(), '75')
    assert.equal(await page.locator('#musicLevel').inputValue(), '100')
    await click('back')
    await click('practice')
    await click('harvest')
    await playing('field')
    await page.keyboard.down('w')
    await page.keyboard.press('e')
    await page.waitForTimeout(1200)
    await page.keyboard.up('w')
    console.log('Cutting', await read())
    const at = (await read()).time
    await page.keyboard.press('m')
    await silent()
    await page.waitForFunction(() => window.sampleMix().active.length === 0)
    await page.keyboard.press('m')
    await playing('field')
    assert.ok((await read()).time >= at)
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await page.waitForFunction(() => window.sampleMix().state === 'suspended')
    await click('resume')
    await playing('field')
    await page.keyboard.press('Escape')
    await click('home')
    await playing('title')
    await click('practice')
    await click('ride')
    await playing('city')
    await page.waitForFunction(() => window.sampleMix().decoded >= 6)
    await page.keyboard.press('f')
    console.log('Line 10', await read())
    await page.keyboard.press('Escape')
    await click('home')
    await click('practice')
    await click('nightDemo')
    await playing('bangkok')
    await page.waitForFunction(() => window.sampleMix().decoded >= 8)
    const before = await read()
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Escape')
      await click('restart')
    }
    await page.waitForTimeout(1400)
    const after = await read()
    assert.equal(after.decoded, before.decoded)
    assert.ok(after.voices < 34, JSON.stringify(after))
    assert.deepEqual(after.active, ['bangkok'])
    console.log('After six restarts', after)
    await page.evaluate((duration) => window.landscape.fire('update', duration), night.ticks / hz)
    await page.locator('#results').waitFor()
    await playing('finish')
    await page.evaluate(() => window.landscape.destroy())
    await page.waitForFunction(() => window.sampleMix().state === 'closed')
    assert.deepEqual((await read()).media, [])
    await page.evaluate(() => localStorage.setItem('woot.settings.1', JSON.stringify({ sound: false })))
    await page.reload()
    await page.locator('#home').waitFor()
    await click('practice')
    assert.equal(await page.evaluate(() => window.audioOutput?.state), undefined)
    await page.keyboard.press('m')
    await playing('title')
    await page.evaluate(() => window.landscape.destroy())
    await page.waitForFunction(() => window.audioOutput?.state === 'closed')
  },
  async (page) => {
    await page.addInitScript(() => {
      window.AudioContext = class extends AudioContext {
        constructor(options?: AudioContextOptions) {
          super(options)
          window.audioOutput = this
        }
      }
      const create = AudioContext.prototype.createGain
      AudioContext.prototype.createGain = function () {
        const node = create.call(this)
        AudioContext.prototype.createGain = create
        const analyser = this.createAnalyser()
        node.connect(analyser)
        const pcm = new Float32Array(analyser.fftSize)
        const players: HTMLMediaElement[] = []
        let voices = 0,
          decoded = 0
        const media = this.createMediaElementSource.bind(this)
        this.createMediaElementSource = (element) => {
          players.push(element)
          return media(element)
        }
        const source = this.createBufferSource.bind(this)
        this.createBufferSource = () => {
          const buffer = source()
          voices++
          buffer.addEventListener('ended', () => voices--, { once: true })
          return buffer
        }
        const decode = this.decodeAudioData.bind(this)
        this.decodeAudioData = async (bytes) => {
          const buffer = await decode(bytes)
          decoded++
          return buffer
        }
        const name = (m: HTMLMediaElement) => m.src.split('/').pop()?.split('.')[0] ?? ''
        window.sampleMix = () => {
          analyser.getFloatTimeDomainData(pcm)
          let peak = 0
          for (const v of pcm) peak = Math.max(peak, Math.abs(v))
          return {
            peak,
            state: this.state,
            voices,
            decoded,
            time: Math.max(...players.map((m) => m.currentTime)),
            media: players.filter((m) => m.hasAttribute('src')).map(name),
            active: players.filter((m) => !m.paused && m.currentTime > 0.15).map(name),
          }
        }
        return node
      }
    })
  },
)
