import { bridgeEnd, bridgeStart, junctionOffset } from '../simulation/avenue.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { smooth as ease } from '../simulation/streets.ts'
import { mix, unit } from './drive.ts'
import { filter, gain, pan, smooth } from './nodes.ts'
import type { Ears } from './spatial.ts'
import type { streetSound } from './streets.ts'
import type { Place } from './voices.ts'

type Room = 'saloon' | 'concrete'
const responses = new WeakMap<BaseAudioContext, Partial<Record<Room, AudioBuffer>>>()

function response(context: BaseAudioContext, room: Room) {
  let buffers = responses.get(context)
  if (!buffers) {
    buffers = {}
    responses.set(context, buffers)
  }
  const cached = buffers[room]
  if (cached) return cached
  const hard = room === 'concrete'
  const rate = context.sampleRate
  const duration = hard ? 0.43 : 0.178
  const buffer = context.createBuffer(2, Math.ceil(rate * duration), rate)
  const random = stream(speedrunSeed, room)
  const start = hard ? 0.032 : 0.004
  const decay = Math.exp(-6.91 / ((duration - start) * rate))
  const diffusion = Math.sqrt(48000 / rate) * (hard ? 0.037 : 0.064)
  for (let side = 0; side < 2; side++) {
    const data = buffer.getChannelData(side)
    let energy = 1,
      dark = 0
    for (let i = Math.round(start * rate); i < data.length; i++) {
      const noise = random() * 2 - 1
      dark += (noise - dark) * 0.26
      const attack = unit((i / rate - start) / (hard ? 0.028 : 0.011))
      data[i] = energy * attack * diffusion * (dark + energy * noise)
      energy *= decay
    }
    data[Math.round(rate * (start + side * (hard ? 0.0058 : 0.0017)))] = 0.57
    data[Math.round(rate * (hard ? 0.061 - side * 0.013 : 0.012 - side * 0.003))] = -0.37
    data[Math.round(rate * (hard ? 0.092 + side * 0.009 : 0.024 + side * 0.006))] = 0.27
  }
  buffers[room] = buffer
  return buffer
}

function send(source: AudioNode, out: AudioNode, room: Room) {
  const reverb = source.context.createConvolver()
  reverb.normalize = false
  reverb.buffer = response(source.context, room)
  reverb.connect(out)
  const amount = gain(reverb)
  source.connect(amount)
  return (t: number, level: number) => smooth(amount.gain, level, t, 0.073)
}

function bounce(source: AudioNode, out: AudioNode, delay: number, side: number) {
  const panner = pan(out, side)
  const level = gain(panner)
  const tap = source.context.createDelay(0.2)
  tap.delayTime.value = delay
  tap.connect(level)
  source.connect(tap)
  return (t: number, volume: number, x?: number) => {
    smooth(level.gain, volume, t, 0.074)
    if (x !== undefined) smooth(panner.pan, x, t, 0.061)
  }
}

export function acoustics(out: AudioNode, ear: Ears, place: Place) {
  const source = out.context.createGain()
  const tone = filter(out, 'lowpass', 4700)
  const field = place === 'field'
  const left = bounce(source, tone, field ? 0.118 : 0.041, -0.79)
  const right = bounce(source, tone, field ? 0.154 : 0.074, 0.74)
  const concrete = !field ? send(source, tone, 'concrete') : undefined
  const saloon = place === 'city' ? send(source, tone, 'saloon') : undefined
  const cabin = field ? bounce(source, filter(out, 'lowpass', 490), 0.0067, 0.08) : undefined

  function valley(t: number, x: number, z: number, inside: boolean) {
    const hedge = ease((51 - Math.abs(x + 54)) / 33) * ease((85 - Math.abs(z)) / 25)
    const trees = ease((43 - Math.abs(49 - x)) / 31)
    const side = ear.right.x
    const through = inside ? 0.34 : 1
    left(t, through * (0.023 + 0.19 * hedge), -0.84 * side)
    right(t, through * (0.018 + 0.12 * trees), 0.8 * side)
    smooth(tone.frequency, inside ? 980 : 2360, t)
    cabin?.(t, inside ? 0.24 : 0)
  }

  function city(t: number, street: ReturnType<typeof streetSound>, inside: boolean) {
    const { opening, rail } = street
    const glass = inside ? 0.28 + opening * 0.61 : 1
    const canyon = (street.left + street.right) * 0.5
    left(t, (0.013 + 0.224 * street.left) * glass)
    right(t, (0.013 + 0.216 * street.right) * glass)
    smooth(tone.frequency, inside ? 1950 + 1800 * opening : 5100, t)
    concrete?.(t, (0.104 * canyon + 0.38 * rail) * glass)
    saloon?.(t, inside ? 0.244 - 0.12 * opening : 0.044 * opening)
  }

  function avenue(t: number, s: number, roof: number, rail: number, helmet: boolean) {
    const bridge = ease((s - bridgeStart) / 55) * ease((bridgeEnd - s) / 55)
    const canyon = ease((Math.abs(junctionOffset(s)) - 15) / 26) * (1 - bridge)
    const wall = mix(0.028, 0.124, canyon) * (helmet ? 0.69 : 1)
    left(t, wall + roof * 0.146)
    right(t, wall * 0.81 + roof * 0.109)
    smooth(tone.frequency, helmet ? 2740 : 4650, t)
    concrete?.(t, (0.064 * canyon + 0.428 * roof + 0.135 * rail) * (helmet ? 0.77 : 1))
  }
  return { source, city, valley, avenue }
}
