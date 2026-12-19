import { Brake, Header, Nitros, Pipe, Recover, steering, throttle } from './commands.ts'
import {
  boom,
  cells,
  collides,
  cropDensity,
  cut,
  cutter,
  density,
  halfHeader,
  length,
  overTrailer,
  plant,
  trailerX,
  trailerZ,
  width,
} from './field.ts'
import { isSeed, speedrunSeed } from './random.ts'

import { runningGear, type SuspensionView, suspend, wheelbase } from './suspension.ts'

export const rules = 1
export const taperedRules = 8
export const curvedRules = 9
export const parkedRules = 10
export const burstRules = 11
export const shortBoostRules = 12
export const harvestRules = 13
export const truckStart = -9
const lastPass = 0.78
export const hz = 120
export const nitrosDuration = 7 * hz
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
  private readonly start = startingPoint()
  private readonly checkpoint = startingPoint()
  private readonly candidate = startingPoint()
  version = harvestRules
  area = cells
  truckZ = trailerZ
  truckSpeed = 0
  private trucking = false
  nitrosLeft = nitrosDuration
  boosting = false
  workload = 0
  pouring = false
  seed = speedrunSeed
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

  constructor(seed = speedrunSeed, version = harvestRules) {
    this.reset(seed, version)
  }

  reset(seed = this.seed, version = this.version) {
    if (!isSeed(seed)) throw new Error('Invalid seed')
    this.seed = seed
    this.version = version
    if (version === rules) {
      this.mask.fill(0)
      this.area = cells
    } else this.area = plant(this.mask, this.curved)
    this.truckZ = this.movingTruck ? truckStart : trailerZ
    this.trucking = this.pouring = false
    this.nitrosLeft = this.nitrosCapacity
    this.boosting = false
    this.truckSpeed = this.workload = 0
    this.phase = 'ready'
    this.ticks = this.cutCells = this.targetTick = this.speed = this.steer = this.distance = 0
    this.header = this.pipe = this.unloaded = this.impact = this.recoveries = this.lastCut = 0
    this.headerDown = this.pipeOut = this.aligned = false
    copy(this, this.start)
    copy(this.checkpoint, this)
    copy(this.candidate, this)
    this.seatWheels()
  }

  get nitrosCapacity() {
    if (this.version < burstRules) return 0
    return this.version <= shortBoostRules ? 3 * hz : nitrosDuration
  }

  get curved() {
    return this.version >= curvedRules
  }

  private get movingTruck() {
    return this.version === taperedRules || this.version === curvedRules
  }

  get reelSpeed() {
    return (((this.boosting ? 7.8 : 4.85) - 0.42 * this.workload) * this.header) / headerTime
  }

  get fill() {
    return (this.cutCells / this.area) * (1 - this.unloaded / dischargeTime)
  }

  seatWheels() {
    suspend(this.suspension, this, 0, 0, this.fill, 1 / hz, true)
  }

  private drive(data: number) {
    const power = throttle(data)
    const brake = Boolean(data & Brake)
    if (
      !this.boosting &&
      this.nitrosLeft > 0 &&
      data & Nitros &&
      this.headerDown &&
      power > 0 &&
      !brake &&
      this.speed >= 0
    ) {
      this.boosting = true
      this.nitrosLeft--
    }
    const cuttingSpeed = this.boosting
      ? 6.6
      : this.version === rules
        ? workingSpeed
        : Math.min(4.5 - 1.15 * Math.abs(steering(data)), 4.5 - 1.76 * this.workload)
    const top = power < 0 ? 3.4 : this.headerDown ? cuttingSpeed : 7.5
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
    if (collides(x, z, sin, cos, this.truckZ, this.curved)) {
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
      if (this.version >= taperedRules) {
        const mass =
          (fresh * cropDensity(x + cutter * sin, z - cutter * cos)) / (2 * halfHeader * density * density)
        // Smooth over distance so individual rows of cells cannot pulse the governor.
        this.workload = Math.min(1, this.workload + (mass - travel * this.workload) / 1.1)
      }
      if (!this.targetTick && this.cutCells >= Math.ceil(this.area * 0.95)) this.targetTick = this.ticks
    } else this.workload = 0
    const dx = this.x - this.candidate.x,
      dz = this.z - this.candidate.z
    if (dx * dx + dz * dz >= 36 && Math.abs(this.steer) < 0.1) {
      copy(this.checkpoint, this.candidate)
      copy(this.candidate, this)
    }
  }

  private paceTruck(sin: number, cos: number) {
    if (this.truckZ === trailerZ) return
    const alongside = Math.abs(this.x - trailerX - boom) < 3 && cos > 0.93
    if (this.targetTick || (alongside && this.z <= truckStart + 6 && this.cutCells >= this.area * lastPass))
      this.trucking = true
    if (!this.trucking) return
    const gap = this.truckZ - this.z
    const pacing = alongside && gap >= -6 && gap < 8
    // Keep rolling to the gate if the combine stops or falls behind.
    const speed = pacing ? Math.max(2, Math.min(6, this.speed * cos + gap)) : 5
    this.truckSpeed = approach(
      this.truckSpeed,
      Math.min(speed, Math.sqrt(6 * (this.truckZ - trailerZ))),
      3 / hz,
    )
    const next = Math.max(trailerZ, this.truckZ - this.truckSpeed / hz)
    if (collides(this.x, this.z, sin, cos, next, this.curved)) this.truckSpeed = 0
    else this.truckZ = next
    if (this.truckZ === trailerZ) this.truckSpeed = 0
  }

  step(data: number) {
    if (this.phase === 'finished') return
    if (this.phase === 'ready') {
      if (!(data & ~(Recover | Nitros))) return
      this.phase = 'driving'
    }
    this.ticks++
    // Rules 11 latched the first press, including during recovery.
    this.boosting =
      this.version === burstRules &&
      this.nitrosLeft > 0 &&
      this.nitrosLeft < this.nitrosCapacity &&
      this.phase === 'driving'
    if (this.boosting) this.nitrosLeft--
    if (this.phase === 'unloading') {
      this.unloaded++
      suspend(this.suspension, this, 0, 0, this.fill, 1 / hz)
      if (this.unloaded === dischargeTime) this.phase = 'finished'
      return
    }
    this.pouring = false
    if (data & Recover) {
      if (
        collides(
          this.checkpoint.x,
          this.checkpoint.z,
          Math.sin(this.checkpoint.heading),
          Math.cos(this.checkpoint.heading),
          this.truckZ,
          this.curved,
        )
      )
        copy(this.checkpoint, this.start)
      this.workload = 0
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
    const sin = Math.sin(this.heading),
      cos = Math.cos(this.heading)
    if (this.movingTruck) this.paceTruck(sin, cos)
    this.aligned = overTrailer(this.x, this.z, sin, cos, this.truckZ)
    if (this.targetTick && this.aligned && this.pipe === pipeTime) {
      if (Math.abs(this.speed) <= 0.08 && this.truckZ === trailerZ) {
        this.phase = 'unloading'
        this.boosting = false
        this.truckSpeed = this.speed = 0
        this.pouring = true
      } else if (this.movingTruck && this.speed >= 0) {
        this.pouring = true
        if (++this.unloaded === dischargeTime) this.phase = 'finished'
      }
    }
    suspend(
      this.suspension,
      this,
      this.speed - oldSpeed,
      approachAngle(this.heading - oldHeading) * hz,
      this.fill,
      1 / hz,
    )
  }
}

export type View = Readonly<Omit<Harvest, 'reset' | 'step' | 'seatWheels' | 'mask' | 'suspension'>> & {
  readonly suspension: SuspensionView
  readonly mask: Readonly<Uint8Array>
}
