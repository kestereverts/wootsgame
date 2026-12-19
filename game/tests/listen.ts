import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

function header(frames: number) {
  const size = frames * 4
  const wav = Buffer.alloc(44)
  wav.write('RIFF')
  wav.writeUInt32LE(36 + size, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(2, 22)
  wav.writeUInt32LE(48000, 24)
  wav.writeUInt32LE(192000, 28)
  wav.writeUInt16LE(4, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(size, 40)
  return wav
}

const bundle = await Bun.build({ entrypoints: ['tests/render-audio.ts'], target: 'browser', format: 'iife' })
const entry = bundle.outputs[0]
if (!entry || !bundle.success) throw new Error(bundle.logs.join('\n'))
const captures = process.env.CAPTURES
const music = !process.env.DRY
const seconds = Number(process.env.SECONDS ?? (captures ? 0 : 18))
const cab = !!process.env.CAB
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.route('https://audio.test/**', (route) => {
    const file = new URL(route.request().url()).pathname.slice(1).replace(/^audio\//, '')
    if (!file) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    if (!/^[\w-]+\.(?:mp3|flac)$/.test(file)) return route.abort()
    return route.fulfill({ path: join('public/audio', file) })
  })
  await page.goto('https://audio.test/')
  await page.addScriptTag({ content: await entry.text() })
  const trials =
    process.argv[2] === 'overtake' ? (['stereo', 'hrtf'] as const) : (['field', 'city', 'bangkok'] as const)
  for (const trial of trials) {
    const options =
      trial === 'stereo' || trial === 'hrtf'
        ? { place: 'bangkok' as const, music, seconds, cab, overtake: trial }
        : { place: trial, music, seconds, cab }
    if (!('overtake' in options) && process.argv[2] && process.argv[2] !== trial) continue
    const result = await page.evaluate((params) => window.renderAudio(params), options)
    console.log(trial, result)
    assert.ok(result.peak < 1 && result.rms > 0.008 && result.width > 0.01)
    if (!captures) continue
    mkdirSync(captures, { recursive: true })
    const parts = [header(result.samples)]
    for (let i = 0; i < result.samples; i += 48000 * 4) {
      parts.push(Buffer.from(await page.evaluate((start) => window.pcm(start), i), 'base64'))
    }
    writeFileSync(join(captures, `${trial}.wav`), Buffer.concat(parts))
  }
} finally {
  await browser.close()
}
