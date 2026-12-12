import { Brake, Header, Pipe, Recover, steering, throttle } from './commands.ts'
import { cells, collides, cut, length, overTrailer, required, width } from './field.ts'
import { campaignSeed, isSeed } from './random.ts'

import { runningGear, type SuspensionView, suspend, wheelbase } from './suspension.ts'

export const rules = 1
export const hz = 120
export const headerTime = 84
export const pipeTime = 216
export const dischargeTime = 12 * hz
export const workingSpeed = 3.35
export { wheelbase }

const fullLock = Math.atan(wheelbase / 4.77)
export type Phase = 'ready' | 'driving' | 'unloading' | 'finished'
export type Pose = { x: number; z: number; heading: number }

function approach(n: number, goal: number, amount: number) {
  return n + Math.max(-amount, Math.min(amount, goal - n))
}

export function approachAngle(angle: number) {
  return angle - Math.floor((angle + Math.PI) / (2 * Math.PI)) * 2 * Math.PI
}

function startingPoint(): Pose {
  return { x: width * 0.4, z: length / 2 + 5, heading: 0 }
}

function copy(target: Pose, source: Pose) {
  target.x = source.x
  target.z = source.z
  target.heading = source.heading
}

export class Harvest {
  readonly mask = new Uint8Array(cells)
  readonly suspension = runningGear()
  private readonly checkpoint = startingPoint()
  private readonly candidate = startingPoint()
  seed = campaignSeed
  phase: Phase = 'ready'
  ticks = 0
  cutCells = 0
  targetTick = 0
  x = 0
  z = 0
  heading = 0
  speed = 0
  steer = 0
  distance = 0
  headerDown = false
  header = 0
  pipeOut = false
  pipe = 0
  aligned = false
  unloaded = 0
  impact = 0
  recoveries = 0
  lastCut = 0

  constructor(seed = campaignSeed) {
    this.reset(seed)
  }

  reset(seed = this.seed) {
    if (!isSeed(seed)) throw new Error('Invalid seed')
    this.seed = seed
    this.mask.fill(0)
    this.phase = 'ready'
    this.ticks = this.cutCells = this.targetTick = this.speed = this.steer = this.distance = 0
    this.header = this.pipe = this.unloaded = this.impact = this.recoveries = this.lastCut = 0
    this.headerDown = this.pipeOut = this.aligned = false
    copy(this, startingPoint())
    copy(this.checkpoint, this)
    copy(this.candidate, this)
    this.seatWheels()
  }

  seatWheels() {
    suspend(this.suspension, this, 0, 0, this.cutCells / cells, 1 / hz, true)
  }

  private drive(data: number) {
    const power = throttle(data)
    const brake = Boolean(data & Brake)
    const top = power < 0 ? 3.4 : this.headerDown ? workingSpeed : 7.5
    const target = brake ? 0 : power * top
    const rate = brake
      ? 6.6
      : power * this.speed < 0
        ? 4.8
        : !power
          ? 2.45
          : Math.abs(target) < Math.abs(this.speed)
            ? 3.8
            : 2.6
    this.speed = approach(this.speed, target, rate / hz)
    this.steer = approach(this.steer, steering(data) * fullLock, 1.94 / hz)
    if (this.speed === 0) return
    const travel = this.speed / hz
    const curvature = Math.tan(this.steer) / wheelbase
    const grip = 4.4 / (this.speed * this.speed)
    const change = travel * Math.min(grip, Math.max(-grip, curvature))
    const middle = this.heading + change / 2
    const x = this.x + travel * Math.sin(middle)
    const z = this.z - travel * Math.cos(middle)
    const h = approachAngle(this.heading + change)
    const sin = Math.sin(h),
      cos = Math.cos(h)
    if (collides(x, z, sin, cos)) {
      this.speed = 0
      this.impact = this.ticks
      return
    }
    this.x = x
    this.z = z
    this.heading = h
    this.distance += travel
    if (this.speed > 0 && this.header === headerTime) {
      const fresh = cut(this.mask, x, z, sin, cos)
      this.cutCells += fresh
      if (fresh) this.lastCut = this.ticks
      if (!this.targetTick && this.cutCells >= required) this.targetTick = this.ticks
    }
    const dx = this.x - this.candidate.x,
      dz = this.z - this.candidate.z
    if (dx * dx + dz * dz >= 36 && Math.abs(this.steer) < 0.1) {
      copy(this.checkpoint, this.candidate)
      copy(this.candidate, this)
    }
  }

  step(data: number) {
    if (this.phase === 'finished') return
    if (this.phase === 'ready') {
      if (!(data & ~Recover)) return
      this.phase = 'driving'
    }
    this.ticks++
    if (this.phase === 'unloading') {
      this.unloaded++
      suspend(
        this.suspension,
        this,
        0,
        0,
        (this.cutCells / cells) * (1 - this.unloaded / dischargeTime),
        1 / hz,
      )
      if (this.unloaded === dischargeTime) this.phase = 'finished'
      return
    }
    if (data & Recover) {
      copy(this, this.checkpoint)
      copy(this.candidate, this)
      this.speed = this.steer = 0
      this.aligned = this.pipeOut = false
      this.pipe = 0
      this.recoveries++
      this.seatWheels()
      return
    }
    if (data & Header) this.headerDown = !this.headerDown
    if (data & Pipe) this.pipeOut = !this.pipeOut
    this.header = approach(this.header, this.headerDown ? headerTime : 0, 1)
    this.pipe = approach(this.pipe, this.pipeOut ? pipeTime : 0, 1)
    const oldSpeed = this.speed,
      oldHeading = this.heading
    this.drive(data)
    this.aligned = overTrailer(this.x, this.z, Math.sin(this.heading), Math.cos(this.heading))
    if (this.targetTick && this.aligned && this.pipe === pipeTime && Math.abs(this.speed) <= 0.08) {
      this.phase = 'unloading'
      this.speed = 0
    }
    suspend(
      this.suspension,
      this,
      this.speed - oldSpeed,
      approachAngle(this.heading - oldHeading) * hz,
      this.cutCells / cells,
      1 / hz,
    )
  }
}

export type View = Readonly<Omit<Harvest, 'reset' | 'step' | 'seatWheels' | 'mask' | 'suspension'>> & {
  readonly suspension: SuspensionView
  readonly mask: Readonly<Uint8Array>
}
