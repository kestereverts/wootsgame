// Planar articulated bicycle model. SI units, clockwise yaw, positive right.
// Positions and velocities refer to the hinge shared by both sections.
export const rearAxle = 4.65,
  middleAxle = 1.65,
  wheelbase = 5.85
export const halfWidth = 1.275,
  rollAngle = Math.asin(0.08 / (2 * halfWidth))
// Rolling about the left sill also draws the boarding edge in by 1.26 mm at full travel.
export const boardingEdge = (kneel: number) => halfWidth * (2 * Math.cos(kneel * rollAngle) - 1)
export const brakeRate = 4.2
const frontAxle = middleAxle + wheelbase
const gravity = 9.81
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (x: number, limit: number) => Math.min(limit, Math.max(-limit, x))
export type Controls = Readonly<{ drive: number; brake: boolean; turn: number }>
const blend = (rolling: number, free: number, dynamic: number) => rolling + (free - rolling) * dynamic
const force = () => ({ x: 0, y: 0, slip: 0 })

// Line 10 mass tuning. Convert centre-of-mass inertia to inertia about the hinge.
function section(mass: number, centre: number, inertia: number) {
  const moment = mass * centre
  return { mass, centre, moment, inertia: inertia + moment * centre }
}
const cab = section(11200, 4.65, 96000)
const trailer = section(6700, -3.45, 31000)
const mass = cab.mass + trailer.mass
const weight = mass * gravity

export function motion() {
  return {
    h: 0,
    tail: 0,
    speed: 0,
    lateral: 0,
    yaw: 0,
    rearYaw: 0,
    steer: 0,
    acceleration: 0,
    sideG: 0,
    rearG: 0,
    frontSlip: 0,
    scrub: 0,
    roll: 0,
    rollRate: 0,
    rearRoll: 0,
    rearRollRate: 0,
    pitch: 0,
    pitchRate: 0,
    braking: false,
    throttle: false,
    scratch: {
      front: force(),
      middle: force(),
      rear: force(),
      pose: { forward: 0, right: 0, h: 0, tail: 0 },
    },
  }
}
type Motion = ReturnType<typeof motion>

// Forces in the tyre's frame. Saturation is progressive, and force spent
// accelerating or braking is unavailable for changing direction.
export function tyre(
  forward: number,
  side: number,
  load: number,
  longitudinal: number,
  grip: number,
  stiffness: number,
  out = force(),
) {
  const slip = Math.atan2(-side, Math.max(2, Math.abs(forward)))
  const limit = grip * load
  const x = clamp(longitudinal, limit)
  const available = Math.sqrt(Math.max(0, limit * limit - x * x))
  const y = available > 0 ? available * Math.tanh((stiffness * load * slip) / available) : 0
  out.x = x
  out.y = y
  out.slip = slip
  return out
}

export function halt(b: Motion) {
  b.speed = b.lateral = b.yaw = b.rearYaw = 0
  b.frontSlip = b.scrub = b.acceleration = b.sideG = b.rearG = 0
}

// Spring response is visual only. Keep the tyres and hitch on the road plane.
export function suspension(b: Motion, dt: number) {
  b.rollRate += ((b.sideG * 0.105 - b.roll) * 75 - 12 * b.rollRate) * dt
  b.rearRollRate += ((b.rearG * 0.115 - b.rearRoll) * 62 - 11 * b.rearRollRate) * dt
  b.pitchRate += ((b.acceleration * 0.00092 - b.pitch) * 100 - 14 * b.pitchRate) * dt
  b.roll += b.rollRate * dt
  b.rearRoll += b.rearRollRate * dt
  b.pitch += b.pitchRate * dt
}

// The proposed pose is reused on the next tick. Consume it before advancing again.
// The course owns collision detection and commits the pose only if clear.
export function advance(b: Motion, input: Controls, dt: number, grade: number) {
  const { pose } = b.scratch
  const u = b.speed,
    v = b.lateral,
    speed = Math.abs(u)
  const target = input.turn * (0.63 - 0.023 * speed)
  b.steer += clamp(target - b.steer, dt * (input.turn ? 1.18 - speed * 0.036 : 3.9))
  const pedal = input.drive
  b.braking = input.brake || pedal * u < 0
  b.throttle = !!pedal && !b.braking
  const drive = b.braking ? (input.brake ? brakeRate : 3.7) : 0.6
  // Ease off at the governor so excess drive torque cannot consume rear
  // grip while the speed is already capped.
  const power = pedal > 0 ? Math.min(1.43, (16 - u) * 3) : -Math.min(2.2, (5 + u) * 3)
  const gravityAlong = clamp(grade * gravity, 0.55)
  const demand = b.throttle
    ? power * Math.abs(pedal) - gravityAlong
    : -clamp(u / dt, drive + Math.sign(u) * gravityAlong)
  if (!u && !b.throttle) {
    halt(b)
    suspension(b, dt)
    pose.forward = pose.right = 0
    pose.h = b.h
    pose.tail = b.tail
    return pose
  }

  const bend = angle(b.tail - b.h),
    c = Math.cos(bend),
    s = Math.sin(bend)
  const cs = Math.cos(b.steer),
    sn = Math.sin(b.steer)
  // Longitudinal load transfer from each section's 1 m high centre of mass.
  const rearLoad = (-trailer.moment * gravity - trailer.mass * b.acceleration) / rearAxle
  const frontLoad =
    (cab.moment * gravity - (weight - rearLoad) * middleAxle - cab.mass * b.acceleration) / wheelbase
  const driveLoad = weight - frontLoad - rearLoad
  const foreShare = b.throttle ? 0 : frontLoad / weight
  const thrust = b.throttle ? clamp(mass * demand, rearLoad * 0.48) : mass * demand
  const rearThrust = b.throttle ? thrust : (thrust * (1 - foreShare) * rearLoad) / (driveLoad + rearLoad)
  const steerSide = v + frontAxle * b.yaw
  const front = tyre(
    cs * u + sn * steerSide,
    cs * steerSide - sn * u,
    frontLoad,
    thrust * foreShare,
    0.5,
    6.8,
    b.scratch.front,
  )
  const middle = tyre(
    u,
    v + middleAxle * b.yaw,
    driveLoad,
    thrust * (1 - foreShare) - rearThrust,
    0.62,
    10,
    b.scratch.middle,
  )
  const rear = tyre(
    c * u + s * v,
    c * v - s * u - rearAxle * b.rearYaw,
    rearLoad,
    rearThrust,
    0.57,
    9,
    b.scratch.rear,
  )
  b.frontSlip = front.slip
  b.scrub =
    Math.min(
      1,
      Math.max(0, (Math.max(Math.abs(front.slip), Math.abs(middle.slip), Math.abs(rear.slip)) - 0.055) * 8),
    ) * Math.min(1, speed / 6)

  const frontY = cs * front.y + sn * front.x
  const fx = cs * front.x - sn * front.y + middle.x + c * rear.x - s * rear.y
  const fy = frontY + middle.y + s * rear.x + c * rear.y
  const damper = 35000 * (b.rearYaw - b.yaw) + 320000 * (bend - clamp(bend, 0.68))
  const torque = frontAxle * frontY + middleAxle * middle.y + damper
  const rearTorque = -rearAxle * rear.y - damper

  // Sum both force equations to cancel the internal hinge reaction. Eliminate
  // yaw accelerations using the two moments about the hinge, solve the remaining
  // symmetric 2x2 system for hinge acceleration, then recover both yaw rates.
  const k1 = cab.moment / cab.inertia,
    k2 = trailer.moment / trailer.inertia
  const a = mass - k2 * trailer.moment * s * s
  const d = mass - k1 * cab.moment - k2 * trailer.moment * c * c
  const cross = k2 * trailer.moment * s * c
  const centrifugal = trailer.moment * b.rearYaw ** 2
  const x = fx + cab.moment * b.yaw ** 2 + c * centrifugal + s * k2 * rearTorque
  const y = fy + s * centrifugal - k1 * torque - c * k2 * rearTorque
  const det = a * d - cross * cross
  const ax = (d * x - cross * y) / det,
    ay = (a * y - cross * x) / det
  const yawAccel = torque / cab.inertia - k1 * ay
  const rearAccel = rearTorque / trailer.inertia - k2 * (c * ay - s * ax)

  // At walking pace use rolling constraints so parking is precise even at
  // zero speed. Blend smoothly into free tyre dynamics over 1.5–3.5 m/s.
  const t = Math.max(0, Math.min(1, (speed - 1.5) / 2))
  const dynamic = t * t * (3 - 2 * t)
  const freeYaw = b.yaw + yawAccel * dt
  const turn = freeYaw * dt
  const freeU = (u + ax * dt) * Math.cos(turn) + (v + ay * dt) * Math.sin(turn)
  const freeV = (v + ay * dt) * Math.cos(turn) - (u + ax * dt) * Math.sin(turn)
  b.speed = Math.max(-5, Math.min(16, blend(u + demand * dt, freeU, dynamic)))
  if (!b.throttle && b.speed * u <= 0) b.speed = 0
  const rollingYaw = (b.speed * Math.tan(b.steer)) / wheelbase
  b.yaw = blend(rollingYaw, freeYaw, dynamic)
  b.lateral = blend(-middleAxle * rollingYaw, freeV, dynamic)
  b.rearYaw = blend((c * b.lateral - s * b.speed) / rearAxle, b.rearYaw + rearAccel * dt, dynamic)
  b.acceleration += Math.min(1, dt * 10) * (clamp((b.speed - u) / dt, 6) - b.acceleration)
  b.sideG = blend(b.speed * b.yaw, ay + cab.centre * yawAccel, dynamic) / gravity
  b.rearG = blend(b.speed * b.rearYaw, c * ay - s * ax + trailer.centre * rearAccel, dynamic) / gravity
  suspension(b, dt)

  const dh = b.yaw * dt
  pose.forward = dt * (b.speed * Math.cos(dh) - b.lateral * Math.sin(dh))
  pose.right = dt * (b.lateral * Math.cos(dh) + b.speed * Math.sin(dh))
  pose.h = angle(b.h + dh)
  pose.tail = angle(b.tail + b.rearYaw * dt)
  return pose
}
