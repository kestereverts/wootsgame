import { advance, angle, halt, motion, type Controls } from './physics.ts'
export { angle, driveAxle, rearAxle, wheelbase } from './physics.ts'
// Metres east and north. Clockwise headings in radians. The origin of each
// body is its end of the shared articulation, not the centre of its mesh.
export const halfPi = Math.PI / 2
export const width = 112,
  length = 128,
  road = 9
export const stops = [
  { x: 6.1, y: 70, h: 0, name: 'Parc Municipal' },
  { x: 56, y: length - 6.1, h: halfPi, name: 'Place Guillaume' },
  { x: width - 6.1, y: 54, h: Math.PI, name: 'Gare Centrale' },
]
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
    dwell: 0,
    elapsed: 0,
    running: false,
    hit: 0,
    travel: 0,
  }
}
export type Run = ReturnType<typeof start>

// Check the full swept sides at short intervals, including both overhangs.
function onRoad(p: Pose, extent: number) {
  for (const side of [-1.28, 1.28]) {
    for (let i = 0; i <= 20; i++) {
      const { x, y } = offset(p, side, (extent * i) / 20)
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

export function atStop(b: Run) {
  const target = stops[b.stop]
  if (!target) return false
  // Check both door positions and the direction, so a sideways bus cannot score.
  return [
    [b.h, 9],
    [b.tail, -3],
  ].every(([h, z]) => {
    const door = offset({ ...b, h }, 0, z)
    const goal = offset(target, 0, z)
    const dx = door.x - goal.x,
      dy = door.y - goal.y
    return (
      Math.abs(angle(h - target.h)) < 0.24 &&
      Math.abs(dx * Math.cos(target.h) - dy * Math.sin(target.h)) <= 1.65 &&
      Math.abs(dx * Math.sin(target.h) + dy * Math.cos(target.h)) <= 3.2
    )
  })
}

export function step(b: Run, input: Controls, dt: number) {
  if (b.stop === stops.length) return
  if (input.gas || input.reverse) b.running = true
  if (b.running) b.elapsed += dt
  b.hit = Math.max(0, b.hit - dt)
  const { forward, right, h, tail } = advance(b, input, dt)
  if (forward || right) {
    const next = { ...offset(b, right, forward), h }
    if (
      Math.abs(angle(tail - next.h)) > 1.01 ||
      !onRoad(next, 10.45) ||
      !onRoad({ ...next, h: tail }, -7.55)
    ) {
      halt(b)
      b.hit = 1.1
    } else {
      Object.assign(b, next, { tail })
      b.travel += b.speed * dt
    }
  }
  b.dwell = b.speed === 0 && atStop(b) ? b.dwell + dt : 0
  if (b.dwell >= 1) {
    b.dwell = 0
    b.stop++
  }
}
