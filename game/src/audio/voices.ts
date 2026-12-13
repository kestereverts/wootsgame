import cues from '../../assets/audio/cues.json'
import type { BusCamera } from '../city/cameras.ts'
import { mixLevels, type Settings } from '../records.ts'
import { hz } from '../simulation/harvest.ts'
import { stream } from '../simulation/random.ts'
import { bearing, contact, type Listener, mix, unit } from './drive.ts'

export { cues }
export type Place = 'field' | 'city' | 'bangkok'
export type Clip = Readonly<{ start: number; length: number }>
export type Bank = { buffer: AudioBuffer | null }
export type Sounds = { start: Bank; shared: Bank; local: Bank; air: Bank }
const first = new Set<Clip>(Object.values(cues.start))
const shared = new Set<Clip>(Object.values(cues.shared))

export const inside = (camera: BusCamera) => camera === 'cab' || camera === 'kerb' || camera === 'saloon'

export function gain(out: AudioNode, value = 0) {
  const node = out.context.createGain()
  node.gain.value = value
  node.connect(out)
  return node
}

export function filter(out: AudioNode, type: BiquadFilterType, cutoff: number) {
  const node = out.context.createBiquadFilter()
  node.type = type
  node.Q.value = -1
  node.frequency.value = cutoff
  node.connect(out)
  return node
}

function pan(out: AudioNode, value: number) {
  const node = out.context.createStereoPanner()
  node.pan.value = value
  node.connect(out)
  return node
}

export function smooth(param: AudioParam, value: number, t: number, response = 0.05) {
  param.setTargetAtTime(value, t, response)
}

export function output(context: BaseAudioContext) {
  const master = gain(context.destination)
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -7
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.002
  limiter.release.value = 0.18
  limiter.connect(master)
  const bus = filter(limiter, 'highpass', 28)
  return { master, bus }
}

function layer(out: AudioNode, bank: Bank, clip?: Clip, position = 0) {
  const context = out.context
  const panner = pan(out, position)
  const level = gain(panner)
  let source: AudioBufferSourceNode | undefined
  let lastLevel = 0,
    lastRate = 1,
    lastPan = position
  function move(t: number, volume: number, rate = 1, response = 0.06, x = position) {
    if (!source) {
      if (!bank.buffer || volume <= 0) return
      source = context.createBufferSource()
      source.buffer = bank.buffer
      source.loop = true
      source.loopStart = clip?.start ?? 0
      source.loopEnd = source.loopStart + (clip?.length ?? bank.buffer.duration)
      source.connect(level)
      source.playbackRate.value = lastRate = rate
      source.start(t, source.loopStart)
    }
    if (volume !== lastLevel) {
      lastLevel = volume
      smooth(level.gain, volume, t, response)
    }
    if (Math.abs(rate - lastRate) > 0.0001) {
      lastRate = rate
      smooth(source.playbackRate, rate, t, Math.min(0.018, response))
    }
    if (Math.abs(x - lastPan) > 0.001) {
      lastPan = x
      smooth(panner.pan, x, t, 0.032)
    }
  }
  function stop(t: number) {
    source?.stop(t)
  }
  return { move, stop }
}

function play(out: AudioNode, bank: Bank, clip: Clip, t: number, volume: number, rate = 1, x = 0) {
  if (!bank.buffer || volume <= 0) return
  const context = out.context
  const source = context.createBufferSource()
  source.buffer = bank.buffer
  source.playbackRate.value = rate
  source.connect(gain(x ? pan(out, x) : out, volume))
  source.start(t, clip.start, clip.length)
}

function reflection(out: AudioNode, seconds: number, side: number) {
  const node = out.context.createDelay(0.2)
  node.delayTime.value = seconds
  node.connect(pan(out, side))
  return node
}

export function stage(out: AudioNode, buffers: Sounds, place: Place, seed: string, listener?: Listener) {
  const master = gain(out, 1)
  const action = gain(master)
  const outside = filter(action, 'lowpass', 16000)
  const motor = filter(outside, 'lowpass', 13800)
  const ambienceBus = gain(master)
  const air = filter(ambienceBus, 'lowpass', 13800)
  const street = gain(air)
  const reflections = gain(filter(action, 'lowpass', 3100))
  motor.connect(reflection(reflections, 0.057, -0.78))
  motor.connect(reflection(reflections, 0.089, 0.75))
  const loops: ReturnType<typeof layer>[] = []
  function source(clip: Clip) {
    return first.has(clip) ? buffers.start : shared.has(clip) ? buffers.shared : buffers.local
  }
  function loop(out: AudioNode, clip?: Clip, position = 0) {
    const voice = layer(out, clip ? source(clip) : buffers.air, clip, position)
    loops.push(voice)
    return voice.move
  }
  const atmosphere = loop(air)
  const birds = [cues.field.lark, cues.field.wren, cues.field.call]
  const random = stream(seed, 'dawn chorus')
  let call = 0,
    nextBird = 0
  function birdsong(t: number, menu: boolean) {
    if (t < nextBird || !buffers.local.buffer) return
    const clip = birds[call]
    if (clip)
      play(
        air,
        buffers.local,
        clip,
        t,
        (menu ? 0.029 : 0.02) * (0.76 + 0.45 * random()),
        0.9 + 0.19 * random(),
        1.66 * random() - 0.83,
      )
    call = (call + 1 + Math.floor(2 * random())) % birds.length
    nextBird = t + 6.8 + random() * 8.3
  }
  const roll = loop(outside, cues.shared.tyre)
  const slip = loop(outside, cues.shared.skid)
  const turbo = loop(motor, cues.shared.turbo, -0.23)
  const left = traffic(-1),
    right = traffic(1)
  const strike = contact()
  const rubbing = loop(outside, cues.shared.scrape)
  let nextReverse = 0,
    lastRecovery = 0

  function direction(heading: number, x: number, z: number, radius: number) {
    return bearing(listener, heading, x, z, radius)
  }
  function traffic(side: number) {
    const wash = loop(outside, cues.shared.pass, side)
    const power = loop(outside, cues.shared.passing, side)
    let weight = 0,
      movement = 0,
      rate = 1,
      tone = 1,
      position = side
    function add(across: number, ahead: number, closing: number, pitch: number, heading: number) {
      const distance = Math.sqrt(2.5 + across * across + ahead * ahead)
      const scale = (0.24 + unit(Math.abs(closing) / 39)) / (1 + distance * distance * 0.065)
      if (scale <= weight) return
      weight = scale
      movement = unit(Math.abs(closing) / 8)
      rate = 343 / (343 - (closing * ahead) / distance)
      tone = pitch
      const s = Math.sin(heading),
        c = Math.cos(heading)
      position = 0.94 * direction(heading, across * c + ahead * s, across * s - ahead * c, 1.16)
    }
    function update(t: number) {
      wash(t, 0.276 * weight * movement, rate, 0.035, position)
      power(t, 0.158 * weight, rate * tone, 0.041, position)
      weight = 0
    }
    return { add, update }
  }
  function pass(across: number, ahead: number, closing: number, pitch: number, heading = 0) {
    if (Math.abs(ahead) < 27 && Math.abs(across) < 15)
      (across < 0 ? left : right).add(across, ahead, closing, pitch, heading)
  }
  function local(clip: Clip, position = 0, out: AudioNode = outside) {
    return loop(out, clip, position)
  }
  function nearby(clip: Clip, position = 0) {
    return loop(street, clip, position)
  }
  function engine(clip: Clip, position = 0) {
    return loop(motor, clip, position)
  }
  function shot(t: number, clip: Clip, volume: number, rate = 1, x = 0) {
    play(action, source(clip), clip, t, volume, rate, x)
  }
  function motion(
    t: number,
    ticks: number,
    speed: number,
    impact: number,
    recoveries: number,
    scrub: number,
    rail = 0,
  ) {
    const velocity = Math.abs(speed)
    const rolling = unit(velocity / (place === 'field' ? 5 : 17))
    roll(t, (place === 'bangkok' ? 0.044 : 0.119) * rolling, 0.49 + 0.58 * rolling)
    slip(t, 0.157 * scrub, 0.68 + 0.28 * rolling, 0.046)
    const strength = strike(ticks, impact, velocity)
    if (strength) {
      shot(t, cues.shared.bump, 0.54 * Math.sqrt(strength), 1.16 - 0.38 * strength, rail * 0.37)
      shot(
        t + 0.018,
        cues.shared.impact,
        (place === 'bangkok' ? 0.37 : 0.26) * strength,
        0.81 + 0.37 * (1 - strength),
      )
    }
    const slide = rail && impact && ticks - impact < 0.54 * hz
    rubbing(t, slide ? 0.132 * unit(velocity / 9) : 0, 0.82 + 0.56 * rolling, 0.053, rail * 0.69)
    if (recoveries !== lastRecovery) {
      lastRecovery = recoveries
      if (recoveries && ticks - impact > 0.3 * hz) shot(t, cues.start.clunk, 0.24, 0.7)
    }
    if (place !== 'bangkok' && speed < -0.12) {
      if (ticks >= nextReverse) {
        nextReverse = ticks + hz * 0.95
        shot(t, cues.shared.beep, 0.13, place === 'city' ? 0.92 : 1.06, -0.22)
      }
    } else nextReverse = 0
    left.update(t)
    right.update(t)
  }

  function perspective(
    t: number,
    camera: BusCamera,
    playing: boolean,
    menu: boolean,
    roof: number,
    door: number,
    settings: Settings,
  ) {
    const cab = inside(camera)
    const high = camera === 'high'
    const bike = place === 'bangkok'
    const glass = cab ? 1 - door * 0.81 : 0
    const ambienceLevel = settings.ambience ? settings.ambienceLevel / mixLevels.ambienceLevel : 0
    const actionLevel = settings.vehicles ? settings.vehiclesLevel / mixLevels.vehiclesLevel : 0
    if (place === 'field' && ambienceLevel > 0) birdsong(t, menu)
    const ambience = menu ? 0.091 : bike ? 0.109 : 0.049
    smooth(ambienceBus.gain, ambienceLevel, t, 0.035)
    atmosphere(t, ambience * (1 - 0.59 * glass) * (1 - roof * 0.77) * (high ? 1.5 : 1), 1, 0.21)
    smooth(street.gain, playing ? 1 : 0, t, 0.09)
    smooth(action.gain, playing ? (high ? 0.62 : 1) * actionLevel : 0, t, 0.045)
    smooth(air.frequency, mix(14500, 1850, glass), t, 0.12)
    smooth(outside.frequency, mix(high ? 5100 : 15500, bike ? 4550 : 1730, glass), t, 0.085)
    smooth(motor.frequency, cab ? (bike ? 3750 : 1180) : 13700, t, 0.085)
    smooth(reflections.gain, (place === 'field' ? 0.023 : 0.103) + roof * 0.27, t, 0.088)
  }
  function stop(t: number) {
    smooth(master.gain, 0, t, 0.05)
    for (const voice of loops) voice.stop(t + 0.37)
  }
  return { engine, local, nearby, shot, motion, pass, direction, perspective, stop, turbo, action }
}

export type Stage = ReturnType<typeof stage>
