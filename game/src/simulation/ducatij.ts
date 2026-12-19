import { Brake, Header, steering, throttle } from './commands.ts'
import {
  axleSpan,
  Chassis,
  clamp,
  contactForce,
  cornering,
  damp,
  dt,
  frontMass,
  g,
  mass,
  pitchInertia,
  rearMass,
  rearRadius,
  remaining,
  rollInertia,
  staticArm,
  staticHeight,
  staticLoad,
  tick,
  unit,
  weight,
  yawInertia,
} from './motorcycle.ts'

const forkSlope = 0.414
const frontStiffness = 11.6,
  rearStiffness = 12.4

function smooth(t: number) {
  const u = unit(t)
  return u * u * (3 - 2 * u)
}

// Invert the saturating tyre curve only in the controllable part of the contact patch.
function elasticForce(request: number, capacity: number) {
  if (capacity < 1) return 0
  const use = clamp(request / capacity, 0.955)
  return (use * capacity) / Math.sqrt(Math.sqrt(1 - use ** 4))
}

export class Ducatij extends Chassis {
  private frontSlip = 0
  private rearSlip = 0

  override upright(speed: number) {
    super.upright(speed)
    this.frontSlip = this.rearSlip = 0
  }

  override scrape(normal: number) {
    super.scrape(normal)
    this.frontSlip = this.rearSlip = 0
  }

  override walkBack(data: number) {
    const fork = this.fork,
      rear = this.rear,
      forkRate = this.forkRate,
      shockRate = this.shockRate
    super.walkBack(data)
    this.fork = fork
    this.rear = rear
    this.forkRate = forkRate
    this.shockRate = shockRate
    this.suspend(0, 0)
    this.suspend(0, 0)
  }

  step(data: number, muRear: number, muFront = muRear, roadRear = 0, roadFront = 0) {
    if (!this.distance && !this.frontSpeed && !this.rearSpeed && this.speed > 0)
      this.frontSpeed = this.rearSpeed = this.speed
    const drive = throttle(data)
    const brake = data & Brake ? 1 : Math.max(0, -drive)
    this.braking = brake > 0
    this.gas += clamp((brake ? 0 : Math.max(0, drive)) - this.gas, tick * (brake ? 30 : 8))
    this.pressure += clamp(brake - this.pressure, tick * (brake > this.pressure ? 5.4 : 12))
    const lift = !!(data & Header) && drive > 0.42 && !brake
    this.weightShift += clamp(Number(lift) - this.weightShift, tick * (lift ? 3.9 : 4.7))
    this.tuck += (unit(this.speed / 38) * (1 - this.weightShift) - this.tuck) * tick * 3.1
    const turn = steering(data)
    if (turn * this.effort <= 0) this.effort = 0
    this.effort = clamp(turn, Math.abs(this.effort) + 1.55 * tick)
    const intent = (0.09 * turn + 0.91 * this.effort) * (0.57 + 0.43 * Math.abs(turn))
    this.gearbox()
    for (let i = 0; i < 2; i++) this.advance(intent, lift, muRear, muFront, roadRear, roadFront)
    this.distance += this.speed * tick
  }

  private suspend(roadR: number, roadF: number) {
    const load = this.frontLoad - staticLoad
    const travel = unit(this.speed / 2)
    // The contact force along the inclined sliders adds dive under front braking.
    const front = (load - forkSlope * this.frontDrive) / 24700 + roadF * travel
    const rear = (-load - 0.18 * this.rearDrive) / 36000 + roadR * travel
    this.forkRate = damp(this.forkRate, front - this.fork, 18.5, this.forkRate > 0 ? 0.73 : 0.93)
    this.shockRate = damp(this.shockRate, rear - this.rear, 20, 0.82)
    this.fork = Math.max(-0.035, Math.min(0.081, this.fork + this.forkRate * dt))
    this.rear = Math.max(-0.033, Math.min(0.052, this.rear + this.shockRate * dt))
  }

  private advance(input: number, lift: boolean, muR: number, muF: number, roadR: number, roadF: number) {
    const u = this.speed
    const rearArm = staticArm - 0.18 * this.weightShift,
      frontArm = axleSpan - rearArm
    const height = staticHeight + 0.079 * this.weightShift - 0.023 * this.tuck - (this.fork + this.rear) / 2
    const sinPitch = Math.sin(this.pitch),
      cosPitch = Math.cos(this.pitch)
    const arm = rearArm * cosPitch - (height - rearRadius) * sinPitch
    const high = rearRadius + (height - rearRadius) * cosPitch + rearArm * sinPitch
    const normalF = this.frontLoad,
      normalR = weight - normalF
    const availableF = muF * normalF,
      availableR = muR * normalR
    const riding = smooth((u - 3) / 5)
    const lateralSpeed = u * Math.sin(this.heading) + this.sideSpeed * Math.cos(this.heading)
    const course = (0.48 * input) / Math.sqrt(1 + ((0.48 * u) / 4.35) ** 2)
    const across = u * course
    const mu = Math.min(muR, muF)
    const bankLimit = Math.min(0.82, 0.9 * mu) * (1 - 0.46 * this.pressure)
    // Ask for a course across the road. Anticipate the velocity still to come from the bank
    // and roll rate, especially when the rider releases or reverses the bars.
    const tangent = Math.tan(this.lean)
    const predicted = lateralSpeed + g * (0.19 * tangent + 0.013 * this.rollRate)
    const bank = clamp((4.8 * (across - predicted)) / g, bankLimit)
    const target = Math.atan(bank) * riding
    const contact = smooth(normalF / (0.28 * staticLoad))
    const wantedRate = clamp(8.7 * (target * contact - this.lean), 2.45)
    const rollAccel = clamp(32 * (wantedRate - this.rollRate), 27)
    let direct = 0,
      slowTurn = 0
    if (riding < 1) {
      const error = Math.asin(course) - this.heading - 0.18 * this.yawRate
      direct = clamp((1.6 * error) / Math.max(1, u / 4), 0.456)
      slowTurn = Math.abs((u * u * Math.tan(direct)) / (axleSpan * g))
    }
    const anticipated = Math.max(Math.abs(Math.tan(this.lean + this.rollRate * 0.05)), 0.72 * Math.abs(bank))
    const reserve = Math.min(0.93 * mu, anticipated * riding + slowTurn * (1 - riding))
    const frontShare = rearArm / axleSpan
    const spareF = remaining(availableF, Math.min(availableF, weight * frontShare * reserve))
    const spareR = remaining(availableR, Math.min(availableR, weight * (1 - frontShare) * reserve))
    const balance = (weight * arm) / high
    const liftControl = 29 * (0.38 - this.pitch) - 10.1 * this.pitchRate
    const minFront = Math.max(this.pitch > 0 ? 0.21 : 0.09, (frontShare * reserve) / muF)
    const driveLimit =
      lift && this.weightShift > 0.6
        ? balance + (pitchInertia * liftControl) / high
        : balance - (weight * axleSpan * minFront) / high
    const minRear = Math.max(0.055, ((1 - frontShare) * reserve) / muR)
    const stopLimit = (weight * (axleSpan * (1 - minRear) - arm)) / high
    const brake = Math.min(0.95 * weight * this.pressure, Math.max(0, stopLimit))
    const frontBrake = Math.min(0.96 * spareF, brake * Math.min(1, normalF / weight + 0.065))
    const rearRequest = this.drive * (1 - this.pressure) - (brake - frontBrake)
    const frontTorque = -Math.min(frontBrake, (this.frontSpeed * frontMass) / dt)
    const rearTorque = Math.max(
      (-this.rearSpeed * rearMass) / dt,
      -0.95 * spareR,
      Math.min(driveLimit, 0.99 * spareR, rearRequest),
    )
    const fxF = contactForce(this.frontSpeed, frontTorque, frontMass, u, normalF, availableF)
    const fxR = contactForce(this.rearSpeed, rearTorque, rearMass, u, normalR, availableR)
    this.frontDrive = fxF
    this.rearDrive = fxR
    this.frontSpeed =
      normalF > 0
        ? Math.max(0, this.frontSpeed + (dt * (frontTorque - fxF)) / frontMass)
        : Math.max(0, this.frontSpeed - 0.43 * dt)
    this.rearSpeed = Math.max(0, this.rearSpeed + (dt * (rearTorque - fxR)) / rearMass)

    const moment = (fxF + fxR) * high - weight * arm
    this.pitchRate += dt * (moment / pitchInertia - 1.08 * this.pitchRate)
    this.pitch += this.pitchRate * dt
    if (this.pitch <= 0) {
      if (!normalF) this.forkRate += Math.min(1.35, -this.pitchRate * 0.72)
      this.pitch = this.pitchRate = 0
    }
    const transferred = weight * unit(-moment / (weight * axleSpan))
    this.frontLoad = this.pitch > 0 ? 0 : normalF + (transferred - normalF) * 0.16
    this.suspend(roadR, roadF)

    const cornerF = remaining(availableF, fxF),
      cornerR = remaining(availableR, fxR)
    const camber = Math.sin(this.lean)
    const inverseSpeed = 1 / Math.max(3, u)
    const slipF = Math.atan((this.sideSpeed + frontArm * this.yawRate) * inverseSpeed)
    const slipR = Math.atan((rearArm * this.yawRate - this.sideSpeed) * inverseSpeed)
    // Roll acceleration needs a brief opposing ground force. For a sustained bank
    // the demand reduces to g tan(lean), shared by the two contact patches.
    const counter = (rollInertia * rollAccel) / (mass * height)
    const limit = Math.min(cornerF / frontShare, cornerR / (1 - frontShare)) / mass
    const side = clamp(g * tangent - 0.38 * riding * counter, limit)
    const yawMoment = yawInertia * 19 * (side * inverseSpeed - this.yawRate)
    const force = mass * frontShare * side + yawMoment / frontArm - fxF * Math.sin(this.steer)
    const bar = slipF + (elasticForce(force, cornerF) / Math.max(1, normalF) - camber) / frontStiffness
    const steer = (direct + (bar - direct) * riding) * contact
    this.steeringRate = damp(this.steeringRate, steer - this.steer, 91, 0.9)
    this.steer = clamp(this.steer + dt * clamp(this.steeringRate, 2.7), 0.48)

    // Relax sideslip over distance travelled. The geometric camber thrust is immediate.
    const lengthF = frontStiffness * normalF * (8.633e-6 + u * (3.725e-8 + 8.389e-10 * u))
    const lengthR = rearStiffness * normalR * (9.694e-6 + u * (-1.333e-8 + 1.898e-9 * u))
    const roll = dt * Math.max(u, 1)
    this.frontSlip += (this.steer - slipF - this.frontSlip) * (roll / (lengthF + roll))
    this.rearSlip += (slipR - this.rearSlip) * (roll / (lengthR + roll))
    const kinematic = riding < 1 ? clamp((u * Math.tan(this.steer)) / axleSpan, limit * inverseSpeed) : 0
    const lowForce = mass * u * kinematic
    this.frontSide =
      (1 - riding) * frontShare * lowForce +
      riding * cornering(normalF * (frontStiffness * this.frontSlip + camber), cornerF)
    this.rearSide =
      (1 - riding) * (1 - frontShare) * lowForce +
      riding * cornering(normalR * (rearStiffness * this.rearSlip + 1.02 * camber), cornerR)
    const sinSteer = Math.sin(this.steer),
      cosSteer = Math.cos(this.steer)
    const fyF = this.frontSide * cosSteer + fxF * sinSteer
    const yaw = (fyF * frontArm - this.rearSide * rearArm) / yawInertia
    this.yawRate += dt * (riding * yaw + (1 - riding) * 34 * (kinematic - this.yawRate))
    const acceleration = (fyF + this.rearSide) / mass
    const freeSide = this.sideSpeed + dt * (acceleration - u * this.yawRate)
    this.sideSpeed = (1 - riding) * rearArm * this.yawRate + riding * freeSide
    this.lateral = riding * acceleration + (1 - riding) * u * this.yawRate
    this.heading += dt * this.yawRate
    const rollMoment = mass * height * (g * camber - this.lateral * Math.cos(this.lean))
    const assist = 90 * (Math.atan2(this.lateral, g) - this.lean) - 17 * this.rollRate
    const rate = 0.89 * rollAccel + 0.11 * clamp(rollMoment / rollInertia, 18)
    this.rollRate = clamp(
      this.rollRate + dt * (riding * contact * rate + (1 - riding * contact) * assist),
      2.48,
    )
    this.lean = clamp(this.lean + dt * this.rollRate, 0.74)

    const drag = (0.297 - 0.088 * this.tuck + 0.111 * this.pitch) * u * u + Math.min(43, 54 * u)
    const thrust = fxR + fxF * cosSteer - this.frontSide * sinSteer
    this.acceleration = Math.max(-u / dt, (thrust - drag) / mass + this.yawRate * this.sideSpeed)
    this.speed = Math.max(0, u + dt * this.acceleration)
    if (this.speed < 0.085 && this.gas < 0.01) {
      this.speed = this.frontSpeed = this.rearSpeed = this.sideSpeed = this.yawRate = 0
    }
    this.grip = Math.max(
      Math.hypot(fxF, this.frontSide) / Math.max(1, availableF),
      Math.hypot(fxR, this.rearSide) / Math.max(1, availableR),
    )
    this.frontTravel += this.frontSpeed * dt
    this.rearTravel += this.rearSpeed * dt
  }
}
