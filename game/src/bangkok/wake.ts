import {
  ADDRESS_REPEAT,
  FILTER_LINEAR,
  FILTER_NEAREST,
  PIXELFORMAT_R8,
  PIXELFORMAT_RGBA32F,
  Texture,
} from 'playcanvas'
import type { RideView } from '../simulation/bangkok.ts'
import { hz } from '../simulation/harvest.ts'
import { axleSpan } from '../simulation/motorcycle.ts'
import { filmDepth } from '../simulation/water.ts'
import type { Lights } from './light.ts'

export const history = 128,
  slots = 25
const stride = history * 4
const columns = 384,
  rows = 384
export const apron = 32,
  spanLength = 192

// One column per physics tick. Changing the camera or the frame rate cannot
// drag water that has already left a contact patch along with the vehicle.
export class Wake {
  readonly samples = new Float32Array(stride * (slots * 3 + 1))
  readonly tracks = new Uint8Array(columns * rows)
  private ids = new Int32Array(slots)
  private tick = 0
  private recovery = 0
  private travel = 0
  private rolling = 0
  private dirty = false
  constructor() {
    this.ids.fill(-1)
  }

  private sweep(x: number, s: number, width: number, level: number) {
    const u = (x / apron + 0.5) * columns - 0.5
    const centre = Math.round(u)
    const row = Math.floor((s * rows) / spanLength)
    const base = columns * (((row % rows) + rows) % rows)
    for (let i = centre - 2; i <= centre + 2; i++) {
      const cover = Math.min(1, Math.max(0, 0.5 + (width * columns) / apron - Math.abs(i - u)))
      const j = base + i
      this.tracks[j] = Math.max(this.tracks[j] ?? 0, level * cover)
    }
  }

  private write(
    i: number,
    x: number,
    s: number,
    heading: number,
    speed: number,
    spin: number,
    span: number,
    half: number,
    bank: number,
    lift: number,
  ) {
    const data = this.samples
    const base = 3 * stride * i + (this.tick % history) * 4
    const sin = Math.sin(heading),
      cos = Math.cos(heading)
    const fx = x + sin * span,
      fs = s + cos * span
    data[base] = x
    data[base + 1] = -s
    data[base + 2] = sin * speed
    data[base + 3] = -cos * speed
    data[base + stride] = filmDepth(x - half * cos, s + half * sin) * 1000
    data[base + stride + 1] = half
      ? filmDepth(x + half * cos, s - half * sin) * 1000
      : (data[base + stride] ?? 0)
    data[base + stride + 2] = filmDepth(fx - half * cos, fs + half * sin) * 1000 * lift
    data[base + stride + 3] = half
      ? filmDepth(fx + half * cos, fs - half * sin) * 1000 * lift
      : (data[base + stride + 2] ?? 0)
    data[base + 2 * stride] = span
    data[base + 2 * stride + 1] = half
    data[base + 2 * stride + 2] = spin
    data[base + 2 * stride + 3] = bank
    if (speed > 1.8) {
      const level = Math.min(241, (speed - 1.8) * 20)
      this.sweep(x - half * cos, s + half * sin, half ? 0.124 : i ? 0.062 : 0.092, level)
      if (half) this.sweep(x + half * cos, s - half * sin, 0.124, level)
    }
  }

  trace(run: RideView) {
    if (run.ticks === this.tick) return
    if (run.ticks !== this.tick + 1 || run.recoveries !== this.recovery) {
      this.samples.fill(0)
      this.tracks.fill(0)
      this.ids.fill(-1)
      this.travel = run.bike.rearTravel
      this.rolling = run.bike.frontTravel
    }
    this.tick = run.ticks
    this.recovery = run.recoveries
    this.dirty = true
    const b = run.bike
    if (this.tick === 0) return
    // A band refills in 1.4 seconds, before the ring can wrap at top speed.
    if (this.tick % 6 === 0) {
      const values = this.tracks
      for (let j = 0; j < values.length; j++) {
        const v = values[j] ?? 0
        if (v) values[j] = v < 10 ? 0 : v - 9
      }
    }
    const spin = Math.min(68, Math.max(0, (b.rearTravel - this.travel) * hz))
    const axis = stride * slots * 3 + (this.tick % history) * 4
    this.samples[axis] = Math.min(68, Math.max(0, (b.frontTravel - this.rolling) * hz))
    this.samples[axis + 1] = 'rearLateral' in b ? b.rearLateral : 0
    this.samples[axis + 2] = b.steer
    this.samples[axis + 3] = b.yawRate * axleSpan
    this.travel = b.rearTravel
    this.rolling = b.frontTravel
    this.write(
      0,
      run.x + 0.073 * Math.sin(b.lean),
      run.s,
      b.heading,
      b.speed,
      spin,
      axleSpan,
      0,
      b.lean,
      Math.max(0, 1 - b.pitch * 90),
    )
    if (this.tick % 8 === 1) {
      for (let i = 1; i < slots; i++) {
        const car = run.traffic[this.ids[i] ?? -1]
        if (!car) continue
        const d = car.s - run.s
        if (d > 57 || d < -18) {
          this.ids[i] = -1
          this.samples.fill(0, 3 * stride * i, 3 * stride * (i + 1))
        }
      }
      for (const car of run.traffic) {
        const d = car.s - run.s
        if (d > 51 || d < -14 || this.ids.includes(car.id)) continue
        const i = this.ids.indexOf(-1, 1)
        if (i < 0) break
        this.ids[i] = car.id
      }
    }
    for (let i = 1; i < slots; i++) {
      const v = run.traffic[this.ids[i] ?? -1]
      if (!v) continue
      const scooter = v.shape === 'scooter'
      const station = scooter ? 0.636 : v.shape === 'pickup' ? 1.53 : v.half * 0.607
      const h = v.h + (v.direction < 0 ? Math.PI : 0)
      this.write(
        i,
        v.x - station * Math.sin(h),
        v.s - station * Math.cos(h),
        h,
        v.speed,
        v.speed,
        station * 2,
        scooter ? 0 : v.width - 0.126,
        0,
        1,
      )
    }
  }

  texture(lights: Lights) {
    const map = new Texture(lights.app.graphicsDevice, {
      name: 'Tyre contact history',
      width: history,
      height: 3 * slots + 1,
      format: PIXELFORMAT_RGBA32F,
      mipmaps: false,
      minFilter: FILTER_NEAREST,
      magFilter: FILTER_NEAREST,
      levels: [this.samples],
    })
    const wiped = new Texture(lights.app.graphicsDevice, {
      name: 'Displaced rain',
      width: columns,
      height: rows,
      levels: [this.tracks],
      format: PIXELFORMAT_R8,
      minFilter: FILTER_LINEAR,
      magFilter: FILTER_LINEAR,
      addressU: ADDRESS_REPEAT,
      addressV: ADDRESS_REPEAT,
      mipmaps: false,
    })
    lights.app.on('destroy', () => {
      map.destroy()
      wiped.destroy()
    })
    return { map, wiped }
  }

  upload(map: Texture, wiped: Texture, run: RideView) {
    if (!run.ticks && this.tick) this.trace(run)
    if (this.dirty) {
      map.upload()
      wiped.upload()
    }
    this.dirty = false
  }
}
