import { Brake, Header, steering, throttle } from './commands.ts'
import { hz } from './harvest.ts'

export const axleSpan = 1.45
export const frontRadius = 0.302,
  rearRadius = 0.318
const gravity = 9.81,
  mass = 272,
  weight = mass * gravity,
  pitchInertia = 187
const dt = 1 / hz
const ratios = [18.1, 13.45, 10.77, 9.15, 7.98, 7.09]
const rpmPerMps = 30 / (Math.PI * rearRadius)
const engineLimit = 10200
const maxLean = 0.69

function clamp(n: number, limit: number) {
  return Math.max(-limit, Math.min(n, limit))
}

function spring(rate: number, offset: number, omega: number, damping: number) {
  return rate + (offset * omega * omega - 2 * omega * damping * rate) * dt
}

// Frozen integrator for the first Bangkok input recordings.
export class MotorcycleV4 {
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
  frontLoad = (weight * 0.733) / axleSpan
  acceleration = 0
  lateral = 0
  braking = false
  grip = 0
  gear = 1
  rpm = 1450
  shift = 0
  tuck = 0
  private weightShift = 0
  private rebound = 0
  private shockRate = 0
  private frontSpeed = 0
  private gas = 0

  get frontCompression() {
    return this.fork
  }

  reset() {
    this.speed = this.heading = this.lean = this.rollRate = this.steer = this.yawRate = 0
    this.rearTravel = this.frontTravel = this.pitch = this.pitchRate = this.fork = this.rear = 0
    this.acceleration = this.lateral = this.grip = this.shift = this.tuck = this.weightShift = 0
    this.rebound = this.shockRate = this.frontSpeed = this.gas = 0
    this.frontLoad = (weight * 0.733) / axleSpan
    this.braking = false
    this.gear = 1
    this.rpm = 1450
  }

  upright(speed: number) {
    this.speed = speed
    this.heading = this.lean = this.rollRate = this.lateral = this.yawRate = this.steer = 0
    this.pitch = this.pitchRate = this.weightShift = this.gas = 0
    this.frontSpeed = speed
  }

  private transmission() {
    let ratio = ratios[this.gear - 1] ?? 1
    const coupling = this.speed * rpmPerMps
    if (this.shift) this.shift--
    else if (coupling * ratio > 9150 && this.gear < ratios.length) {
      this.gear++
      this.shift = 9
    } else if (coupling * ratio < 5450 && this.gear > 1) {
      this.gear--
      this.shift = 6
    }
    ratio = ratios[this.gear - 1] ?? 1
    this.rpm = Math.max(1450 + this.gas * 2750, coupling * ratio)
    const torque = 86 - 18 * ((this.rpm - 7200) / 3900) ** 2
    const limiter = Math.max(0, Math.min(1, (engineLimit - this.rpm) / 580))
    return (this.gas * limiter * torque * ratio * (this.shift ? 0.17 : 0.92)) / rearRadius
  }

  step(data: number, friction: number) {
    const turn = steering(data),
      drive = throttle(data)
    const brake = data & Brake ? 1 : Math.max(0, -drive)
    this.braking = brake > 0
    this.gas += clamp((brake ? 0 : Math.max(0, drive)) - this.gas, dt * 10)
    const lift = !!(data & Header) && this.gas > 0.42 && !brake
    this.weightShift += clamp(Number(lift) - this.weightShift, dt * 4.5)
    this.tuck += (Math.min(1, this.speed / 35) * (1 - this.weightShift) - this.tuck) * dt * 4
    const v = this.speed
    const demand = this.transmission()

    // The rider aims across the carriageway. Opposite lock initiates roll, then the
    // steering follows the bank. Letting go asks for parallel travel at the current X.
    const across = v * Math.sin(this.heading)
    const desired = turn * Math.min(5.65, 0.44 * v)
    const authority = Math.min(1, (v * v) / 23)
    const contact = Math.max(0, 1 - this.pitch / 0.115)
    const target = clamp(
      Math.atan(((desired - across - 0.91 * this.lean - 0.1 * this.rollRate) * 4.5) / gravity),
      maxLean,
    )
    this.rollRate = clamp(spring(this.rollRate, target * authority * contact - this.lean, 15, 0.87), 3.35)
    this.lean = clamp(this.lean + this.rollRate * dt, maxLean)
    const side = gravity * Math.tan(this.lean)
    const radius = friction * gravity
    const usable = Math.sqrt(Math.max(0, radius * radius - side * side))
    const traction = Math.max(0.39, usable / gravity)

    // Rear-only drive sees its own load transfer. The two brakes can share both patches.
    const base = 0.733 - 0.22 * this.weightShift
    const height = 0.65 + 0.096 * this.weightShift
    const arm = base * Math.cos(this.pitch) - height * Math.sin(this.pitch)
    const high = height * Math.cos(this.pitch) + base * Math.sin(this.pitch)
    const maxDrive = Math.min(
      traction * weight,
      (traction * weight * (axleSpan - arm)) / (axleSpan - traction * high),
    )
    const balance = (weight * arm) / high
    const control = balance + (0.438 * this.weightShift - this.pitch) * 4400 - this.pitchRate * 1540
    const engineBrake = Math.min(v * 130, (1 - this.gas) * (149 + v * 5.7))
    const driveForce = Math.max(0, Math.min(demand, maxDrive, control))
    const brakeLimit = contact * 0.97 + (1 - contact) * 0.43
    const force = Math.max(
      -v * mass * hz,
      -weight * friction * 0.96,
      driveForce * (1 - brake) - brake * weight * friction * brakeLimit - engineBrake,
    )
    const drag = (0.282 - 0.067 * this.tuck) * v * v + Math.min(51, v * 100)
    this.acceleration = Math.max(-v * hz, (force - drag) / mass)
    this.speed = Math.max(0, v + this.acceleration * dt)

    const moment = force * high - weight * arm
    this.pitchRate += dt * (moment / pitchInertia - this.pitchRate * 1.25)
    const raised = this.pitch > 0
    this.pitch += this.pitchRate * dt
    if (this.pitch <= 0) {
      if (raised) this.rebound += Math.min(0.68, -this.pitchRate * 0.43)
      this.pitch = this.pitchRate = 0
    }
    this.frontLoad = this.pitch > 0 ? 0 : Math.min(weight, Math.max(0, -moment / axleSpan))
    const loadChange = this.frontLoad - (weight * 0.733) / axleSpan
    this.rebound = spring(this.rebound, loadChange / 31000 - this.fork, 21, 0.77)
    this.shockRate = spring(this.shockRate, -loadChange / 38500 - this.rear, 18, 0.74)
    this.fork = clamp(this.fork + this.rebound * dt, 0.054)
    this.rear = clamp(this.rear + this.shockRate * dt, 0.041)

    const reserve = Math.sqrt(Math.max(0, radius * radius - (force / mass) ** 2))
    const cornering = clamp(side, reserve)
    this.lateral += (cornering * contact - this.lateral) * Math.min(1, dt * (14 + 0.4 * v))
    const lowSpeed = clamp((desired - across) * 1.57, 0.51)
    const lock = Math.atan2(this.lateral * axleSpan, Math.max(0.1, v * v))
    const countersteer = (0.02 * authority * this.rollRate) / (1 + 0.076 * v * v)
    this.steer = clamp(lowSpeed * (1 - authority) + lock * authority - countersteer, 0.52)
    this.yawRate = contact * clamp((v * Math.tan(this.steer)) / axleSpan, reserve / Math.max(0.1, v))
    this.heading = clamp(this.heading + dt * this.yawRate, 0.49)
    if (v < 0.1) this.heading = 0
    this.grip = Math.min(1, Math.hypot(force / mass, this.lateral) / radius)
    this.frontSpeed = this.pitch > 0 ? Math.max(0, this.frontSpeed - 0.54 * dt) : this.speed
    this.frontTravel += this.frontSpeed * dt
    this.rearTravel += this.speed * dt
  }
}
