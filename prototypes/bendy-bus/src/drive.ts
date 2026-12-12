import { advance, angle, halt, motion, type Controls } from './physics.ts'
export { angle, driveAxle, rearAxle, wheelbase } from './physics.ts'
// Metres east and north. Clockwise headings in radians. The origin of each
// body is its end of the shared articulation, not the centre of its mesh.
export const ticksPerSecond = 120
export const tick = 1 / ticksPerSecond
export const rulesVersion = 3
export const halfPi = Math.PI / 2
export const width = 112,
  length = 128,
  road = 9
export const stops = [
  { x: 6.1, y: 70, h: 0, name: 'Parc Municipal' },
  { x: 56, y: length - 6.1, h: halfPi, name: 'Place Guillaume' },
  { x: width - 6.1, y: 54, h: Math.PI, name: 'Gare Centrale' },
] as const
export type Pose = { x: number; y: number; h: number }
export function offset(p: Pose, side: number, forward: number) {
  return {
    x: p.x + side * Math.cos(p.h) + forward * Math.sin(p.h),
    y: p.y - side * Math.sin(p.h) + forward * Math.cos(p.h),
    h: p.h,
  }
}

export function start() {
  return {
    x: 5.6,
    y: 27,
    ...motion(),
    stop: 0,
    dwellTicks: 0,
    elapsedTicks: 0,
    running: false,
    hit: 0,
    travel: 0,
  }
}
type State = ReturnType<typeof start>
export type Run = Readonly<Omit<State, 'scratch'>>

// Check the full swept sides at short intervals, including both overhangs.
function onRoad(originX: number, originY: number, heading: number, extent: number) {
  const c = Math.cos(heading), s = Math.sin(heading)
  for (let sign = -1; sign <= 1; sign += 2) {
    const side = sign * 1.28
    for (let i = 0; i <= 20; i++) {
      const forward = (extent * i) / 20
      const x = originX + side * c + forward * s
      const y = originY - side * s + forward * c
      if (
        x < -road ||
        x > width + road ||
        y < -road ||
        y > length + road ||
        (x > road && x < width - road && y > road && y < length - road)
      )
        return false
    }
  }
  return true
}

function doorAligned(b: Run, target: Pose, h: number, z: number) {
  const c = Math.cos(target.h), s = Math.sin(target.h)
  const dx = b.x + z * Math.sin(h) - (target.x + z * s)
  const dy = b.y + z * Math.cos(h) - (target.y + z * c)
  return (
    Math.abs(angle(h - target.h)) < 0.24 &&
    Math.abs(dx * c - dy * s) <= 1.65 &&
    Math.abs(dx * s + dy * c) <= 3.2
  )
}

export function atStop(b: Run) {
  const target = stops[b.stop]
  return !!target && doorAligned(b, target, b.h, 9) && doorAligned(b, target, b.tail, -3)
}

export function step(b: State, input: Controls) {
  if (b.stop === stops.length) return
  if (input.gas || input.reverse) b.running = true
  if (b.running) b.elapsedTicks++
  b.hit = Math.max(0, b.hit - tick)
  const { forward, right, h, tail } = advance(b, input, tick)
  if (forward || right) {
    const c = Math.cos(b.h), s = Math.sin(b.h)
    const x = b.x + right * c + forward * s
    const y = b.y - right * s + forward * c
    if (
      Math.abs(angle(tail - h)) > 1.01 ||
      !onRoad(x, y, h, 10.45) ||
      !onRoad(x, y, tail, -7.55)
    ) {
      halt(b)
      b.hit = 1.1
    } else {
      b.x = x
      b.y = y
      b.h = h
      b.tail = tail
      b.travel += b.speed * tick
    }
  }
  b.dwellTicks = b.speed === 0 && atStop(b) ? b.dwellTicks + 1 : 0
  if (b.dwellTicks === ticksPerSecond) {
    b.dwellTicks = 0
    b.stop++
  }
}
