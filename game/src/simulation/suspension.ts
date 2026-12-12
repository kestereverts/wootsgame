import { cutter, halfHeader } from './field.ts'
import { fieldHeight } from './relief.ts'

export const wheelbase = 3.57
export const centre = wheelbase / 2
export const pivotHeight = 1.09
const front = 1.51,
  rear = 1.465
const stiffness = 300000,
  damping = 36700
const emptyMass = 14300,
  fullGrain = 3580,
  gravity = 9.81
const arm = 1.49

function wheel(side: number, back: number, radius: number) {
  return { side, back, radius, height: 0, angle: 0, steer: 0, travel: 0 }
}

export function runningGear() {
  return {
    wheels: [
      wheel(-front, 0, 1.043),
      wheel(front, 0, 1.043),
      wheel(-rear, wheelbase, 0.838),
      wheel(rear, wheelbase, 0.838),
    ],
    lift: 0,
    vertical: 0,
    pitch: 0,
    pitchRate: 0,
    roll: 0,
    rollRate: 0,
    yawRate: 0,
    headerHeight: 0,
    headerRoll: 0,
  }
}

export type Suspension = ReturnType<typeof runningGear>
export type SuspensionView = Readonly<Omit<Suspension, 'wheels'>> & {
  readonly wheels: readonly Readonly<Suspension['wheels'][number]>[]
}

function clamp(n: number, limit: number) {
  return Math.max(-limit, Math.min(limit, n))
}

function followKnife(s: Suspension, x: number, z: number, sin: number, cos: number) {
  const cx = x + cutter * sin,
    cz = z - cutter * cos
  const left = fieldHeight(cx - halfHeader * cos, cz - halfHeader * sin)
  const right = fieldHeight(cx + halfHeader * cos, cz + halfHeader * sin)
  const slope = (right - left) / (2 * halfHeader)
  let height = (left + right) * 0.5
  for (let dx = -4; dx <= 4; dx++)
    height = Math.max(height, fieldHeight(cx + dx * cos, cz + dx * sin) - slope * dx)
  s.headerHeight = height
  s.headerRoll = Math.atan(slope)
}

// +X to the right, +Z aft. Positive pitch raises the nose and positive roll lifts the right side.
// Forces are relative to the empty machine at rest. The wheel centres follow the unsprung contact plane.
export function suspend(
  s: Suspension,
  motion: { x: number; z: number; heading: number; speed: number; steer: number },
  deltaSpeed: number,
  yaw: number,
  fill: number,
  dt: number,
  reset = false,
) {
  const { x, z, heading, speed, steer } = motion
  const sin = Math.sin(heading),
    cos = Math.cos(heading)
  const load = fullGrain * fill,
    mass = emptyMass + load
  const forward = clamp(deltaSpeed / dt, 8.5)
  const lateral = clamp(speed * yaw - (centre * (yaw - s.yawRate)) / dt, 5.3)
  s.yawRate = yaw
  let force = -load * gravity
  let pitchMoment = forward * mass * arm
  let rollMoment = lateral * mass * arm
  const curvature = Math.tan(steer) / wheelbase
  let heightSum = 0,
    grade = 0,
    cross = 0
  for (const w of s.wheels) {
    const ground = fieldHeight(x + w.side * cos - w.back * sin, z + w.side * sin + w.back * cos)
    const offset = centre - w.back
    const vertical = s.vertical + s.pitchRate * offset + s.rollRate * w.side
    const extension = ground - s.lift - offset * s.pitch - w.side * s.roll
    const relative = (ground - w.height) / dt - vertical
    const spring = stiffness * extension + damping * relative
    force += spring
    pitchMoment += spring * offset
    rollMoment += spring * w.side
    heightSum += ground
    grade += ground * offset
    cross += ground * w.side
    w.height = ground
    const longitudinal = speed - yaw * w.side
    const travel = Math.sign(speed) * Math.hypot(longitudinal, yaw * w.back)
    w.angle = reset ? 0 : (w.angle + (travel * dt) / w.radius) % (Math.PI * 2)
    w.steer = Math.atan((w.back * curvature) / (1 - w.side * curvature))
  }
  if (reset) {
    s.vertical = s.pitchRate = s.rollRate = s.yawRate = 0
    s.lift = (heightSum - (load * gravity) / stiffness) / 4
    s.roll = cross / (2 * (front * front + rear * rear))
    s.pitch = grade / (4 * centre * centre)
  } else {
    s.vertical += (force / mass) * dt
    s.pitchRate += (pitchMoment / (mass * 4.76)) * dt
    s.rollRate += (rollMoment / (mass * 2.15)) * dt
    s.lift += s.vertical * dt
    s.pitch += s.pitchRate * dt
    s.roll += s.rollRate * dt
  }
  for (const w of s.wheels) w.travel = w.height - s.lift - (centre - w.back) * s.pitch - w.side * s.roll
  followKnife(s, x, z, sin, cos)
}
