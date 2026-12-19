import type { BusCamera } from '../city/cameras.ts'
import { hz } from '../simulation/harvest.ts'
import { type Listener, mix, unit } from './drive.ts'
import { filter, gain, pan, smooth } from './nodes.ts'

export const soundSpeed = 343
export type Rendering = 'stereo' | 'hrtf'

export class Ears {
  x = 0
  y = 0
  z = 0
  right = { x: 1, y: 0, z: 0 }
  up = { x: 0, y: 1, z: 0 }
  forward = { x: 0, y: 0, z: -1 }
  tick = 0
  cut = true
  private lastView: BusCamera | undefined

  track(
    listener: Listener | undefined,
    view: BusCamera,
    tick: number,
    x: number,
    y: number,
    z: number,
    h: number,
  ) {
    const dt = (tick - this.tick) / hz
    const px = this.x,
      py = this.y,
      pz = this.z
    const fx = this.forward.x,
      fy = this.forward.y,
      fz = this.forward.z
    if (listener) {
      const eye = listener.getPosition()
      this.x = eye.x
      this.y = eye.y
      this.z = eye.z
      Object.assign(this.right, listener.right)
      Object.assign(this.up, listener.up)
      Object.assign(this.forward, listener.forward)
    } else {
      this.x = x
      this.y = y
      this.z = z
      this.right.x = Math.cos(h)
      this.right.z = Math.sin(h)
      this.forward.x = this.right.z
      this.forward.z = -this.right.x
    }
    const turn = fx * this.forward.x + fy * this.forward.y + fz * this.forward.z
    this.cut =
      this.lastView !== view ||
      dt < 0 ||
      dt > 0.4 ||
      turn < 0.62 ||
      (this.x - px) ** 2 + (this.y - py) ** 2 + (this.z - pz) ** 2 > (1.3 + 62 * dt) ** 2
    this.lastView = view
    this.tick = tick
  }

  distance(x: number, y: number, z: number) {
    return Math.hypot(this.x - x, this.y - y, this.z - z)
  }
}

export function radialPitch(delta: number, elapsed: number) {
  if (elapsed <= 0 || elapsed > 0.4 || Math.abs(delta) > 85 * elapsed) return 1
  return soundSpeed / (soundSpeed + delta / elapsed)
}

export function spatialSource(out: AudioNode, ears: Ears, rendering: Rendering) {
  const binaural = rendering === 'hrtf' ? out.context.createPanner() : null
  if (binaural) {
    binaural.panningModel = 'HRTF'
    binaural.rolloffFactor = 0
    binaural.connect(out)
  }
  const panner = binaural ?? pan(out, 0)
  const transmission = gain(panner, 1)
  const input = filter(transmission, 'lowpass', 15000)
  input.channelCount = 1
  input.channelCountMode = 'explicit'
  let lastTick = -Infinity,
    lastRange = 0,
    pitch = 1
  let lastX = Infinity,
    lastY = Infinity,
    lastZ = Infinity,
    lastLoss = -1

  function locate(t: number, x: number, y: number, z: number, loss = 0) {
    const dx = x - ears.x,
      dy = y - ears.y,
      dz = z - ears.z
    const range = Math.hypot(dx, dy, dz)
    const dt = (ears.tick - lastTick) / hz
    const reset = ears.cut || dt > 0.4 || dt < 0
    if (reset) pitch = 1
    else if (dt > 0) pitch = radialPitch(range - lastRange, dt)
    lastRange = range
    lastTick = ears.tick

    // Both renderers use the same head-relative frame. PlayCanvas and Web Audio face -Z.
    const { right, up, forward } = ears
    const side = right.x * dx + right.y * dy + right.z * dz
    const height = up.x * dx + up.y * dy + up.z * dz
    const back = -(forward.x * dx + forward.y * dy + forward.z * dz)
    if (
      !reset &&
      Math.abs(lastX - side) + Math.abs(lastY - height) + Math.abs(lastZ - back) < 0.006 &&
      Math.abs(lastLoss - loss) < 0.001
    )
      return pitch
    lastX = side
    lastY = height
    lastZ = back
    lastLoss = loss
    const rear = unit(back / Math.max(0.5, range))
    const distance = unit((range - 6) / 85)
    const cutoff = mix(15600, binaural ? 11700 : 5500, rear) * (1 - 0.44 * distance)
    const response = reset ? 0.003 : 0.013
    smooth(input.frequency, mix(cutoff, 430, 1 - (1 - loss) ** 2), t, response)
    smooth(transmission.gain, (1 - 0.87 * loss) * (1 - 0.11 * rear), t, response)
    if ('pan' in panner) {
      smooth(panner.pan, (0.965 * side) / Math.sqrt(0.52 + range * range), t, response)
    } else {
      smooth(panner.positionX, side, t, response)
      smooth(panner.positionY, height, t, response)
      smooth(panner.positionZ, back, t, response)
    }
    return pitch
  }
  return {
    input,
    locate,
    reset: () => {
      lastTick = -Infinity
    },
  }
}
