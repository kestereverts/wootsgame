import { Brake, Header, steering, throttle } from './commands.ts'
import { hz } from './harvest.ts'
import { runningHeight, wetFriction } from './water.ts'

export const axleSpan = 1.45
export const frontRadius = 0.302,
  rearRadius = 0.318
export const g = 9.81,
  mass = 272,
  weight = mass * g
export const staticArm = 0.727,
  staticHeight = 0.656,
  staticLoad = (weight * staticArm) / axleSpan
export const yawInertia = 86,
  rollInertia = 43,
  pitchInertia = 244
export const tick = 1 / hz,
  dt = tick * 0.5
export const frontMass = 0.528 / (frontRadius * frontRadius),
  rearMass = 1.07 / (rearRadius * rearRadius)
const ratios = [15.14, 11.86, 9.96, 8.52, 7.53, 6.97]
const rpmPerMps = 30 / (Math.PI * rearRadius)
const frontStiffness = 15.8,
  rearStiffness = 17.4

export function clamp(n: number, limit: number) {
  return Math.max(-limit, Math.min(n, limit))
}
export function unit(n: number) {
  return Math.max(0, Math.min(1, n))
}
export function damp(rate: number, error: number, omega: number, damping: number) {
  return rate + dt * (omega * omega * error - 2 * omega * damping * rate)
}
export function remaining(limit: number, used: number) {
  return Math.sqrt(Math.max(0, limit * limit - used * used))
}
export function cornering(elastic: number, limit: number) {
  if (limit < 1) return 0
  const t = elastic / limit
  const q = t * t
  return elastic / Math.sqrt(Math.sqrt(1 + q * q))
}

// Solve the small-slip spring and rotational inertia together. An explicit
// spring overshoots near walking pace, where the slip denominator is small.
export function contactForce(
  tread: number,
  drive: number,
  inertia: number,
  v: number,
  load: number,
  limit: number,
) {
  const stiffness = (16 * load) / Math.max(1.7, v)
  const slip = tread - v + (dt * drive) / inertia
  return clamp((stiffness * slip) / (1 + dt * stiffness * (1 / inertia + 1 / mass)), limit)
}

export abstract class Chassis {
  speed = 0
  heading = 0
  lean = 0
  rollRate = 0
  steer = 0
  yawRate = 0
  rearTravel = 0
  frontTravel = 0
  pitch = 0
  pitchRate = 0
  fork = 0
  rear = 0
  frontLoad = staticLoad
  acceleration = 0
  lateral = 0
  braking = false
  grip = 0
  gear = 1
  rpm = 1450
  shift = 0
  tuck = 0
  sideSpeed = 0
  frontSpeed = 0
  rearSpeed = 0
  frontSide = 0
  rearSide = 0
  frontDrive = 0
  rearDrive = 0
  weightShift = 0
  protected forkRate = 0
  protected shockRate = 0
  protected gas = 0
  protected pressure = 0
  protected effort = 0
  protected steeringRate = 0
  protected drive = 0
  protected distance = 0

  get frontCompression() {
    return this.fork
  }

  reset() {
    this.upright(0)
    this.rearTravel = this.frontTravel = this.distance = 0
    this.shift = 0
    this.gear = 1
    this.rpm = 1450
  }

  upright(speed: number) {
    this.speed = this.frontSpeed = this.rearSpeed = speed
    this.frontLoad = staticLoad
    this.sideSpeed = this.lateral = this.acceleration = this.heading = this.yawRate = 0
    this.lean = this.rollRate = this.steer = this.steeringRate = this.effort = 0
    this.frontSide = this.rearSide = this.frontDrive = this.rearDrive = 0
    this.forkRate = this.shockRate = this.fork = this.rear = 0
    this.pitch = this.pitchRate = this.weightShift = this.tuck = 0
    this.drive = this.gas = this.pressure = this.grip = 0
    this.braking = false
  }

  scrape(normal: number) {
    const closing = Math.max(0, -this.across * normal)
    const tangent = Math.max(0, this.forward - 0.76 * closing - 0.015 * this.speed)
    const restitution = Math.min(1.34, 0.19 * closing)
    this.speed = tangent
    this.heading *= this.heading * normal > 0 ? 0.61 : 0.18
    this.sideSpeed = normal * restitution - tangent * Math.sin(this.heading)
    this.yawRate = normal * Math.min(0.34, 0.056 * closing)
    this.lean *= 0.61
    this.rollRate = normal * Math.min(1.42, 0.19 * closing)
    this.steer *= 0.31
    this.steeringRate = this.effort = 0
    this.rearSpeed = Math.min(this.rearSpeed, 1.08 * tangent)
    this.frontSpeed = Math.min(this.frontSpeed, 1.04 * tangent)
    this.forkRate += Math.min(0.62, 0.094 * closing)
    this.pitchRate = Math.min(0, this.pitchRate)
  }

  get rearLateral() {
    return this.sideSpeed - this.yawRate * (staticArm - 0.18 * this.weightShift)
  }
  get across() {
    return this.speed * Math.sin(this.heading) + this.rearLateral * Math.cos(this.heading)
  }
  get forward() {
    return this.speed * Math.cos(this.heading) - this.rearLateral * Math.sin(this.heading)
  }

  protected gearbox() {
    let ratio = ratios[this.gear - 1] ?? 1
    const coupling = (this.speed * 0.73 + this.rearSpeed * 0.27) * rpmPerMps
    if (this.shift) this.shift--
    else if (coupling * ratio > 9240 && this.gear < ratios.length) {
      this.gear++
      this.shift = 10
    } else if (coupling * ratio < 5440 && this.gear > 1) {
      this.gear--
      this.shift = 7
    }
    ratio = ratios[this.gear - 1] ?? 1
    this.rpm = Math.max(1450 + this.gas * 2950, coupling * ratio)
    const torque = 87.5 - 19 * ((this.rpm - 7260) / 3970) ** 2
    const limiter = unit((10200 - this.rpm) / 615)
    const engineBrake = (1 - this.gas) * Math.min(this.speed * 89, 76 + this.rpm * 0.026)
    this.drive =
      ((this.gas * limiter * torque * ratio * 0.938) / rearRadius - engineBrake) * (this.shift ? 0.113 : 1)
  }

  walkBack(data: number) {
    const drive = throttle(data)
    if (this.speed === 0) {
      const { heading, steer } = this
      this.upright(0)
      this.heading = heading
      this.steer = steer
      this.gear = 1
      this.shift = 0
      this.rpm = 1450
    }
    this.braking = !!(data & Brake) || drive >= 0
    const target = this.braking ? 0 : drive * 1.65
    const change = clamp(target - this.speed, (this.braking ? 6 : 2.4) * tick)
    this.speed += change
    this.acceleration = change * hz
    this.steer += clamp(steering(data) * 0.47 - this.steer, 1.88 * tick)
    const yaw = (this.speed * Math.tan(this.steer)) / axleSpan
    const heading = clamp(this.heading + yaw * tick, 0.58)
    this.yawRate = (heading - this.heading) * hz
    this.heading = heading
    this.sideSpeed = staticArm * this.yawRate
    this.rearSpeed = this.speed
    this.frontSpeed = this.speed / Math.cos(this.steer)
    this.frontTravel += this.frontSpeed * tick
    this.rearTravel += this.rearSpeed * tick
  }

  onRoad(data: number, x: number, s: number) {
    const frontX = x + axleSpan * Math.sin(this.heading)
    const frontS = s + axleSpan * Math.cos(this.heading)
    this.step(
      data,
      wetFriction(x, s, this.speed),
      wetFriction(frontX, frontS, this.speed),
      runningHeight(x, s),
      runningHeight(frontX, frontS),
    )
  }

  abstract step(data: number, muRear: number, muFront?: number, roadRear?: number, roadFront?: number): void
}

// Keep the rules 5–7 tyre and rider equations for recorded rides and speedruns through rules 13.
export class Motorcycle extends Chassis {
  step(data: number, muRear: number, muFront = muRear, roadRear = 0, roadFront = 0) {
    if (this.distance === 0 && this.frontSpeed === 0 && this.rearSpeed === 0 && this.speed > 0)
      this.frontSpeed = this.rearSpeed = this.speed
    const drive = throttle(data)
    const brake = data & Brake ? 1 : Math.max(0, -drive)
    this.braking = brake > 0
    this.gas += clamp((brake ? 0 : Math.max(0, drive)) - this.gas, tick * (brake ? 24 : 7.8))
    this.pressure += clamp(brake - this.pressure, tick * (brake ? 8.7 : 11))
    const lift = !!(data & Header) && drive > 0.42 && !brake
    this.weightShift += clamp(Number(lift) - this.weightShift, tick * (lift ? 3.9 : 4.7))
    this.tuck += (unit(this.speed / 38) * (1 - this.weightShift) - this.tuck) * tick * 3.1
    const turn = steering(data)
    this.effort += clamp(turn - this.effort, tick * 10.4)
    this.gearbox()
    for (let i = 0; i < 2; i++) this.integrate(muRear, muFront, roadRear, roadFront)
    this.distance += this.speed * tick
  }

  private integrate(muR: number, muF: number, roadR: number, roadF: number) {
    const u = this.speed
    const rearArm = staticArm - 0.18 * this.weightShift,
      frontArm = axleSpan - rearArm
    const height = staticHeight + 0.079 * this.weightShift - 0.023 * this.tuck
    const arm = rearArm * Math.cos(this.pitch) - (height - rearRadius) * Math.sin(this.pitch)
    const high = rearRadius + (height - rearRadius) * Math.cos(this.pitch) + rearArm * Math.sin(this.pitch)
    const contact = this.pitch <= 0
    const normalF = contact ? this.frontLoad : 0,
      normalR = weight - normalF
    const availableF = muF * normalF,
      availableR = muR * normalR
    const aerodynamic = (0.297 - 0.088 * this.tuck + 0.111 * this.pitch) * u * u
    const rollResistance = Math.min(43, 54 * u)
    const brake = this.pressure
    const weightBias = unit(0.57 + 0.303 * brake)
    const camber = Math.sin(this.lean)
    const desiredSide = Math.max(Math.abs(Math.tan(this.lean)), Math.abs(this.effort) * 0.38)
    const combined = Math.min(0.91, desiredSide / Math.min(muF, muR))
    const rearSupport = unit((Math.abs(Math.tan(this.lean) + 0.073 * this.rollRate) * 0.591) / muR)
    const brakeLimit = ((1 - rearSupport - arm / axleSpan) * axleSpan) / high
    const cornerBrake =
      brake * weight * Math.min(Math.sqrt(1 - combined * combined), Math.max(0.526, brakeLimit))
    const frontBrake = cornerBrake * weightBias
    const request = this.drive * (1 - brake) - cornerBrake * (1 - weightBias)
    const balance = (weight * arm) / high
    const reserve = unit((desiredSide + 0.057) / muF)
    const tipLimit =
      balance + (pitchInertia / high) * (2.86 - 3.1 * this.pitchRate - 9.91 * Math.max(0, this.pitch - 0.17))
    const driveLimit =
      this.weightShift > 0.55 ? tipLimit : balance * (1 - Math.max(reserve, this.pitch > 0 ? 0.37 : 0))
    const steerReserve = clamp(
      Math.max(Math.abs(this.rearSide), (desiredSide * weight * frontArm) / axleSpan),
      availableR,
    )
    const traction = remaining(availableR, steerReserve)
    const motor = Math.min(driveLimit, Math.max(-availableR * 1.011, Math.min(traction * 1.035, request)))
    const spareF = remaining(availableF, Math.min(availableF * 0.68, Math.abs(camber) * weight * 0.557))
    const spareR = remaining(availableR, Math.min(availableR * 0.73, Math.abs(camber) * weight * 0.555))
    const frontTorque = -Math.min(spareF * 1.008, frontBrake, (this.frontSpeed * frontMass) / dt)
    const rearTorque = Math.max(-spareR * 1.002, motor, (-this.rearSpeed * rearMass) / dt)
    const frontDrive = contactForce(this.frontSpeed, frontTorque, frontMass, u, normalF, availableF)
    const rearDrive = contactForce(this.rearSpeed, rearTorque, rearMass, u, normalR, availableR)
    this.frontDrive = frontDrive
    this.rearDrive = rearDrive
    this.frontSpeed = contact
      ? Math.max(0, this.frontSpeed + (dt * (frontTorque - frontDrive)) / frontMass)
      : Math.max(0, this.frontSpeed - 0.43 * dt)
    this.rearSpeed = Math.max(0, this.rearSpeed + (dt * (rearTorque - rearDrive)) / rearMass)
    const roadForce = frontDrive + rearDrive
    const torque = roadForce * high - weight * arm
    const oldRate = this.pitchRate
    this.pitchRate += dt * (torque / pitchInertia - 1.08 * this.pitchRate)
    this.pitch += dt * this.pitchRate
    if (this.pitch <= 0) {
      if (!contact) this.forkRate += Math.min(0.93, -oldRate * 0.49)
      this.pitch = this.pitchRate = 0
    }
    const transferred = weight * unit(-torque / (weight * axleSpan))
    this.frontLoad = this.pitch > 0 ? 0 : this.frontLoad + (transferred - this.frontLoad) * 0.205
    const load = this.frontLoad - staticLoad
    this.forkRate = damp(this.forkRate, load / 30500 + roadF - this.fork, 28, 0.694)
    this.shockRate = damp(this.shockRate, -load / 39000 + roadR - this.rear, 23, 0.71)
    this.fork = clamp(this.fork + this.forkRate * dt, 0.063)
    this.rear = clamp(this.rear + this.shockRate * dt, 0.047)

    const ridden = unit((u - 2.1) / 4.3)
    const balanceWeight = unit(normalF / (staticLoad * 0.44))
    const vf = this.sideSpeed + frontArm * this.yawRate
    const vr = this.sideSpeed - rearArm * this.yawRate
    const slipF = Math.atan2(vf, Math.max(3.2, u))
    const slipR = Math.atan2(-vr, Math.max(3.2, u))
    const mu = Math.min(muR, muF)
    const cornerF = remaining(availableF, frontDrive),
      cornerR = remaining(availableR, rearDrive)
    const lateralLimit = (cornerF + cornerR) / mass
    const maxBank = Math.min(0.637, Math.atan(0.854 * mu)) * (1 - 0.422 * brake)
    // The rider aims along the avenue when the bars are released. No lane
    // positions enter the controller. Opposite lock makes the initial roll.
    const aim = this.effort * (0.039 + 0.303 / (1 + 0.061 * u))
    const course = this.heading + Math.atan2(this.sideSpeed, Math.max(3.2, u))
    const error = aim - course
    const wanted =
      clamp(error * (1.4 + 0.186 * u) - 0.294 * this.lean - 0.057 * this.rollRate, maxBank) * balanceWeight
    const rate = clamp((wanted - this.lean) * 9.4, 2.26)
    const rollAcceleration = clamp((rate - this.rollRate) * 19.5, 17.4)
    const armTorque = mass * height
    const countersteer = (rollInertia * rollAcceleration) / armTorque
    const radius = (g * Math.tan(this.lean) - 0.35 * countersteer) / Math.max(20, u * u)
    const bound = Math.min((cornerF * axleSpan) / rearArm, (cornerR * axleSpan) / frontArm) / mass
    const yawTarget = clamp(radius * u, Math.min(0.92 * lateralLimit, 0.956 * bound) / Math.max(3.8, u))
    const rearRequest = (mass * yawTarget * u * frontArm) / axleSpan
    const trailSlip = (rearRequest / Math.max(165, normalR) - 0.93 * camber) / rearStiffness
    const demandYaw = yawTarget + 4.28 * (trailSlip - slipR)
    const riderMoment = yawInertia * 16.5 * (demandYaw - this.yawRate)
    const requestedForce =
      (riderMoment + rearArm * this.rearSide) / frontArm - frontDrive * Math.sin(this.steer)
    const lateralFront = clamp(requestedForce, 0.941 * cornerF)
    const normalized = lateralFront / Math.max(20, cornerF)
    const elastic = lateralFront / Math.sqrt(Math.sqrt(1 - normalized ** 4))
    const delta = slipF + (elastic / Math.max(100, normalF) - 0.87 * camber) / frontStiffness
    const low = clamp(1.11 * error, 0.491)
    const requestSteer = (delta * ridden + low * (1 - ridden)) * balanceWeight
    this.steeringRate = damp(this.steeringRate, requestSteer - this.steer, 83, 0.87)
    this.steer = clamp(this.steer + clamp(this.steeringRate, 1.88) * dt, 0.511)
    const sideF = cornering(normalF * (frontStiffness * (this.steer - slipF) + 0.87 * camber), cornerF)
    const sideR = cornering(normalR * (rearStiffness * slipR + 0.93 * camber), cornerR)
    this.frontSide += (sideF - this.frontSide) * unit((dt * (u + 1.5)) / 0.198)
    this.rearSide += (sideR - this.rearSide) * unit((dt * (u + 1.5)) / 0.247)
    this.frontSide = clamp(this.frontSide, cornerF)
    this.rearSide = clamp(this.rearSide, cornerR)
    const fyF = this.frontSide * Math.cos(this.steer) + frontDrive * Math.sin(this.steer)
    const side = fyF + this.rearSide
    const yawMoment = fyF * frontArm - this.rearSide * rearArm
    const kinYaw = (u * Math.tan(this.steer)) / axleSpan
    this.yawRate += ((yawMoment / yawInertia) * ridden + (kinYaw - this.yawRate) * 24 * (1 - ridden)) * dt
    this.sideSpeed +=
      dt *
      ((side / mass - u * this.yawRate) * ridden +
        (rearArm * this.yawRate - this.sideSpeed) * 24 * (1 - ridden))
    this.lateral = (side / mass) * ridden + u * this.yawRate * (1 - ridden)
    this.heading += dt * this.yawRate
    const rollMoment = armTorque * (g * camber - this.lateral * Math.cos(this.lean))
    const influence = ridden * balanceWeight
    const support = 43 * (Math.atan2(this.lateral, g) - this.lean) - 11 * this.rollRate
    const roll = 0.83 * rollAcceleration + 0.17 * clamp(rollMoment / rollInertia, 13.4)
    this.rollRate += dt * (roll * influence + support * (1 - influence) - 1.12 * this.rollRate)
    this.lean = clamp(this.lean + dt * this.rollRate, 0.752)
    const drag = aerodynamic + rollResistance + Math.sin(this.steer) * this.frontSide
    this.acceleration = Math.max(-u / dt, (roadForce - drag) / mass + this.yawRate * this.sideSpeed)
    this.speed = Math.max(0, u + this.acceleration * dt)
    if (this.speed < 0.085 && this.gas < 0.01) {
      this.speed = this.frontSpeed = this.rearSpeed = 0
      this.sideSpeed = this.yawRate = 0
    }
    this.grip = Math.max(
      Math.hypot(frontDrive, this.frontSide) / Math.max(1, availableF),
      Math.hypot(rearDrive, this.rearSide) / Math.max(1, availableR),
    )
    this.frontTravel += this.frontSpeed * dt
    this.rearTravel += this.rearSpeed * dt
  }
}
