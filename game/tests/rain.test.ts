import { expect, test } from 'bun:test'
import { Quat, Vec3 } from 'playcanvas'
import { RainMotion } from '../src/bangkok/rain-motion.ts'

test('Rain follows camera translation and rotation with the same exposure at different frame rates', () => {
  for (const fps of [30, 60, 120]) {
    const motion = new RainMotion()
    const eye = new Vec3(0, 1, -1300)
    const rotation = new Quat().setFromEulerAngles(0, 45, 0)
    motion.sample(eye, rotation, 'cab', 1, 0, 0, 1080)
    eye.x += 3 / fps
    eye.z -= 12 / fps
    rotation.setFromEulerAngles(0, 45 + 60 / fps, 0)
    motion.sample(eye, rotation, 'cab', 1 + 1 / fps, 0, 0, 1080)
    expect([...motion.velocity]).toEqual([3, 0, -12])
    expect(motion.turn[1]).toBeCloseTo(Math.PI / 3, 3)
    expect(motion.turn[0]).toBeCloseTo(0)
    expect(motion.turn[2]).toBeCloseTo(0)
    const spin = motion.turn[1]
    motion.sample(eye, rotation, 'cab', 1 + 1 / fps, 0, 0, 540)
    expect(motion.turn[1]).toBe(spin)
    expect(motion.turn[3]).toBeCloseTo(2 / 540, 6)
    expect([...motion.velocity]).toEqual([3, 0, -12])
  }
})

test('Switching views, seeking, restarting and recovering never smear rain across the frame', () => {
  const motion = new RainMotion()
  const eye = new Vec3()
  const rotation = new Quat()
  motion.sample(eye, rotation, 'chase', 0, 0, 0, 1080)
  for (const [mode, time, x, yaw] of [
    ['cab', 0.02, 0.25, 4],
    ['cab', 0.04, 90, 4],
    ['cab', 0.06, 90, 170],
    ['cab', 0.068, 90, 185],
    ['cab', 0.0681, 90, 185.01],
    ['cab', 120, 97, 171],
    ['cab', 0, 0, 0],
  ] as const) {
    eye.x = x
    rotation.setFromEulerAngles(0, yaw, 0)
    motion.sample(eye, rotation, mode, time, Math.PI / 2, 20, 1080)
    expect([...motion.turn.slice(0, 3)]).toEqual([0, 0, 0])
    expect(motion.velocity[0]).toBeCloseTo(20)
    expect(motion.velocity[2]).toBeCloseTo(0)
  }
})
