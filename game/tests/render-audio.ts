import { mixer } from '../src/audio/mix.ts'
import type { Rendering } from '../src/audio/spatial.ts'
import type { Place } from '../src/audio/voices.ts'
import night from '../src/bangkok/night-v5.json'
import service from '../src/city/line-10-v2.json'
import { defaultLevels, type Settings } from '../src/records.ts'
import { Brake } from '../src/simulation/commands.ts'
import { hz } from '../src/simulation/harvest.ts'
import { Journey, Playback, readReplay } from '../src/simulation/replay.ts'
import harvest from './fixtures/harvest-v1.json'

type Options = { place: Place; seconds: number; music: boolean; cab: boolean; overtake?: Rendering }
declare global {
  interface Window {
    renderAudio: (options: Options) => Promise<{ peak: number; rms: number; width: number; samples: number }>
    pcm: (start: number) => string
  }
}

window.renderAudio = async ({ place, seconds, music, cab, overtake }) => {
  const trace = readReplay(place === 'field' ? harvest : place === 'city' ? service : night)
  const playback = new Playback(trace)
  const run = new Journey()
  if (overtake) run.reset('bangkok', trace.seed)
  else run.reset(trace.mode, trace.seed, trace.rules)
  const settings: Settings = {
    sound: true,
    vehicles: true,
    ambience: true,
    ...defaultLevels,
    music,
    language: 'en',
    quality: 'high',
  }
  const rate = 48000
  const duration = overtake ? 5.6 : Math.min(seconds || Infinity, trace.ticks / hz)
  const context = new OfflineAudioContext(2, Math.ceil(duration * rate), rate)
  async function decode(file: string) {
    const response = await fetch(`./audio/${file}`)
    if (!response.ok) throw new Error(file)
    return { buffer: await context.decodeAudioData(await response.arrayBuffer()) }
  }
  const [start, shared, local, air] = await Promise.all([
    decode('start.flac'),
    decode('shared.flac'),
    decode(`${place}.flac`),
    decode(`${place}-air.mp3`),
  ])
  const samples = { start, shared, local, air }
  const mix = mixer(context, { field: samples, city: samples, bangkok: samples }, undefined, overtake)
  if (overtake) {
    const create = context.createConvolver.bind(context)
    let impulses = 0
    context.createConvolver = () => {
      impulses++
      return create()
    }
    for (let i = 0; i < 3; i++) {
      mix.reset(true)
      mix.update(0, run.field, settings, 'paused', run.bus, 'chase', null, 0)
    }
    if (impulses) throw new Error('Pending seek rebuilt the intermediate bus soundscape')
    mix.reset()
    context.createConvolver = create
  }
  if (music) {
    const score = context.createBufferSource()
    score.buffer = (await decode(`${place}.mp3`)).buffer
    score.loop = true
    score.connect(mix.music)
    score.start()
  }
  let command = 0
  for (let frame = 0; frame < duration * 60; frame++) {
    for (let i = 0; i < 2 && !run.finished; i++) {
      command = overtake ? Brake : playback.input(run.ticks)
      run.step(command)
    }
    mix.update(
      frame / 60,
      run.field,
      settings,
      'playing',
      run.inCity ? run.bus : null,
      cab || overtake ? 'cab' : 'chase',
      run.leg === 'bangkok' ? run.ride : null,
      command,
    )
  }
  const result = await context.startRendering()
  const left = result.getChannelData(0),
    right = result.getChannelData(1)
  if (overtake) {
    function balance(time: number) {
      const centre = Math.round(time * rate)
      const radius = Math.round(0.045 * rate)
      let difference = 0
      for (let i = centre - radius; i < centre + radius; i++)
        difference += (left[i] ?? 0) ** 2 - (right[i] ?? 0) ** 2
      return difference
    }
    if (!(balance(3.74) > 0 && balance(4.3) < 0))
      throw new Error(`Expected left then right scooter passes in ${overtake}`)
  }
  let peak = 0,
    power = 0,
    difference = 0
  for (let i = 0; i < result.length; i++) {
    const l = left[i] ?? 0,
      r = right[i] ?? 0
    peak = Math.max(peak, Math.abs(l), Math.abs(r))
    power += l * l + r * r
    difference += (l - r) ** 2
  }
  window.pcm = (start) => {
    const count = Math.min(result.length - start, rate * 4)
    const data = new Int16Array(count * 2)
    for (let i = 0; i < count; i++) {
      data[2 * i] = Math.round(32767 * (left[start + i] ?? 0))
      data[2 * i + 1] = Math.round(32767 * (right[start + i] ?? 0))
    }
    const bytes = new Uint8Array(data.buffer)
    let binary = ''
    for (let i = 0; i < bytes.length; i += 16384)
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384))
    return btoa(binary)
  }
  return {
    peak,
    rms: Math.sqrt(power / (2 * result.length)),
    width: Math.sqrt(difference / power),
    samples: result.length,
  }
}
