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
import { BikeFootprint } from './bike-footprint.ts'
import { Brake, Header, Horn, Recover, steering, throttle } from './commands.ts'
import { Ducatij } from './ducatij.ts'
import { hz } from './harvest.ts'
import { Chassis, Motorcycle } from './motorcycle.ts'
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
const shoulder = 0.397
type Strike = 'car' | 'scooter' | 'kerb' | 'median' | 'train' | 'barrier'
type RidePhase = 'ready' | 'riding' | 'finished'

function occupies(s: number) {
  return divided(s + frontExtent) || divided(s - backExtent)
}

export class NightRide {
  readonly #shape = new BikeFootprint()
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
    if (this.bike instanceof Ducatij) this.#shape.update(this.bike)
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
    if (this.bike instanceof Ducatij && (this.bike.speed < 0 || (!normal && !speed))) this.bike.halt()
    else if (this.bike.speed < 0) this.bike.upright(0)
    else if (normal && this.bike instanceof Chassis) this.bike.scrape(normal)
    else this.bike.upright(speed)
    if (this.bike instanceof Ducatij) this.#shape.update(this.bike)
    this.liftDistance = 0
  }

  private edges() {
    if (this.bike instanceof Chassis) {
      const b = this.bike
      const side = this.x >= 0 ? 1 : -1
      const rear = this.x * side
      const current = b instanceof Ducatij
      let outside: number, inside: number
      if (current) {
        outside = rear + this.#shape.reach(side) - kerb
        inside = rear < halfMedian + 2 ? halfMedian + this.#shape.median(this.s, side) - rear : 0
      } else {
        const front = rear + 1.45 * side * Math.sin(b.heading)
        const torso = rear + side * (0.79 * Math.sin(b.heading) + 0.58 * Math.sin(b.lean))
        outside = Math.max(rear + shoulder, front + 0.16, torso + shoulder) - kerb
        inside = halfMedian - Math.min(rear - shoulder, front - 0.16, torso - shoulder)
      }
      if (outside > 0) {
        this.x -= side * (outside + 0.014)
        this.strike('kerb', b.speed, -side)
      } else if (inside > 0 && (current || occupies(this.s))) {
        if (
          (current ? b.forward : b.speed) < 0 &&
          rear < halfMedian &&
          !divided(this.s) &&
          junctionOffset(this.s) < 0
        ) {
          this.s =
            Math.floor(this.s / block) * block +
            block * 0.5 -
            junctionHalf +
            (current ? this.#shape.back : backExtent) +
            0.01
          this.strike('median', 0)
        } else if (rear < halfMedian && !divided(this.s) && junctionOffset(this.s) > 0) {
          this.s =
            Math.floor(this.s / block) * block +
            block * 0.5 +
            junctionHalf -
            (current ? this.#shape.front : frontExtent) -
            0.01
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
    const shape = b instanceof Ducatij ? this.#shape : null
    const aheadExtent = shape?.front ?? frontExtent
    const behind = shape?.back ?? backExtent
    const same = other.direction === 1
    const ahead = delta > 0
    const lateral = other.x - this.x
    const centre = lateral - 0.79 * Math.sin(b.heading) - 0.58 * Math.sin(b.lean)
    const gap = Math.abs(centre) - other.width
    if (delta < -other.half - behind || delta > other.half + aheadExtent) {
      if (
        same &&
        delta < -other.half - behind &&
        delta + (b.speed * Math.cos(b.heading) - other.speed) / hz >= -other.half - behind &&
        gap > shoulder &&
        gap < 1.17
      )
        this.passes++
      return
    }
    if (shape) {
      if (!shape.overlaps(lateral, delta, other.width, other.half)) return
    } else if (
      gap >= shoulder &&
      Math.abs(lateral) >= other.width + 0.16 &&
      Math.abs(lateral - 1.42 * Math.sin(b.heading)) >= other.width + 0.16
    )
      return
    if (!same || (shape && shape.cos < 0.5)) {
      this.strike(other.shape === 'scooter' ? 'scooter' : 'car', 0)
      this.recover()
      return
    }
    const distance = other.half + aheadExtent
    if (ahead && delta > distance - 0.52) {
      this.s = other.s - distance - 0.02
      const closing = b.speed - other.speed
      if (closing > 0.85) this.strike(other.shape === 'scooter' ? 'scooter' : 'car', other.speed * 0.71)
      else b.speed = Math.min(b.speed, other.speed)
    } else if (delta < -other.half + 0.3) {
      if (b.speed < 0) {
        this.s = other.s + behind + other.half
        other.speed = 0
        if (b.speed < -0.85) this.strike(other.shape === 'scooter' ? 'scooter' : 'car', 0)
        else if (b instanceof Ducatij) {
          b.halt()
          this.#shape.update(b)
        } else b.upright(0)
        return
      }
      other.s = Math.min(other.s, this.s - behind - other.half - 0.05)
      other.speed = Math.min(other.speed, b.speed)
    } else {
      const side = centre > 0 ? -1 : 1
      if (b instanceof Chassis) {
        const ahead = side * 1.42 * Math.sin(b.heading)
        const torso = side * (0.79 * Math.sin(b.heading) + 0.58 * Math.sin(b.lean))
        const space = shape ? shape.reach(-side) : Math.max(0.16, 0.16 - ahead, shoulder - torso)
        this.x = other.x + side * (other.width + space + 0.021)
        this.strike(other.shape === 'scooter' ? 'scooter' : 'car', b.speed, side)
      } else {
        this.x = other.x + side * (other.width + shoulder + 0.018)
        this.strike(other.shape === 'scooter' ? 'scooter' : 'car', b.speed * 0.51)
      }
    }
  }

  private cross(track: Crossing, old: number, oldFront: number, oldBack: number) {
    const dist = track.s - this.s
    const current = this.bike instanceof Ducatij
    const front = current ? this.#shape.front : frontExtent
    const back = current ? this.#shape.back : backExtent
    const exit = track.s + crossingSetback + back
    const stop = crossingSetback + front
    // The front tyre can sweep through a boom even if the rear axle moves away.
    const fromExit = current
      ? old >= track.s + crossingSetback + oldBack - 1e-6
      : this.bike.speed < 0 && old >= exit
    if (fromExit && track.blocked && this.s < exit) {
      this.strike('barrier', 0)
      this.s = current ? track.s + crossingSetback + this.#shape.back : exit
      return
    }
    if (dist > stop + 1 || dist < -4) return
    if (track.blocked && old <= track.s - (crossingSetback + oldFront) + 0.01 && dist < stop) {
      if (this.bike.speed > 1) this.strike('barrier', 0)
      else if (this.bike instanceof Ducatij) {
        this.bike.halt()
        this.#shape.update(this.bike)
      } else this.bike.upright(0)
      this.s = current ? track.s - (crossingSetback + this.#shape.front) : track.s - stop
    } else if (dist < 1.58 + front && dist > -1.58 - back && track.spans(this.x)) {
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
    const forwardSpeed = b instanceof Ducatij ? Math.max(0, b.forward) : b.speed
    moveTraffic(this.traffic, this.crossings, this.ticks, this.x, this.s, forwardSpeed)
    if (data & Recover && !this.recovery) {
      this.recover()
      return
    }
    const previous = this.s
    let oldFront = frontExtent,
      oldBack = backExtent
    if (b instanceof Ducatij) {
      for (const track of this.crossings) {
        if (!track.blocked || Math.abs(track.s - previous) > 10) continue
        this.#shape.update(b)
        oldFront = this.#shape.front
        oldBack = this.#shape.back
        break
      }
    }
    if (b instanceof Chassis) {
      const walk =
        b.speed === 0 &&
        throttle(data) < 0 &&
        !(data & Brake) &&
        (this.s > 0 || (b instanceof Ducatij && Math.cos(b.heading) < 0))
      if (this.version >= reverseRules && (b.speed < 0 || walk)) b.walkBack(data)
      else b.onRoad(data, this.x, this.s)
      this.x += b.across / hz
      this.s += b.forward / hz
      if (this.s < 0 && (b.speed < 0 || b instanceof Ducatij)) {
        this.s = 0
        if (b instanceof Ducatij) b.halt()
        else b.upright(0)
      }
      if (b instanceof Ducatij) this.#shape.update(b)
    } else {
      b.step(data, surfaceGrip(this.x, this.s))
      this.x += (b.speed * Math.sin(b.heading)) / hz
      this.s += (b.speed * Math.cos(b.heading)) / hz
    }
    this.edges()
    const rearRange = this.version === nightRules ? -5 : -4
    for (const other of this.traffic) {
      const delta = other.s - this.s
      if (delta > 5 || delta < rearRange || Math.abs(this.x - other.x) > 2.75) continue
      this.encounter(other, delta)
    }
    this.edges()
    for (const track of this.crossings) this.cross(track, previous, oldFront, oldBack)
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
