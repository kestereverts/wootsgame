import { expect, test } from 'bun:test'
import { divided, finishLine, halfMedian, traffic } from '../src/simulation/avenue.ts'
import { NightRide, nightRules, safeRecoveryRules } from '../src/simulation/bangkok.ts'
import { Brake, command, Header } from '../src/simulation/commands.ts'
import { Ducatij } from '../src/simulation/ducatij.ts'
import { hz } from '../src/simulation/harvest.ts'
import { speedrunSeed } from '../src/simulation/random.ts'
import { currentRules, Journey, Recorder, supportsReplay } from '../src/simulation/replay.ts'
import circle from './fixtures/bangkok-circle-v14.json'
import weave from './fixtures/bangkok-return-v14.json'

test('Only Bangkok practice records rules 14. Old rides and connected runs select their original rules', () => {
  expect(currentRules('bangkok')).toBe(14)
  expect(currentRules('speedrun')).toBe(13)
  for (const mode of ['speedrun', 'practice', 'bus'] as const) expect(supportsReplay(mode, 14)).toBe(false)
  const run = new Journey()
  for (let version = 4; version <= 13; version++) {
    expect(supportsReplay('bangkok', version)).toBe(version <= safeRecoveryRules)
    run.reset('speedrun', speedrunSeed, version)
    expect(run.ride.version).toBe(Math.min(version, safeRecoveryRules))
    expect(run.ride.bike).not.toBeInstanceOf(Ducatij)
  }
  run.reset('bangkok', speedrunSeed)
  expect(run.ride.bike).toBeInstanceOf(Ducatij)
  expect(supportsReplay('bangkok', nightRules)).toBe(true)
  const recorder = new Recorder()
  run.ride.s = finishLine - 0.1
  run.ride.sector = run.ride.splitTicks.length - 1
  run.ride.traffic.length = 0
  run.ride.bike.upright(24)
  const gas = command(1, 0)
  recorder.record(0, gas)
  run.step(gas)
  expect(recorder.result(run.field, 'bangkok', undefined, run.ride)?.rules).toBe(14)
})

test('Two held turns and braking cross both openings in live traffic without assistance or contact', () => {
  const ride = new NightRide()
  expect(ride.traffic.length).toBe(traffic(speedrunSeed).length)
  const crossings: number[] = []
  let index = 0,
    input = 0
  for (let tick = 0; tick < weave.ticks; tick++) {
    if (tick === weave.commands[index]) {
      input = weave.commands[index + 1] ?? 0
      index += 2
    }
    const side = Math.sign(ride.x)
    ride.step(input)
    if (side !== Math.sign(ride.x)) {
      expect(divided(ride.s)).toBe(false)
      crossings.push(ride.s)
    }
    if (ride.s > 181 && ride.s < 419 && ride.x <= halfMedian) throw new Error(`Missed the median at ${tick}`)
  }
  expect(crossings).toHaveLength(2)
  expect(ride.strikes + ride.recoveries).toBe(0)
  expect(ride.s).toBeGreaterThan(520)
  expect(ride.x).toBeLessThan(-halfMedian)
})

test('Launch, release and reversal keep the intended direction through the change from bars to bank', () => {
  for (const direction of [1, -1]) {
    const ride = new NightRide()
    if (!(ride.bike instanceof Ducatij)) throw new Error('Expected rules 14 bike')
    const start = ride.x
    for (let tick = 0; tick < 330; tick++) {
      ride.step(command(1, tick < 45 ? direction : 0))
      if ((ride.x - start) * direction < -0.001) throw new Error(`Reversed at tick ${tick}`)
    }
    expect(ride.strikes).toBe(0)
    expect((ride.x - start) * direction).toBeGreaterThan(0.2)
    expect(Math.abs(ride.bike.across)).toBeLessThan(0.01)
    ride.reset()
    for (let tick = 0; tick < 330; tick++)
      ride.step(command(1, tick < 45 ? direction : tick < 105 ? -direction : 0))
    expect(ride.strikes).toBe(0)
    expect((ride.x - start) * direction).toBeLessThan(-0.5)
    expect(Math.abs(ride.bike.across)).toBeLessThan(0.1)
  }
})

test('A small steering correction under power countersteers and settles on the new line', () => {
  const bike = new Ducatij()
  function nudge(ticks: number, turn: number) {
    bike.reset()
    for (let i = 0; i < 6 * hz && bike.speed < 32; i++) bike.step(command(1, 0), 0.9)
    expect(bike.speed).toBeGreaterThanOrEqual(32)
    expect(bike.gear).toBe(4)
    let x = 0,
      peak = 0,
      returnDistance = 0,
      oppositeBank = 0,
      release = 0,
      last = 0
    for (let t = 0; t < 3 * hz; t++) {
      bike.step(command(1, t < ticks ? turn : 0), 0.9)
      if (!t) expect(turn * bike.steer).toBeLessThan(0)
      x += (Math.sign(turn) * bike.across) / hz
      if (t + 1 === ticks) release = x
      peak = Math.max(peak, x)
      if (t >= ticks) {
        oppositeBank = Math.max(oppositeBank, -Math.sign(turn) * bike.lean)
        returnDistance = Math.max(returnDistance, peak - x)
      }
      if (Math.abs(bike.across) > 0.05 || Math.abs(bike.lean) > 0.02) last = t + 1
    }
    expect(returnDistance).toBeLessThan(0.01)
    expect(oppositeBank).toBeLessThan(0.02)
    expect(peak - release).toBeLessThan(0.55)
    expect(last - ticks).toBeLessThan(1.35 * hz)
    return x
  }
  const tap = nudge(12, 1)
  expect(tap).toBeGreaterThan(0.06)
  expect(tap).toBeLessThan(0.25)
  expect(nudge(12, -1)).toBeCloseTo(tap, 8)
  const longer = nudge(30, 1)
  expect(nudge(30, -1)).toBeCloseTo(longer, 8)
  expect(longer).toBeGreaterThan(tap)
  expect(longer).toBeLessThan(0.85)
  expect(nudge(30, 0.3)).toBeLessThan(longer)
})

test('A requested reversal can bank the other way immediately after a tap', () => {
  for (const turn of [-1, 1]) {
    const bike = new Ducatij()
    for (let t = 0; t < 6 * hz && bike.speed < 32; t++) bike.step(command(1, 0), 0.9)
    for (let t = 0; t < 30; t++) bike.step(command(1, turn), 0.9)
    expect(turn * bike.lean).toBeGreaterThan(0.25)
    for (let t = 0; t < 42; t++) bike.step(command(1, -turn), 0.9)
    expect(turn * bike.lean).toBeLessThan(-0.2)
    for (let t = 0; t < 36; t++) bike.step(command(1, -turn), 0.9)
    expect(turn * bike.across).toBeLessThan(-0.4)
  }
})

test('A full-lock circle closes under forward power in Nana with traffic and the original road boundaries', () => {
  const ride = new NightRide()
  const b = ride.bike
  const origin = ride.x
  let start = 0,
    heading = 0,
    farthest = 0,
    travelled = 0,
    index = 0,
    input = 0
  for (let t = 0; t < circle.ticks; t++) {
    if (t === circle.commands[index]) {
      input = circle.commands[index + 1] ?? 0
      index += 2
    }
    if (t === 210) {
      expect(b.speed).toBe(0)
      start = ride.s
      heading = b.heading
    }
    const x = ride.x,
      s = ride.s,
      yaw = b.heading
    ride.step(input)
    if (t < 210) continue
    const step = Math.hypot(ride.x - x, ride.s - s)
    if (b.speed < 0 || step > 0.035 || Math.abs(b.heading - yaw) > 0.02)
      throw new Error(`Discontinuous turn at tick ${t}`)
    travelled += step
    farthest = Math.max(farthest, origin - ride.x)
  }
  expect(ride.strikes + ride.recoveries).toBe(0)
  expect(heading - b.heading).toBeGreaterThanOrEqual(2 * Math.PI)
  expect(heading - b.heading).toBeLessThan(2 * Math.PI + 0.02)
  expect(farthest).toBeCloseTo(4, 1)
  expect(travelled).toBeGreaterThan(12)
  expect(Math.hypot(ride.x - origin, ride.s - start)).toBeLessThan(0.4)
  expect(b.speed).toBe(0)
  expect(Math.abs(b.lean)).toBeLessThan(0.01)
})

test('Braking loads and compresses the fork. Reduced adhesion increases stopping distance and denies lift', () => {
  function stop(mu: number) {
    const bike = new Ducatij()
    bike.upright(48.3 / 3.6)
    let distance = 0,
      peak = 0
    for (let tick = 0; tick < 3 * hz; tick++) {
      bike.step(Brake, mu)
      distance += bike.forward / hz
      peak = Math.max(peak, bike.frontCompression)
    }
    expect(bike.speed).toBe(0)
    expect(peak).toBeGreaterThan(0.045)
    expect(peak).toBeLessThanOrEqual(0.081)
    expect(Math.abs(bike.frontCompression)).toBeLessThan(0.0001)
    return distance
  }
  expect(stop(0.7)).toBeGreaterThan(stop(0.82) + 1)
  const dry = new Ducatij(),
    wet = new Ducatij()
  for (let t = 0; t < 180; t++) {
    const input = command(1, 0, Header)
    dry.step(input, 0.94)
    wet.step(input, 0.64)
  }
  expect(wet.pitch).toBe(0)
  expect(dry.frontLoad).toBe(0)
  expect(dry.frontCompression).toBeLessThan(0)
  expect(dry.pitch).toBeGreaterThan(0.3)
})
