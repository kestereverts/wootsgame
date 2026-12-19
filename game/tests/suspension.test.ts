import { expect, test } from 'bun:test'
import { Brake, command, Recover } from '../src/simulation/commands.ts'
import { cutter, halfHeader } from '../src/simulation/field.ts'
import { Harvest, hz } from '../src/simulation/harvest.ts'
import { fieldHeight } from '../src/simulation/relief.ts'
import { Playback, readReplay } from '../src/simulation/replay.ts'
import { runningGear, suspend } from '../src/simulation/suspension.ts'
import reference from './fixtures/harvest-v1.json'

test('accelerating lifts the nose, braking dives and the machine settles on level ground', () => {
  const run = new Harvest(undefined, 1)
  run.x = 0
  run.z = 56
  run.seatWheels()
  for (let i = 0; i < hz / 2; i++) run.step(command(0.7, 0))
  expect(run.suspension.pitch).toBeGreaterThan(0.012)
  for (let i = 0; i < hz / 5; i++) run.step(Brake)
  expect(run.suspension.pitch).toBeLessThan(-0.01)
  for (let i = 0; i < hz * 3; i++) run.step(Brake)
  expect(run.suspension.pitch).toBeCloseTo(0, 5)
  expect(run.suspension.roll).toBeCloseTo(0, 5)
})

test('steady cornering loads the outside tyres and the grain tank compresses all four springs', () => {
  const s = runningGear()
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 240; i++)
      suspend(s, { x: 0, z: 55, heading: 0, speed: 3.35, steer: sign * 0.63 }, 0, sign * 0.67, 0, 1 / hz)
    expect(sign * s.roll).toBeGreaterThan(0.015)
    for (const w of s.wheels) expect(w.travel * w.side * sign).toBeLessThan(0)
    const inner = s.wheels[sign < 0 ? 2 : 3],
      outer = s.wheels[sign < 0 ? 3 : 2]
    expect(Math.abs(inner?.steer ?? 0)).toBeGreaterThan(Math.abs(outer?.steer ?? 0))
  }
  for (let i = 0; i < 360; i++) suspend(s, { x: 0, z: 55, heading: 0, speed: 0, steer: 0 }, 0, 0, 1, 1 / hz)
  expect(s.lift).toBeCloseTo((-3580 * 9.81) / 1200000, 6)
  expect(s.roll).toBeCloseTo(0, 5)
})

test('the v1 trace keeps hubs on the soil and the knife above the furrows on every tick', () => {
  const run = new Harvest(undefined, 1),
    playback = new Playback(readReplay(reference))
  let pitch = 0,
    roll = 0,
    stroke = 0,
    clearance = Infinity
  for (let tick = 0; tick < reference.ticks; tick++) {
    run.step(playback.input(tick))
    const s = run.suspension,
      si = Math.sin(run.heading),
      co = Math.cos(run.heading)
    pitch = Math.max(pitch, Math.abs(s.pitch))
    roll = Math.max(roll, Math.abs(s.roll))
    for (const w of s.wheels) {
      const h = fieldHeight(run.x + w.side * co - w.back * si, run.z + w.side * si + w.back * co)
      if (w.height !== h) throw new Error(`Hub lost ground at tick ${tick}`)
      stroke = Math.max(stroke, Math.abs(w.travel))
    }
    for (let i = -halfHeader; i <= halfHeader; i += 0.25) {
      const terrain = fieldHeight(run.x + i * co + cutter * si, run.z + i * si - cutter * co)
      clearance = Math.min(clearance, s.headerHeight + i * Math.sin(s.headerRoll) + 0.069 - terrain)
    }
  }
  expect(pitch).toBeGreaterThan(0.035)
  expect(roll).toBeGreaterThan(0.027)
  expect(pitch).toBeLessThan(0.12)
  expect(roll).toBeLessThan(0.1)
  expect(stroke).toBeLessThan(0.19)
  expect(clearance).toBeGreaterThan(0)
  const plane = run.suspension.wheels.reduce((sum, w) => sum + w.height, 0) / 4
  expect(run.suspension.lift).toBeCloseTo(plane, 3)
  run.reset()
  for (let i = 0; i < 270; i++) run.step(command(1, -0.8))
  run.step(Recover)
  expect(run.suspension.rollRate).toBe(0)
  expect(run.suspension.pitchRate).toBe(0)
  expect(run.suspension.vertical).toBe(0)
  expect(run.suspension.wheels.every((w) => w.angle === 0)).toBeTrue()
})
