import type { BusCamera } from '../city/cameras.ts'
import { defaultLevels, type Settings } from '../records.ts'
import type { RideView } from '../simulation/bangkok.ts'
import type { BusView } from '../simulation/bus.ts'
import type { View } from '../simulation/harvest.ts'
import { shelter } from '../simulation/water.ts'
import { ride } from './bangkok.ts'
import { service } from './city.ts'
import { type Listener, unit } from './drive.ts'
import { harvest } from './field.ts'
import { cues, filter, gain, inside, output, type Place, type Sounds, smooth, stage } from './voices.ts'

export type PlaybackState = 'menu' | 'playing' | 'paused' | 'results'
export type Library = Record<Place, Sounds>

function scene(bus: AudioNode, sounds: Library, place: Place, seed: string, listener?: Listener) {
  const room = stage(bus, sounds[place], place, seed, listener)
  const farm = place === 'field' ? harvest(room) : null
  const city = place === 'city' ? service(room) : null
  const avenue = place === 'bangkok' ? ride(room) : null
  function update(
    t: number,
    run: View,
    bus: BusView | null,
    bike: RideView | null,
    state: PlaybackState,
    camera: BusCamera,
    input: number,
    settings: Settings,
  ) {
    const roof = bike ? shelter(bike.s) : 0
    const playing = state === 'playing'
    room.perspective(t, camera, playing, state === 'menu', roof, bus?.door ?? 0, settings)
    if (!playing) return 0
    const cab = inside(camera)
    if (bike && avenue) return avenue(t, bike, input, cab, roof)
    if (bus && city) city(t, bus, input, cab)
    else farm?.(t, run, input, cab)
    return 0
  }
  return { place, update, stop: room.stop }
}

export function mixer(context: BaseAudioContext, sounds: Library, listener?: Listener) {
  const { master, bus } = output(context)
  const score = gain(bus)
  const music = filter(score, 'lowpass', 17000)
  let current: ReturnType<typeof scene> | undefined
  let last = -Infinity
  const ui = gain(bus)
  const demo = gain(bus)
  let sample: AudioBufferSourceNode | undefined
  let previewEnd = -Infinity
  function preview() {
    const t = context.currentTime
    const place = current?.place ?? 'field'
    const buffer = sounds[place].start.buffer
    if (!buffer) return
    if (t >= previewEnd) {
      const idle = cues.start[place]
      sample = context.createBufferSource()
      sample.buffer = buffer
      sample.loop = true
      sample.loopStart = idle.start
      sample.loopEnd = idle.start + idle.length
      sample.connect(demo)
      sample.start(t, idle.start)
    }
    previewEnd = t + 0.66
    sample?.stop(previewEnd + 0.26)
  }
  function reset() {
    previewEnd = -Infinity
    current?.stop(context.currentTime)
    current = undefined
    last = -Infinity
  }

  function update(
    t: number,
    run: View,
    settings: Settings,
    state: PlaybackState,
    city: BusView | null,
    camera: BusCamera,
    bike: RideView | null,
    input: number,
  ) {
    const place = bike ? 'bangkok' : city ? 'city' : 'field'
    if (current?.place !== place) {
      current?.stop(t)
      current = scene(bus, sounds, place, run.seed, listener)
    }
    const warning = current.update(t, run, city, bike, state, camera, input, settings)
    const pause = state === 'paused'
    const foreground = state === 'menu' || state === 'results'
    const pace = bike ? unit(bike.bike.speed / 34) : city ? unit(Math.abs(city.body.speed) / 10) : 1
    const level = foreground
      ? 0.49
      : pause
        ? 0.135
        : bike
          ? 0.289 + 0.165 * pace
          : city
            ? 0.275 + 0.119 * pace
            : run.phase === 'unloading'
              ? 0.306
              : 0.372
    const cutoff = pause ? 1450 : foreground ? 17000 : bike ? 4900 + pace * 11500 : 13000
    smooth(music.frequency, cutoff, t, 0.26)
    const volume = settings.music ? settings.musicLevel / defaultLevels.musicLevel : 0
    smooth(score.gain, volume * level * (1 - 0.45 * warning), t, volume ? 0.15 : 0.031)
    smooth(ui.gain, settings.vehicles ? settings.vehiclesLevel / defaultLevels.vehiclesLevel : 0, t, 0.03)
    const audition = t < previewEnd && settings.vehicles && (pause || state === 'menu')
    smooth(demo.gain, audition ? (0.32 * settings.vehiclesLevel) / defaultLevels.vehiclesLevel : 0, t, 0.041)
    smooth(master.gain, settings.sound ? 0.8 : 0, t, 0.027)
    last = t
  }

  function press(back: boolean) {
    const t = context.currentTime
    const node = context.createOscillator()
    const envelope = gain(ui)
    node.frequency.setValueAtTime(back ? 570 : 780, t)
    node.frequency.exponentialRampToValueAtTime(back ? 155 : 260, t + 0.029)
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(0.047, t + 0.002)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.079)
    node.connect(envelope)
    node.start(t)
    node.stop(t + 0.08)
  }
  return { music, update, press, preview, reset, due: (t: number) => t - last >= 0.009 }
}
