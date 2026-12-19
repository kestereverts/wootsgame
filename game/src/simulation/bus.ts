import {
  approachRules,
  avenueParking,
  beyondApproach,
  entries,
  originalCoach,
  stationCoach,
} from './approaches.ts'
import {
  advance,
  angle,
  boardingEdge,
  halfWidth,
  halt,
  motion,
  rollAngle,
  suspension,
} from './articulation.ts'
import { Brake, Header, Horn, Pipe, Recover, steering, throttle } from './commands.ts'
import { hz } from './harvest.ts'
import { doorZ, frontDoor, Passengers, rearDoor } from './passengers.ts'
import {
  bay,
  elevation,
  halfRoad,
  pointAt,
  type RoadPoint,
  roadDistance,
  roadLength,
  route,
  stopBox,
  stops,
} from './streets.ts'

export const doorTime = 96,
  lowerTime = 144,
  riseTime = 180
export const drivingLine = route(false)
export const trafficLength = roadLength(drivingLine)
export const signalZ = -15
export const signalState = (ticks: number) => {
  const t = ticks % (hz * 22)
  return t < hz * 14 ? 'green' : t < hz * 17 ? 'amber' : 'red'
}

export const originalRouteRules = 2,
  routeRules = 3
type Service =
  | 'driving'
  | 'stopping'
  | 'lowering'
  | 'lowered'
  | 'opening'
  | 'boarding'
  | 'closing'
  | 'rising'
  | 'finished'
export const serviceSpeed = 2,
  maximumDoorAngle = 0.35,
  minimumGap = -0.06,
  maximumGap = stopBox.width - halfWidth
const closeGap = 1.2,
  endMargin = 1.5
export const firstLanding = stopBox.start - endMargin - doorZ(frontDoor)
export const firstRearLanding = stopBox.start - endMargin - doorZ(rearDoor)

function originalSill(
  x: number,
  z: number,
  heading: number,
  target: RoadPoint,
  forward: number,
  edge: number,
) {
  const dy = angle(heading - target.h)
  if (Math.abs(dy) > 0.19) return false
  const dx = x - target.x,
    dz = z - target.z
  const c = Math.cos(target.h),
    s = Math.sin(target.h)
  const gap = -dx * c - dz * s - edge * Math.cos(dy) - forward * Math.sin(dy)
  const along = dx * s - dz * c + forward * Math.cos(dy) - edge * Math.sin(dy)
  const spread = 0.6 * Math.abs(Math.sin(dy))
  return gap - spread >= 0.012 && gap + spread <= 0.56 && Math.abs(along - 3) + 0.6 * Math.cos(dy) <= 11
}

function originalDoors(x: number, z: number, h: number, tail: number, kerb: RoadPoint, kneel: number) {
  const edge = boardingEdge(kneel)
  return (
    (originalSill(x, z, h, kerb, 9, edge) ? frontDoor : 0) |
    (originalSill(x, z, tail, kerb, -3, edge) ? rearDoor : 0)
  )
}

// Use the centreline at each entrance against the painted box. Body roll changes the step,
// never which doors the driver lined up. A kerb touch is a valid stop.
function doorGap(distance: number, along: number, yaw: number, station: number) {
  if (Math.abs(yaw) > maximumDoorAngle) return Infinity
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const lateral = distance - station * s
  const landing = along + station * c - halfWidth * s
  const gap = lateral - halfWidth * c
  if (
    lateral > halfWidth + maximumGap ||
    gap < minimumGap ||
    landing < stopBox.start - endMargin ||
    landing > stopBox.end + endMargin
  )
    return Infinity
  return Math.max(0, gap)
}

export function alignedDoors(
  x: number,
  z: number,
  h: number,
  tail: number,
  kerb: RoadPoint,
  kneel = 0,
  version = routeRules,
  gaps?: { front: number; rear: number },
) {
  if (version === originalRouteRules) return originalDoors(x, z, h, tail, kerb, kneel)
  const c = Math.cos(kerb.h),
    s = Math.sin(kerb.h)
  const distance = (kerb.x - x) * c + (kerb.z - z) * s
  const along = (x - kerb.x) * s - (z - kerb.z) * c
  const front = doorGap(distance, along, angle(h - kerb.h), doorZ(frontDoor))
  const rear = doorGap(distance, along, angle(tail - kerb.h), doorZ(rearDoor))
  if (gaps) {
    gaps.front = front
    gaps.rear = rear
  }
  const close = (front <= closeGap ? frontDoor : 0) | (rear <= closeGap ? rearDoor : 0)
  if (close) return close
  if (front === Infinity && rear === Infinity) return 0
  return front <= rear ? frontDoor : rearDoor
}

type Obstruction =
  | 'redLight'
  | 'jointLimit'
  | 'parkedCoach'
  | 'parkedCar'
  | 'trafficHit'
  | 'roadEnd'
  | 'frontLeft'
  | 'frontRight'
  | 'rearLeft'
  | 'rearRight'

function boundary(
  x: number,
  z: number,
  h: number,
  extent: number,
  revised: boolean,
): Obstruction | undefined {
  const c = Math.cos(h),
    s = Math.sin(h)
  for (let sign = -1; sign <= 1; sign += 2) {
    for (let i = 0; i <= 6; i++) {
      const d = (i * extent) / 6
      const px = x + d * s + sign * halfWidth * c,
        pz = z - d * c + sign * halfWidth * s
      if (px > 695.6 || (pz > 163 && px < 10)) return 'roadEnd'
      const overhang = extent < 0 && i > 4 ? 0.3 : 0
      const distance = roadDistance(px, pz)
      if (
        revised ? beyondApproach(px, pz, distance, overhang) : distance > halfRoad + bay(px, pz) + overhang
      ) {
        if (extent > 0) return sign < 0 ? 'frontLeft' : 'frontRight'
        return sign < 0 ? 'rearLeft' : 'rearRight'
      }
    }
  }
  return undefined
}

function overlaps(x: number, z: number, h: number, d: number, other: RoadPoint, half: number, w: number) {
  const a = d * 0.5
  const dx = x + a * Math.sin(h) - other.x,
    dz = z - a * Math.cos(h) - other.z
  const sin = Math.abs(Math.sin(h - other.h)),
    cos = Math.abs(Math.cos(h - other.h))
  return (
    Math.abs(dx * Math.cos(h) + dz * Math.sin(h)) < halfWidth + w * cos + half * sin &&
    Math.abs(dx * Math.sin(h) - dz * Math.cos(h)) < Math.abs(a) + half * cos + w * sin &&
    Math.abs(dx * Math.cos(other.h) + dz * Math.sin(other.h)) < w + halfWidth * cos + Math.abs(a) * sin &&
    Math.abs(dx * Math.sin(other.h) - dz * Math.cos(other.h)) < half + Math.abs(a) * cos + halfWidth * sin
  )
}

function traffic() {
  // An oncoming bus on the bridge, with staggered cars on the other stretches.
  return [796, 211, 444, 616, 1082, 1438, 1684, 1890].map((s, i) => ({
    x: 0,
    z: 0,
    s,
    h: 0,
    origin: s,
    rate: 9.6,
    speed: 9.6,
    half: i && i !== 5 ? 2.16 : 5.7,
    width: i && i !== 5 ? 0.92 : 1.26,
  }))
}

export class Bus {
  readonly body = motion()
  readonly passengers = new Passengers()
  readonly traffic = traffic()
  readonly splitTicks = [0, 0, 0, 0]
  private readonly input = { drive: 0, turn: 0, brake: false }
  private readonly road = { x: 0, z: 0, h: 0, s: 0 }
  private readonly checkpoint = { x: 0, z: 0, h: 0, s: 0 }
  private readonly candidate = { x: 0, z: 0, h: 0, s: 0 }
  openQueued = false
  missed = false
  closeQueued = false
  private served = false
  private stoppingRequest = 0
  private readonly gaps = { front: 0, rear: 0 }
  private counter = 0
  version = routeRules
  service: Service = 'driving'
  ticks = 0
  x = 0
  z = 0
  travel = 0
  stepHeight = 0
  side = 0
  along = 0
  stop = 0
  kneel = 0
  door = 0
  doors = 0
  aligned = 0
  eligible = 0
  impact = 0
  recoveries = 0
  refused = 0
  horn = 0
  reply = 0
  obstruction: Obstruction | undefined

  get redLight() {
    return this.obstruction === 'redLight'
  }

  get collisionTick() {
    return this.redLight || this.obstruction === 'jointLimit' ? 0 : this.impact
  }

  constructor() {
    this.reset()
  }

  get target() {
    return stops[this.stop] ?? stops[3]
  }
  get revisedStops() {
    return this.version === approachRules
  }
  get coach() {
    return this.revisedStops ? stationCoach : originalCoach
  }
  get finished() {
    return this.service === 'finished'
  }

  reset(version = routeRules) {
    this.version = version
    this.gaps.front = this.gaps.rear = this.stoppingRequest = 0
    Object.assign(this.body, motion())
    this.road.x = this.road.z = this.road.s = this.road.h = 0
    this.input.brake = false
    this.input.drive = this.input.turn = 0
    this.passengers.reset()
    this.splitTicks.fill(0)
    this.openQueued = this.closeQueued = this.served = this.missed = false
    this.obstruction = undefined
    this.counter = this.ticks = this.travel = this.stop = this.kneel = this.door = this.doors = 0
    this.impact = this.recoveries = this.refused = this.horn = this.reply = 0
    this.service = 'driving'
    const start = this.revisedStops ? entries[0] : stops[0]
    this.x = start.x
    this.z = start.z
    Object.assign(this.checkpoint, start)
    Object.assign(this.candidate, start)
    for (const car of this.traffic) {
      car.speed = car.rate
      pointAt(drivingLine, car.origin, -2.85, car)
    }
    this.checkDoors()
  }

  private checkDoors() {
    const target = this.target
    const dx = this.x - target.x,
      dz = this.z - target.z
    const c = Math.cos(target.h),
      s = Math.sin(target.h)
    this.along = dx * s - dz * c
    this.side = dx * c + dz * s
    this.aligned = 0
    if (Math.abs(this.along) < 23 && Math.abs(this.side) < 14) {
      this.aligned = alignedDoors(
        this.x,
        this.z,
        this.body.h,
        this.body.tail,
        target.kerb,
        this.kneel,
        this.version,
        this.gaps,
      )
    }
    const lastLanding = this.version === originalRouteRules ? 14 : stopBox.end + endMargin - doorZ(rearDoor)
    if (Math.abs(this.side) < 14 && Math.abs(this.along) < 32)
      this.missed = !this.aligned && this.along > lastLanding
    this.stepHeight = Math.round(
      (0.32 - 2 * halfWidth * Math.sin(this.kneel * rollAngle) - target.height) * 1000,
    )
    this.eligible = this.stepHeight >= 60 && this.stepHeight <= 150 ? this.aligned : 0
  }

  private blocked(
    x: number,
    z: number,
    h: number,
    tail: number,
    obstacle: RoadPoint,
    half: number,
    w: number,
  ) {
    return (
      Math.abs(x - obstacle.x) < 19 &&
      Math.abs(z - obstacle.z) < 19 &&
      (overlaps(x, z, h, 10.45, obstacle, half, w) || overlaps(x, z, tail, -7.55, obstacle, half, w))
    )
  }

  private streetContact(x: number, z: number, h: number, tail: number): Obstruction | undefined {
    const revised = this.revisedStops
    const hit = boundary(x, z, h, 10.45, revised) ?? boundary(x, z, tail, -7.55, revised)
    if (hit) return hit
    const coach = this.coach
    if (this.blocked(x, z, h, tail, coach, coach.half, coach.width)) return 'parkedCoach'
    if (revised && Math.abs(x - 535) < 25 && Math.abs(z + 82) < 62) {
      for (const car of avenueParking)
        if (this.blocked(x, z, h, tail, car, car.half, car.width)) return 'parkedCar'
    }
    return undefined
  }

  private trafficStep() {
    const b = this.body
    for (const car of this.traffic) {
      let free = Infinity
      const gap = car.z - signalZ - 8 - car.half
      if (Math.abs(car.x - 535) < 10 && gap >= 0 && gap < 48) {
        const phase = signalState(this.ticks)
        if (phase === 'red' || (phase === 'amber' && gap > (car.speed * car.speed) / 7.8)) free = gap
      }
      for (const leader of this.traffic) {
        if (leader !== car)
          free = Math.min(
            free,
            ((car.s - leader.s + trafficLength) % trafficLength) - leader.half - car.half - 3.5,
          )
      }
      const target = Math.min(car.rate, Math.sqrt(Math.max(0, 6.45 * free)))
      const speed = Math.max(
        0,
        Math.min(free * hz, car.speed + 1.86 / hz, Math.max(target, car.speed - 4 / hz)),
      )
      const next = car.s - speed / hz
      pointAt(drivingLine, next < 0 ? trafficLength + next : next, -2.85, this.road)
      if (this.blocked(this.x, this.z, b.h, b.tail, this.road, car.half + 2, car.width + 0.15)) {
        car.speed = 0
        continue
      }
      Object.assign(car, this.road)
      car.speed = speed
      if (
        !this.horn &&
        car.half > 5 &&
        car.x > 82 &&
        car.x < 346 &&
        car.z < -245 &&
        Math.hypot(car.x - this.x, car.z - this.z) < 27
      )
        this.horn = this.ticks
    }
  }

  private drive(data: number) {
    const b = this.body
    this.input.drive = this.stop || this.revisedStops ? throttle(data) : 0
    this.input.turn = steering(data)
    this.input.brake = !!(data & Brake)
    const c = Math.cos(b.h),
      s = Math.sin(b.h)
    const grade = (elevation(this.x + s * 3, this.z - c * 3) - elevation(this.x - s * 3, this.z + c * 3)) / 6
    const p = advance(b, this.input, 1 / hz, grade)
    if (!p.forward && !p.right) return
    const x = this.x + p.forward * s + p.right * c,
      z = this.z - p.forward * c + p.right * s
    const nose = z - 10.45 * Math.cos(p.h)
    const red =
      signalState(this.ticks) === 'red' &&
      Math.abs(x - 535) < 9 &&
      this.z - 10.45 * c <= signalZ &&
      nose > signalZ
    let hit: Obstruction | undefined
    if (red) hit = 'redLight'
    else if (Math.abs(angle(p.h - p.tail)) > 0.84) hit = 'jointLimit'
    else hit = this.streetContact(x, z, p.h, p.tail)
    if (!hit)
      for (const car of this.traffic) {
        if (this.blocked(x, z, p.h, p.tail, car, car.half, car.width)) {
          hit = 'trafficHit'
          break
        }
      }
    if (hit) {
      halt(b)
      this.impact = this.ticks
      this.obstruction = hit
      return
    }
    this.x = x
    this.z = z
    b.h = p.h
    b.tail = p.tail
    this.travel += b.speed / hz
    const d = Math.hypot(this.x - this.candidate.x, this.z - this.candidate.z)
    if (!this.missed && d > 18 && b.speed > 0 && Math.abs(angle(b.tail - b.h)) < 0.17) {
      roadDistance(this.x, this.z, this.road)
      if (
        Math.abs(angle(this.road.h - b.h)) < 0.4 &&
        Math.hypot(this.target.x - x, this.target.z - z) > 34 &&
        Math.hypot(this.coach.x - x, this.coach.z - z) > 18
      ) {
        Object.assign(this.checkpoint, this.candidate)
        Object.assign(this.candidate, this.road)
        this.candidate.x += 2.65 * Math.cos(this.road.h)
        this.candidate.z += 2.65 * Math.sin(this.road.h)
      }
    }
  }

  private recover() {
    const b = this.body
    halt(b)
    b.steer = b.roll = b.rearRoll = b.pitch = b.rollRate = b.rearRollRate = b.pitchRate = 0
    const entry = this.revisedStops && (!this.stop || this.missed) ? entries[this.stop] : undefined
    const p = entry ?? this.checkpoint
    let fallback = this.stop === 0 && !entry
    if (this.missed && this.stop && !entry) {
      const h = this.target.h
      p.h = h
      p.x = this.target.x - 25 * Math.sin(h) - 0.45 * Math.cos(h)
      p.z = this.target.z + 25 * Math.cos(h) - 0.45 * Math.sin(h)
    }
    if (this.streetContact(p.x, p.z, p.h, p.h)) fallback = true
    for (const car of this.traffic)
      if (this.blocked(p.x, p.z, p.h, p.h, car, car.half, car.width)) fallback = true
    const safe = fallback ? (stops[Math.max(0, this.stop - 1)] ?? stops[0]) : p
    if (entry) Object.assign(this.checkpoint, safe)
    this.x = safe.x
    this.z = safe.z
    b.tail = b.h = safe.h
    this.impact = 0
    this.obstruction = undefined
    this.missed = false
    Object.assign(this.candidate, safe)
    this.recoveries++
    this.checkDoors()
  }

  private serve(request: number) {
    const open = !!(request & Header)
    const lower = !!(request & Pipe)
    const assist = this.version !== originalRouteRules
    const b = this.body
    halt(b)
    b.braking = true
    b.throttle = false
    if (!this.aligned) {
      this.refused = this.ticks
    } else if (this.target.height <= 0.18 && (lower || (assist && !this.eligible))) {
      this.openQueued = open
      this.service = 'lowering'
      this.counter = 0
    } else if (open && (!lower || assist)) {
      this.begin()
    } else this.refused = this.ticks
  }

  private finishStop(request: number) {
    if (this.stoppingRequest & request & Header) this.closeQueued = true
    this.stoppingRequest |= request
    this.drive(Brake)
    this.checkDoors()
    if (this.body.speed) return
    this.service = 'driving'
    if (!this.aligned) this.closeQueued = false
    this.serve(this.stoppingRequest)
    this.stoppingRequest = 0
  }

  private begin() {
    this.counter = 0
    this.openQueued = false
    this.checkDoors()
    if (!this.eligible) {
      this.refused = this.ticks
      return
    }
    this.doors = this.eligible
    this.service = 'opening'
    this.passengers.queue(
      this.stop,
      this.doors,
      this.ticks,
      doorTime,
      this.stepHeight <= 120 ? 60 : 84,
      this.along,
      this.body.h - this.target.h,
      this.body.tail - this.target.h,
      this.kneel,
      this.gaps.front,
      this.gaps.rear,
    )
  }

  private depart() {
    this.splitTicks[this.stop] = this.ticks
    Object.assign(this.candidate, this.target)
    Object.assign(this.checkpoint, this.target)
    this.missed = false
    this.stop++
    this.doors = 0
    this.service = 'driving'
    this.served = this.closeQueued = false
    this.checkDoors()
  }

  step(data: number, connected = false) {
    if (this.finished || (!connected && !this.ticks && !(data & ~Recover))) return
    this.ticks++
    if (data & Horn) this.reply = this.ticks
    this.trafficStep()
    const b = this.body,
      e = !!(data & Header),
      q = !!(data & Pipe),
      request = data & (Header | Pipe)
    if (this.service !== 'driving' && this.service !== 'stopping') suspension(b, 1 / hz)
    switch (this.service) {
      case 'driving':
        if (data & Recover) {
          this.recover()
          return
        }
        if (request && this.aligned && !b.speed) {
          this.serve(request)
        } else if (
          request &&
          this.aligned &&
          this.version !== originalRouteRules &&
          Math.abs(b.speed) <= serviceSpeed &&
          (data & Brake || b.speed * throttle(data) <= 0)
        ) {
          this.service = 'stopping'
          this.finishStop(request)
        } else {
          this.drive(data)
          this.checkDoors()
          if (e || q) this.refused = this.ticks
        }
        break
      case 'stopping':
        this.finishStop(request)
        break
      case 'lowering':
        if (this.version !== originalRouteRules && e && this.openQueued) this.closeQueued = true
        this.openQueued ||= e
        this.kneel = ++this.counter / lowerTime
        this.checkDoors()
        if (this.counter === lowerTime) {
          this.service = 'lowered'
          if (this.openQueued) this.begin()
        }
        break
      case 'lowered':
        if (q) {
          this.counter = 0
          this.service = 'rising'
        } else if (e) this.begin()
        break
      case 'opening':
        this.closeQueued ||= e
        this.door = ++this.counter / doorTime
        if (this.counter === doorTime) {
          this.service = 'boarding'
        }
        break
      case 'boarding':
        this.closeQueued ||= e
        this.passengers.cross(this.stop, this.ticks)
        if (!this.passengers.remaining) {
          if (this.stop === 3) {
            this.splitTicks[this.stop] = this.ticks
            this.service = 'finished'
          } else if (this.closeQueued) {
            this.counter = 0
            this.service = 'closing'
          }
        }
        break
      case 'closing':
        this.door = 1 - ++this.counter / doorTime
        if (this.counter === doorTime) {
          this.served = true
          if (this.kneel) {
            this.counter = 0
            this.service = 'rising'
          } else this.depart()
        }
        break
      case 'rising':
        this.kneel = 1 - ++this.counter / riseTime
        this.checkDoors()
        if (this.counter === riseTime) {
          if (this.served) this.depart()
          else this.service = 'driving'
        }
        break
    }
  }
}
export type BusView = Readonly<Bus>

const automatic = [
  { rpmPerSpeed: 391, slip: 0.56 },
  { rpmPerSpeed: 202, slip: 0.29 },
  { rpmPerSpeed: 139, slip: 0.21 },
  { rpmPerSpeed: 103, slip: 0.09 },
] as const
const reverse = { rpmPerSpeed: 327, slip: 0.56 }

export function automaticGear(run: BusView) {
  const speed = run.body.speed
  if (speed < 0) return -1
  if (speed < 4.3) return 1
  if (speed < 8.6) return 2
  return speed < 12.9 ? 3 : 4
}

export function revs(run: BusView) {
  const b = run.body
  const gear = automatic[automaticGear(run) - 1] ?? reverse
  const coupled = Math.abs(b.speed) * gear.rpmPerSpeed
  const converter = b.throttle ? Math.max(0, 1950 - coupled) * gear.slip : 0
  return Math.max(710, coupled + converter)
}
