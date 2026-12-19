import cues from '../../assets/audio/cues.json'
import type { BusCamera } from '../city/cameras.ts'
import { mixLevels, type Settings } from '../records.ts'
import { hz } from '../simulation/harvest.ts'
import { stream } from '../simulation/random.ts'
import { acoustics } from './acoustics.ts'
import { bearing, contact, type Listener, mix, unit } from './drive.ts'
import { filter, gain, pan, smooth } from './nodes.ts'
import { Ears, type Rendering, spatialSource } from './spatial.ts'

export { filter, gain, smooth } from './nodes.ts'

export { cues }
export type Place = 'field' | 'city' | 'bangkok'
export type Clip = Readonly<{ start: number; length: number }>
export type Bank = { buffer: AudioBuffer | null }
export type Sounds = { start: Bank; shared: Bank; local: Bank; air: Bank }
const first = new Set<Clip>(Object.values(cues.start))
const shared = new Set<Clip>(Object.values(cues.shared))

export const inside = (camera: BusCamera) => camera === 'cab' || camera === 'kerb' || camera === 'saloon'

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

function layer(out: AudioNode, bank: Bank, clip?: Clip, position?: number, phase = 0) {
  const context = out.context
  const panner = position === undefined ? null : pan(out, position)
  const level = gain(panner ?? out)
  let source: AudioBufferSourceNode | undefined
  let releaseAt = Infinity
  let lastLevel = 0,
    lastRate = 1,
    lastPan = position ?? 0
  function move(t: number, volume: number, rate = 1, response = 0.06, x = position ?? 0, offset = phase) {
    if (!volume && t >= releaseAt) {
      stop(t)
      return
    }
    if (!source) {
      if (!bank.buffer || volume <= 0) return
      source = context.createBufferSource()
      source.buffer = bank.buffer
      source.loop = true
      source.loopStart = clip?.start ?? 0
      source.loopEnd = source.loopStart + (clip?.length ?? bank.buffer.duration)
      source.connect(level)
      source.playbackRate.value = lastRate = rate
      source.start(t, source.loopStart + offset * (source.loopEnd - source.loopStart))
    }
    if (volume !== lastLevel) {
      releaseAt = volume ? Infinity : t + Math.max(0.19, response * 8)
      lastLevel = volume
      smooth(level.gain, volume, t, response)
    }
    if (!volume) return
    if (Math.abs(rate - lastRate) > 0.0001) {
      lastRate = rate
      smooth(source.playbackRate, rate, t, Math.min(0.018, response))
    }
    if (panner && Math.abs(x - lastPan) > 0.001) {
      lastPan = x
      smooth(panner.pan, x, t, 0.032)
    }
  }
  function stop(t: number) {
    source?.stop(t)
    source = undefined
    releaseAt = Infinity
    lastLevel = 0
  }
  return { move, stop }
}

export type FootContact = {
  support: 'pavement' | 'road' | 'sill' | 'floor'
  x: number
  y: number
  z: number
}

export function stage(
  out: AudioNode,
  buffers: Sounds,
  place: Place,
  seed: string,
  listener: Listener | undefined,
  rendering: Rendering,
) {
  const ear = new Ears()
  const master = gain(out, 1)
  const action = gain(master)
  const driving = gain(action, 1)
  const outside = filter(driving, 'lowpass', 16000)
  const motor = filter(outside, 'lowpass', 13800)
  const ambienceBus = gain(master)
  const air = filter(ambienceBus, 'lowpass', 13800)
  const street = gain(ambienceBus)
  const airDetail = filter(street, 'lowpass', 13800)
  const room = acoustics(driving, ear, place)
  const effects = gain(driving, 1)
  motor.connect(room.source)
  effects.connect(gain(room.source, 0.47))
  const loops: ReturnType<typeof layer>[] = []
  const shots = new Map<AudioBufferSourceNode, GainNode>()
  let active = false,
    priming = false

  function source(clip: Clip) {
    return first.has(clip) ? buffers.start : shared.has(clip) ? buffers.shared : buffers.local
  }
  function play(out: AudioNode, clip: Clip, t: number, volume: number, rate = 1, x = 0) {
    const { buffer } = source(clip)
    if (!buffer || volume <= 0 || priming) return
    const node = out.context.createBufferSource()
    node.buffer = buffer
    node.playbackRate.value = rate
    const level = gain(x ? pan(out, x) : out, volume)
    node.connect(level)
    shots.set(node, level)
    node.onended = () => {
      shots.delete(node)
      node.disconnect()
      level.disconnect()
    }
    node.start(t, clip.start, clip.length)
  }
  function fadeShots(t: number) {
    for (const [node, level] of shots) {
      smooth(level.gain, 0, t, 0.01)
      node.stop(t + 0.076)
    }
  }
  function loop(out: AudioNode, clip?: Clip, position?: number, phase = 0) {
    const voice = layer(out, clip ? source(clip) : buffers.air, clip, position, phase)
    loops.push(voice)
    return voice.move
  }
  function spot(out: AudioNode = effects) {
    const point = spatialSource(out, ear, rendering)
    return {
      locate: point.locate,
      reset: point.reset,
      loop: (clip: Clip, phase = 0) => loop(point.input, clip, undefined, phase),
      shot: (t: number, clip: Clip, volume: number, rate = 1) => play(point.input, clip, t, volume, rate),
    }
  }
  const front = place === 'city' ? spot() : null
  const rear = place === 'city' ? spot() : null
  const bed = gain(air, 1)
  const atmosphere = loop(bed)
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
        clip,
        t,
        (menu ? 0.029 : 0.02) * (0.76 + 0.45 * random()),
        0.9 + 0.19 * random(),
        1.66 * random() - 0.83,
      )
    call = (call + 1 + Math.floor(2 * random())) % birds.length
    nextBird = t + 6.8 + random() * 8.3
  }
  const roll = place !== 'field' ? loop(outside, cues.shared.tyre) : null
  const slip = loop(outside, cues.shared.skid)
  const turbo = loop(motor, cues.shared.turbo, -0.23)
  const strike = contact()
  const rubbing = loop(outside, cues.shared.scrape, 0)
  let nextReverse = 0,
    lastRecovery = 0

  function direction(heading: number, x: number, z: number, radius: number) {
    return bearing(listener, heading, x, z, radius)
  }
  function local(clip: Clip, position = 0, out: AudioNode = outside) {
    return loop(out, clip, position)
  }
  function nearby(clip: Clip, position = 0) {
    return loop(airDetail, clip, position)
  }
  function engine(clip: Clip, position = 0) {
    return loop(motor, clip, position)
  }
  function shot(t: number, clip: Clip, volume: number, rate = 1, x = 0, contact?: FootContact) {
    const bank = cues.city
    if (contact) {
      const shoe =
        contact.support === 'sill'
          ? bank.threshold
          : contact.support === 'floor'
            ? bank.sole
            : contact.support === 'road'
              ? bank.step
              : bank.pavement
      const step = spatialSource(effects, ear, rendering)
      step.locate(t, contact.x, contact.y, contact.z)
      const distance = ear.distance(contact.x, contact.y, contact.z)
      play(step.input, shoe, t, volume / (1 + 0.058 * Math.max(0, distance - 2)), rate)
    } else if (
      front &&
      rear &&
      (clip === bank.heel || clip === bank.step || clip === bank.sole || clip === bank.shuffle)
    ) {
      // The unfeatured rider cues encode their door in the original pan value.
      const door = x > 0.25 ? front : rear
      const step = clip === bank.heel ? bank.threshold : clip === bank.shuffle && x > 0 ? bank.pavement : clip
      door.shot(t, step, volume, rate)
    } else play(effects, clip, t, volume, rate, x)
  }
  function warning(t: number, strength: number) {
    smooth(driving.gain, 1 - 0.32 * strength, t, 0.068)
    smooth(street.gain, 1 - 0.39 * strength, t, 0.068)
    smooth(bed.gain, 1 - 0.45 * strength, t, 0.068)
  }
  function alert(t: number, clip: Clip, volume: number, rate: number, x: number) {
    play(action, clip, t, volume, rate, x)
  }
  function motion(
    t: number,
    ticks: number,
    speed: number,
    impact: number,
    recoveries: number,
    scrub: number,
    rail = 0,
    load = 0,
  ) {
    const velocity = Math.abs(speed)
    const rolling = unit(velocity / (place === 'field' ? 5 : 17))
    roll?.(t, (place === 'bangkok' ? 0.04 : 0.096) * rolling * (1 + 0.45 * load), 0.49 + 0.58 * rolling)
    slip(t, 0.157 * scrub, 0.68 + 0.28 * rolling, 0.046)
    const strength = strike(ticks, impact, velocity, priming)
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
  }

  function perspective(
    t: number,
    camera: BusCamera,
    playing: boolean,
    menu: boolean,
    roof: number,
    door: number,
    settings: Settings,
    prime: boolean,
  ) {
    priming = prime
    if (active && !playing) fadeShots(t)
    active = playing
    const cab = inside(camera)
    const high = camera === 'high'
    const bike = place === 'bangkok'
    const glass = cab ? 1 - door * 0.81 : 0
    const ambienceLevel = settings.ambience ? settings.ambienceLevel / mixLevels.ambienceLevel : 0
    const actionLevel = settings.vehicles ? settings.vehiclesLevel / mixLevels.vehiclesLevel : 0
    if (place === 'field' && ambienceLevel > 0 && (playing || menu)) birdsong(t, menu)
    const ambience = menu ? 0.091 : bike ? 0.109 : 0.049
    smooth(ambienceBus.gain, ambienceLevel * (menu || playing ? 1 : 0.21), t, 0.035)
    atmosphere(t, ambience * (1 - 0.59 * glass) * (1 - roof * 0.77) * (high ? 1.5 : 1), 1, 0.21)
    if (!bike || !playing) smooth(street.gain, playing ? 1 : 0, t, 0.042)
    smooth(action.gain, playing ? (high ? 0.62 : 1) * actionLevel : 0, t, 0.045)
    smooth(air.frequency, mix(14500, bike ? 4480 : 1850, glass) * (1 - 0.68 * roof), t, 0.081)
    smooth(airDetail.frequency, mix(14500, bike ? 9150 : 2530, glass), t, 0.069)
    smooth(outside.frequency, mix(high ? 5100 : 15500, bike ? 4550 : 1730, glass), t, 0.085)
    smooth(motor.frequency, cab ? (bike ? 3750 : 1180) : 13700, t, 0.085)
  }
  function stop(t: number) {
    smooth(master.gain, 0, t, 0.013)
    for (const voice of loops) voice.stop(t + 0.096)
    fadeShots(t)
  }
  return {
    engine,
    local,
    nearby,
    shot,
    alert,
    warning,
    motion,
    direction,
    perspective,
    stop,
    turbo,
    action: effects,
    ear,
    room,
    spot,
    street,
    front,
    rear,
    get priming() {
      return priming
    },
  }
}

export type Stage = ReturnType<typeof stage>
