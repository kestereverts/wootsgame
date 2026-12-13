import { createWriteStream } from 'node:fs'
import { finished } from 'node:stream/promises'
import { inspect } from './preview.ts'

declare global {
  interface Window {
    soundtrack: MediaStream
    appendFrame: (chunk: string) => Promise<void>
  }
}

const bangkok = process.argv.includes('bangkok')
const dest = process.env.MOVIE
if (!dest) throw new Error('Provide MOVIE for the WebM output file')
const stream = createWriteStream(dest, { flags: 'wx' })
const length = Number(process.env.SECONDS_TO_RECORD ?? 0)
try {
  await inspect(
    async (page) => {
      await page.exposeFunction(
        'appendFrame',
        (base64: string) =>
          new Promise<void>((resolve, reject) => {
            stream.write(Buffer.from(base64, 'base64'), (e) => (e ? reject(e) : resolve()))
          }),
      )
      await page.locator('[data-do=practice]').click()
      await page.locator(bangkok ? '[data-do=nightDemo]' : '[data-do=ride]').click()
      await page.waitForFunction(
        (name) => window.landscape.root.findByName(name)?.enabled,
        bangkok ? 'Bangkok' : 'Luxembourg City',
      )
      const report = await page.evaluate(async (seconds) => {
        const canvas = document.querySelector('#game')
        if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Game surface unavailable')
        const audio = window.soundtrack
        const capture = canvas.captureStream(30)
        for (const track of audio.getAudioTracks()) capture.addTrack(track)
        const recorder = new MediaRecorder(capture, {
          mimeType: 'video/webm;codecs=vp8,opus',
          videoBitsPerSecond: 13_000_000,
          audioBitsPerSecond: 160_000,
        })
        let pipeline: Promise<void> = Promise.resolve()
        recorder.ondataavailable = (e) => {
          pipeline = pipeline
            .then(
              () =>
                new Promise<string>((resolve, reject) => {
                  const reader = new FileReader()
                  reader.onload = () => resolve(String(reader.result).split(',').at(-1) ?? '')
                  reader.onerror = () => reject(reader.error)
                  reader.readAsDataURL(e.data)
                }),
            )
            .then(window.appendFrame)
        }
        const app = window.landscape
        const results = document.querySelector('#results')
        if (!(results instanceof HTMLElement)) throw new Error('Missing results')
        const frame = () => new Promise<void>((resolve) => app.once('frameend', () => resolve()))
        for (let i = 0; i < 30; i++) await frame()
        const done = new Promise<void>((resolve, reject) => {
          recorder.onstop = () => resolve()
          recorder.onerror = () => reject(new Error('Failed to record'))
        })
        recorder.start(1000)
        const start = performance.now()
        app.timeScale = 1
        let frames = 0,
          worst = 0
        while (results.hidden) {
          await frame()
          frames++
          worst = Math.max(worst, app.stats.frameTime)
          const elapsed = (performance.now() - start) / 1000
          if (seconds && elapsed >= seconds) break
          if (elapsed > 265) throw new Error('Replay timed out')
        }
        if (!results.hidden) for (let i = 0; i < 111; i++) await frame()
        recorder.stop()
        await done
        await pipeline
        for (const track of capture.getTracks()) track.stop()
        return {
          frames,
          worst,
          end: document.getElementById('clock')?.textContent,
          ms: performance.now() - start,
        }
      }, length)
      console.log(report)
    },
    async (page) => {
      await page.addInitScript(() => {
        const create = AudioContext.prototype.createGain
        AudioContext.prototype.createGain = function () {
          const node = create.call(this)
          const output = this.createMediaStreamDestination()
          node.connect(output)
          window.soundtrack = output.stream
          AudioContext.prototype.createGain = create
          return node
        }
      })
    },
    true,
  )
} finally {
  stream.end()
  await finished(stream)
}
if (stream.bytesWritten < 16384) throw new Error('Empty movie')
