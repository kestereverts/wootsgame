import {
  block,
  type Crossing,
  crossingSetback,
  districts,
  divided,
  finishLine,
  halfMedian,
  junctionHalf,
  junctionOffset,
  kerb,
  laneWidth,
  moveTraffic,
  railways,
  sectorLength,
  startX,
  surfaceGrip,
  traffic,
  type Vehicle,
} from './avenue.ts'
import { Brake, Header, Horn, Recover, steering, throttle } from './commands.ts'
import { Ducatij } from './ducatij.ts'
import { hz } from './harvest.ts'
import { axleSpan, Chassis, frontRadius, Motorcycle } from './motorcycle.ts'
import { MotorcycleV4 } from './motorcycle-v4.ts'
import { speedrunSeed } from './random.ts'

export const firstNightRules = 4
export const forwardOnlyRules = 5
export const reverseRules = 6
export const safeRecoveryRules = 7
export const nightRules = 14
export const frontExtent = 1.752,
  backExtent = 0.318
export const railStop = crossingSetback + frontExtent
const shoulder = 0.397,
  tail = 0.19
type Strike = 'car' | 'scooter' | 'kerb' | 'median' | 'train' | 'barrier'
type RidePhase = 'ready' | 'riding' | 'finished'

function occupies(s: number) {
  return divided(s + frontExtent) || divided(s - backExtent)
}

function medianClearance(s: number, x: number, front: number, body: number, heading: number) {
  const wheel = axleSpan * Math.cos(heading)
  const back = divided(s - backExtent) || divided(s + 0.34)
  const middle = divided(s + 0.16) || divided(s + wheel - 0.04)
  const nose = divided(s + wheel - frontRadius) || divided(s + wheel + frontRadius)
  return Math.min(
    back ? x - tail : Infinity,
    middle ? body - shoulder : Infinity,
    nose ? front - 0.16 : Infinity,
  )
}

export class NightRide {
  bike: Chassis | MotorcycleV4 = new Ducatij()
  version = nightRules
  readonly crossings = railways()
  readonly splitTicks = new Array<number>(districts.length).fill(0)
  seed = speedrunSeed
  traffic = traffic(speedrunSeed, true)
  phase: RidePhase = 'ready'
  ticks = 0
  s = 0
  x = startX
  sector = 0
  impact = 0
  cause: Strike | null = null
  recoveries = 0
  strikes = 0
  passes = 0
  liftDistance = 0
  bestLift = 0
  topSpeed = 0
  horn = 0
  private recovery = 0

  get finished() {
    return this.phase === 'finished'
  }

  get nextCrossing() {
    for (const crossing of this.crossings) if (crossing.s > this.s - backExtent - 2) return crossing
    return null
  }

  reset(seed = speedrunSeed, version = nightRules) {
    this.version =
      version === firstNightRules ||
      version === forwardOnlyRules ||
      version === reverseRules ||
      version === nightRules
        ? version
        : safeRecoveryRules
    const Model =
      this.version === nightRules ? Ducatij : this.version === firstNightRules ? MotorcycleV4 : Motorcycle
    if (!(this.bike instanceof Model)) this.bike = new Model()
    this.seed = seed
    this.traffic = traffic(seed, this.version === nightRules)
    this.phase = 'ready'
    this.splitTicks.fill(0)
    this.x = startX
    this.bike.reset()
    this.ticks = this.s = this.sector = this.impact = this.recoveries = this.strikes = this.passes = 0
    this.liftDistance = this.bestLift = this.topSpeed = this.horn = this.recovery = 0
    this.cause = null
    for (const track of this.crossings) track.setTime(0)
  }

  private vacant(x: number, s: number) {
    for (const other of this.traffic) {
      if (Math.abs(x - other.x) >= other.width + 0.7) continue
      if (Math.abs(other.s - s) < other.half + 4) return false
      if (this.version === nightRules) {
        const closing = (s - other.s) * other.direction
        if (closing > 0 && closing < other.half + 2.6 + 0.35 * other.speed + other.speed ** 2 / 12.6)
          return false
      }
    }
    return true
  }
  private tryRecovery(s: number) {
    for (const track of this.crossings) if (Math.abs(track.s - s) < 12) return false
    for (let lane = 0; lane < 5; lane++) {
      const x = startX + (lane % 2 ? -1 : 1) * Math.ceil(lane / 2) * (laneWidth / 2)
      if (!this.vacant(x, s)) continue
      this.x = x
      this.s = s
      return true
    }
    return false
  }

  private recover() {
    this.recoveries++
    this.recovery = hz
    this.bike.upright(0)
    this.liftDistance = 0
    for (let d = this.s - 6; d > 0; d -= 4) if (this.tryRecovery(d)) return
    if (this.version >= safeRecoveryRules) {
      this.tryRecovery(0)
      return
    }
    this.s = 0
    this.x = startX
  }

  private strike(cause: Strike, speed: number, normal = 0) {
    if (!this.impact || this.ticks - this.impact > 60 || cause !== this.cause) {
      this.impact = this.ticks
      this.cause = cause
      this.strikes++
    }
    if (this.bike.speed < 0) this.bike.upright(0)
    else if (normal && this.bike instanceof Chassis) this.bike.scrape(normal)
    else this.bike.upright(speed)
    this.liftDistance = 0
  }

  private edges() {
    if (this.bike instanceof Chassis) {
      const b = this.bike
      const side = this.x >= 0 ? 1 : -1
      const rear = this.x * side
      const front = rear + 1.45 * side * Math.sin(b.heading)
      const torso = rear + side * (0.79 * Math.sin(b.heading) + 0.58 * Math.sin(b.lean))
      const current = this.version === nightRules
      const outside = Math.max(rear + (current ? tail : shoulder), front + 0.16, torso + shoulder) - kerb
      const inside =
        halfMedian -
        (current && rear < halfMedian + 2
          ? medianClearance(this.s, rear, front, torso, b.heading)
          : Math.min(rear - shoulder, front - 0.16, torso - shoulder))
      if (outside > 0) {
        this.x -= side * (outside + 0.014)
        this.strike('kerb', b.speed, -side)
      } else if (inside > 0 && (current || occupies(this.s))) {
        if (b.speed < 0 && rear < halfMedian && !divided(this.s) && junctionOffset(this.s) < 0) {
          this.s = Math.floor(this.s / block) * block + block * 0.5 - junctionHalf + backExtent + 0.01
          this.strike('median', 0)
        } else if (rear < halfMedian && !divided(this.s) && junctionOffset(this.s) > 0) {
          this.s = Math.floor(this.s / block) * block + block * 0.5 + junctionHalf - frontExtent - 0.01
          this.strike('median', 0)
        } else {
          this.x += side * (inside + 0.014)
          this.strike('median', b.speed, side)
        }
      }
      return
    }
    const x = Math.abs(this.x)
    const side = this.x > 0 ? 1 : -1
    const front = this.x + 1.45 * Math.sin(this.bike.heading)
    if (x > kerb - shoulder || Math.abs(front) > kerb - 0.14) {
      this.x = side * Math.min(kerb - shoulder - 0.015, x)
      this.strike('kerb', this.bike.speed * 0.58)
    } else if (occupies(this.s) && (x < halfMedian + shoulder || side * front < halfMedian + 0.14)) {
      this.x = side * Math.max(halfMedian + shoulder + 0.015, x)
      this.strike('median', this.bike.speed * (x < halfMedian ? 0 : 0.57))
    }
  }

  private encounter(other: Vehicle, delta: number) {
    const b = this.bike
    const same = other.direction === 1
    const ahead = delta > 0
    const lateral = other.x - this.x
    const centre = lateral - 0.79 * Math.sin(b.heading) - 0.58 * Math.sin(b.lean)
    const gap = Math.abs(centre) - other.width
    if (delta < -other.half - backExtent || delta > other.half + frontExtent) {
      if (
        same &&
        delta < -other.half - backExtent &&
        delta + (b.speed * Math.cos(b.heading) - other.speed) / hz >= -other.half - backExtent &&
        gap > shoulder &&
        gap < 1.17
      )
        this.passes++
      return
    }
    if (this.version === nightRules) {
      // Check only the sections alongside the vehicle. Leaning over the gap beyond
      // a bumper must not count as clipping its side with the rear wheel.
      const near = delta - other.half,
        far = delta + other.half
      const wheel = axleSpan * Math.cos(b.heading)
      const rearHit = near <= 0.34 && Math.abs(lateral) < other.width + tail
      const riderHit = near <= wheel - 0.04 && far >= 0.16 && gap < shoulder
      const frontHit =
        near <= wheel + frontRadius &&
        far >= wheel - frontRadius &&
        Math.abs(lateral - axleSpan * Math.sin(b.heading)) < other.width + 0.16
      if (!rearHit && !riderHit && !frontHit) return
    } else if (
      gap >= shoulder &&
      Math.abs(lateral) >= other.width + 0.16 &&
      Math.abs(lateral - 1.42 * Math.sin(b.heading)) >= other.width + 0.16
    )
      return
    if (!same) {
      this.strike(other.shape === 'scooter' ? 'scooter' : 'car', 0)
      this.recover()
      return
    }
    const distance = other.half + frontExtent
    if (ahead && delta > distance - 0.52) {
      this.s = other.s - distance - 0.02
      const closing = b.speed - other.speed
      if (closing > 0.85) this.strike(other.shape === 'scooter' ? 'scooter' : 'car', other.speed * 0.71)
      else b.speed = Math.min(b.speed, other.speed)
    } else if (delta < -other.half + 0.3) {
      if (b.speed < 0) {
        this.s = other.s + backExtent + other.half
        other.speed = 0
        if (b.speed < -0.85) this.strike(other.shape === 'scooter' ? 'scooter' : 'car', 0)
        else b.upright(0)
        return
      }
      other.s = Math.min(other.s, this.s - backExtent - other.half - 0.05)
      other.speed = Math.min(other.speed, b.speed)
    } else {
      const side = centre > 0 ? -1 : 1
      if (b instanceof Chassis) {
        const ahead = side * 1.42 * Math.sin(b.heading)
        const torso = side * (0.79 * Math.sin(b.heading) + 0.58 * Math.sin(b.lean))
        const space = Math.max(0.16, 0.16 - ahead, shoulder - torso)
        this.x = other.x + side * (other.width + space + 0.021)
        this.strike(other.shape === 'scooter' ? 'scooter' : 'car', b.speed, side)
      } else {
        this.x = other.x + side * (other.width + shoulder + 0.018)
        this.strike(other.shape === 'scooter' ? 'scooter' : 'car', b.speed * 0.51)
      }
    }
  }

  private cross(track: Crossing, old: number) {
    const dist = track.s - this.s
    const exit = track.s + crossingSetback + backExtent
    if (this.bike.speed < 0 && track.blocked && old >= exit && this.s < exit) {
      this.s = exit
      this.strike('barrier', 0)
      return
    }
    if (dist > railStop + 1 || dist < -4) return
    if (track.blocked && old <= track.s - railStop + 0.01 && dist < railStop) {
      this.s = track.s - railStop
      if (this.bike.speed > 1) this.strike('barrier', 0)
      else this.bike.upright(0)
    } else if (dist < 1.58 + frontExtent && dist > -1.58 - backExtent && track.spans(this.x)) {
      this.strike('train', 0)
      this.s = Math.max(0, track.s - railStop - 0.05)
      if (this.version >= safeRecoveryRules && !this.vacant(this.x, this.s)) this.recover()
    }
  }

  step(data: number, connected = false) {
    if (this.finished) return
    if (this.phase === 'ready') {
      if (!connected && !(data & (Brake | Header | Horn)) && !throttle(data) && !steering(data)) return
      this.phase = 'riding'
    }
    this.ticks++
    if (this.recovery) this.recovery--
    if (data & Horn) this.horn = this.ticks
    for (const track of this.crossings) track.setTime(this.ticks)
    const b = this.bike
    moveTraffic(this.traffic, this.crossings, this.ticks, this.x, this.s, b.speed)
    if (data & Recover && !this.recovery) {
      this.recover()
      return
    }
    const previous = this.s
    if (b instanceof Chassis) {
      const walk = b.speed === 0 && this.s > 0 && throttle(data) < 0 && !(data & Brake)
      if (this.version >= reverseRules && (b.speed < 0 || walk)) b.walkBack(data)
      else b.onRoad(data, this.x, this.s)
      this.x += b.across / hz
      this.s += b.forward / hz
      if (this.s < 0 && b.speed < 0) {
        this.s = 0
        b.upright(0)
      }
    } else {
      b.step(data, surfaceGrip(this.x, this.s))
      this.x += (b.speed * Math.sin(b.heading)) / hz
      this.s += (b.speed * Math.cos(b.heading)) / hz
    }
    this.edges()
    for (const other of this.traffic) {
      const delta = other.s - this.s
      if (delta > 5 || delta < -4 || Math.abs(this.x - other.x) > 2.75) continue
      this.encounter(other, delta)
    }
    this.edges()
    for (const track of this.crossings) this.cross(track, previous)
    this.topSpeed = Math.max(this.topSpeed, b.speed)
    this.liftDistance = b.pitch > 0.06 ? this.liftDistance + b.speed / hz : 0
    this.bestLift = Math.max(this.bestLift, this.liftDistance)
    if (this.s >= (this.sector + 1) * sectorLength) {
      this.splitTicks[this.sector++] = this.ticks
      if (this.s >= finishLine) {
        this.s = finishLine
        this.phase = 'finished'
      }
    }
  }
}

export type RideView = Readonly<
  Omit<NightRide, 'step' | 'reset' | 'bike' | 'traffic' | 'crossings' | 'splitTicks'>
> & {
  readonly bike: Readonly<Motorcycle | MotorcycleV4>
  readonly traffic: readonly Readonly<Vehicle>[]
  readonly crossings: readonly Readonly<Crossing>[]
  readonly splitTicks: readonly number[]
}
