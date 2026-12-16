import { createWriteStream } from 'node:fs'
import { resolve } from 'node:path'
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
const fps = 30
let recordedMs = 0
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
      const report = await page.evaluate(
        async ({ seconds, fps }) => {
          const canvas = document.querySelector('#game')
          if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Game surface unavailable')
          const audio = window.soundtrack
          const capture = canvas.captureStream(0)
          const video = capture.getVideoTracks()[0]
          if (!(video instanceof CanvasCaptureMediaStreamTrack)) throw new Error('Missing canvas video track')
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
          // Drawing extra WebGPU frames can starve Chrome's encoder. Keep the
          // replay and audio live, drawing only the frames requested for export.
          const period = 1000 / fps
          let next = start
          let requested = 0
          const pace = app.on('framerender', () => {
            const now = performance.now()
            app.autoRender = now + Math.min(period, app.stats.frameTime) / 2 >= next
            if (app.autoRender) next = Math.max(next + period, now + period / 2)
          })
          const submit = app.on('frameend', () => {
            if (app.autoRender) {
              video.requestFrame()
              requested++
            }
          })
          try {
            while (results.hidden) {
              await frame()
              const elapsed = (performance.now() - start) / 1000
              if (seconds && elapsed >= seconds) break
              if (elapsed > 265) throw new Error('Replay timed out')
            }
            if (!results.hidden) for (let i = 0; i < 111; i++) await frame()
          } finally {
            pace.off()
            submit.off()
            app.autoRender = true
            recorder.stop()
          }
          const ms = performance.now() - start
          await done
          await pipeline
          for (const track of capture.getTracks()) track.stop()
          return {
            requested,
            end: document.getElementById('clock')?.textContent,
            ms,
          }
        },
        { seconds: length, fps },
      )
      recordedMs = report.ms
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
const probe = Bun.which('ffprobe')
if (probe) {
  const result = Bun.spawnSync([
    probe,
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'packet=pts_time',
    '-of',
    'csv=p=0',
    resolve(dest),
  ])
  if (!result.success) throw new Error(result.stderr.toString())
  const times = result.stdout.toString().trim().split('\n').filter(Boolean).map(Number)
  if (!times.length || !times.every(Number.isFinite)) throw new Error('No video timestamps')
  let last = 0,
    gap = 0
  for (const seconds of times) {
    gap = Math.max(gap, seconds * 1000 - last)
    last = seconds * 1000
  }
  const longestGapMs = Math.round(Math.max(gap, recordedMs - last))
  console.log('Encoded video', {
    frames: times.length,
    fps: ((times.length * 1000) / recordedMs).toFixed(2),
    longestGapMs,
  })
  if (longestGapMs > 3000 / fps) console.warn('Check the recording for dropped frames.')
}
