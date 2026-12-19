import type { BusCamera } from '../city/cameras.ts'
import { mixLevels, type Settings } from '../records.ts'
import type { RideView } from '../simulation/bangkok.ts'
import type { BusView } from '../simulation/bus.ts'
import { hz, type View } from '../simulation/harvest.ts'
import { elevation } from '../simulation/streets.ts'
import { shelter } from '../simulation/water.ts'
import { ride } from './bangkok.ts'
import { service } from './city.ts'
import { type Listener, unit } from './drive.ts'
import { harvest } from './field.ts'
import type { Rendering } from './spatial.ts'
import { streetSound } from './streets.ts'
import { cues, filter, gain, inside, output, type Place, type Sounds, smooth, stage } from './voices.ts'

export type PlaybackState = 'menu' | 'playing' | 'paused' | 'results'
export type Library = Record<Place, Sounds>

function scene(
  output: AudioNode,
  sounds: Library,
  place: Place,
  seed: string,
  listener: Listener | undefined,
  rendering: Rendering,
  seek: boolean,
) {
  const room = stage(output, sounds[place], place, seed, listener, rendering)
  const street = place === 'city' ? streetSound(room.ear) : null
  const farm = place === 'field' ? harvest(room) : null
  const city = street ? service(room, street) : null
  const avenue = place === 'bangkok' ? ride(room) : null
  let first = true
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
    const playing = state === 'playing'
    const cab = inside(camera)
    const ticks = bike?.ticks ?? bus?.ticks ?? run.ticks
    const prime = playing && first && (seek || ticks > 0.2 * hz)
    const ear = room.ear
    if (bike) {
      ear.track(listener, camera, ticks, bike.x, 1.53, -bike.s - 0.76, bike.bike.heading)
    } else if (bus && street) {
      const h = camera === 'saloon' ? bus.body.tail : bus.body.h
      const ahead = camera === 'saloon' ? -4 : 9
      ear.track(
        listener,
        camera,
        ticks,
        bus.x + ahead * Math.sin(h),
        elevation(bus.x, bus.z) + 1.9,
        bus.z - ahead * Math.cos(h),
        h,
      )
      street.update(bus, cab)
    } else ear.track(listener, camera, ticks, run.x, 3.28 + run.suspension.lift, run.z, run.heading)
    const roof = bike ? shelter(bike.s) : 0
    room.perspective(t, camera, playing, state === 'menu', roof, street?.opening ?? 0, settings, prime)
    if (!playing) return 0
    first = false
    if (bike && avenue) return avenue(t, bike, input, cab, roof)
    if (bus && city) city(t, bus, input, cab)
    else farm?.(t, run, input, cab)
    return 0
  }
  return { place, update, stop: room.stop }
}

export function mixer(
  context: BaseAudioContext,
  sounds: Library,
  listener?: Listener,
  rendering: Rendering = 'stereo',
) {
  const { master, bus } = output(context)
  const score = gain(bus)
  const music = filter(score, 'lowpass', 17000)
  let current: ReturnType<typeof scene> | undefined
  let place: Place = 'field'
  let last = -Infinity
  const ui = gain(bus)
  const demo = gain(bus)
  let sample: AudioBufferSourceNode | undefined
  let previewEnd = -Infinity
  function preview() {
    const t = context.currentTime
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
  let seeking = false
  function reset(seek = false) {
    if (seek && seeking) return
    seeking = seek
    if (sample && context.currentTime < previewEnd) sample.stop(context.currentTime + 0.052)
    sample = undefined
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
    place = bike ? 'bangkok' : city ? 'city' : 'field'
    const pause = state === 'paused'
    if (current && current.place !== place) {
      current.stop(t)
      current = undefined
    }
    // A seek can spend many frames behind a loading screen, sometimes in an intermediate job.
    if (!current && !pause) {
      current = scene(bus, sounds, place, run.seed, listener, rendering, seeking)
      seeking = false
    }
    const warning = current?.update(t, run, city, bike, state, camera, input, settings) ?? 0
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
    const volume = settings.music ? settings.musicLevel / mixLevels.musicLevel : 0
    smooth(score.gain, volume * level * (1 - 0.45 * warning), t, volume ? 0.15 : 0.031)
    smooth(ui.gain, settings.vehicles ? settings.vehiclesLevel / mixLevels.vehiclesLevel : 0, t, 0.03)
    const audition = t < previewEnd && settings.vehicles && (pause || state === 'menu')
    smooth(demo.gain, audition ? (0.32 * settings.vehiclesLevel) / mixLevels.vehiclesLevel : 0, t, 0.041)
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
