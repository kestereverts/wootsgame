import { expect, test } from 'bun:test'
import { history, slots, Wake } from '../src/bangkok/wake.ts'
import { divided, halfMedian, kerb, startX } from '../src/simulation/avenue.ts'
import { NightRide, safeRecoveryRules } from '../src/simulation/bangkok.ts'
import { Brake, command, Header, Recover } from '../src/simulation/commands.ts'
import { hz } from '../src/simulation/harvest.ts'
import { Motorcycle } from '../src/simulation/motorcycle.ts'
import { speedrunSeed, stream } from '../src/simulation/random.ts'
import { filmDepth, wetFriction } from '../src/simulation/water.ts'
import weave from './fixtures/bangkok-return-v5.json'

test('Straight launch, wet traction and shift cuts use physical wheel speeds', () => {
  const run = new NightRide()
  run.reset(speedrunSeed, safeRecoveryRules)
  run.traffic.length = 0
  let hundred = 0,
    cruise = 0,
    gear = 1,
    spin = 0
  for (let i = 0; i < 15 * hz; i++) {
    run.step(command(1, 0))
    const b = run.bike
    if (!hundred && b.speed >= 100 / 3.6) hundred = run.ticks
    if (!cruise && b.speed >= 160 / 3.6) cruise = run.ticks
    if (!(b instanceof Motorcycle)) throw new Error('Legacy motor')
    spin = Math.max(spin, b.rearSpeed - b.speed)
    if (b.gear !== gear) {
      expect(b.shift).toBeGreaterThan(0)
      expect(b.gear).toBe(gear + 1)
      gear = b.gear
    }
  }
  expect(hundred).toBe(492)
  expect(cruise).toBe(904)
  expect(gear).toBe(6)
  expect(spin).toBeGreaterThan(0.1)
  expect(run.x).toBe(startX)
  expect(run.bestLift).toBe(0)
  expect(run.bike.rearTravel).toBeGreaterThan(run.s)
  expect(run.bike.frontTravel).toBeLessThan(run.s)
})

test('Surface water is spatial, drops away under the flyover and changes braking', () => {
  let most = 0,
    least = 1,
    covered = 0
  for (let i = 0; i < 1920; i++) {
    const s = i / 4
    for (let x = -(kerb - 0.41); x < -halfMedian - 0.41; x += 0.29) {
      const mm = filmDepth(x, s) * 1000
      most = Math.max(most, mm)
      least = Math.min(least, mm)
      covered = Math.max(covered, filmDepth(x, 2540 + 0.47 * s) * 1000)
      if (wetFriction(x, s, 45) > wetFriction(x, s, 10)) throw new Error('Gain in grip at speed')
    }
  }
  expect(most).toBeGreaterThan(1.35)
  expect(least).toBeLessThan(0.145)
  expect(covered).toBeLessThan(0.23)
  expect(wetFriction(-6.24, 129, 20)).toBeLessThan(0.83)
  function stop(mu: number) {
    const b = new Motorcycle()
    b.upright(31)
    let s = 0
    for (let i = 0; i < 7 * hz; i++) {
      b.step(Brake, mu)
      s += b.forward / hz
    }
    expect(b.speed).toBe(0)
    expect(b.frontSpeed + b.rearSpeed).toBe(0)
    expect(Math.abs(b.fork) + Math.abs(b.rear)).toBeLessThan(0.0001)
    return s
  }
  expect(stop(0.7)).toBeGreaterThan(stop(0.94) + 12)
})

test('Steering is mirror symmetric. Low adhesion denies lift, and neither input can force the airborne front wheel to steer', () => {
  const a = new Motorcycle(),
    b = new Motorcycle(),
    dry = new Motorcycle(),
    wet = new Motorcycle()
  a.upright(36)
  b.upright(36)
  for (let i = 0; i < 3 * hz; i++) {
    const key = i < 68 ? 0.8 : i < 170 ? -0.4 : 0
    const action = i > 186 && i < 263 ? Brake : 0
    a.step(command(1, key, action), 0.82, 0.94)
    b.step(command(1, -key, action), 0.82, 0.94)
    if (Math.abs(a.across + b.across) + Math.abs(a.lean + b.lean) + Math.abs(a.forward - b.forward) > 1e-10)
      throw new Error(`Asymmetric at ${i}`)
    const data = command(1, i > 145 ? 0.42 : 0, Header)
    dry.step(data, 0.946)
    wet.step(data, 0.64)
  }
  expect(wet.pitch).toBe(0)
  expect(dry.pitch).toBeGreaterThan(0.35)
  expect(dry.heading).toBe(0)
  expect(dry.frontSide).toBe(0)
  expect(dry.frontLoad).toBe(0)
  expect(dry.frontSpeed).toBeLessThan(dry.rearSpeed)
})

test('Per-axle traction stays bounded through 576,000 ticks of mixed surfaces, reversals, braking and throttle', () => {
  const rand = stream(speedrunSeed, 'roll and slip')
  let ticks = 0
  for (const speed of [0, 4, 9, 23, 37, 47]) {
    for (const front of [0.58, 0.72, 0.92, 0.975])
      for (const rear of [0.58, 0.74, 0.96, 0.98]) {
        const b = new Motorcycle()
        b.upright(speed)
        let control = 0
        for (let i = 0; i < 6000; i++) {
          if (i % 27 === 0)
            control = command(
              rand() < 0.25 ? 0 : 1,
              rand() < 0.22 ? 0 : rand() < 0.5 ? 1 : -1,
              rand() < 0.23 ? Brake : rand() < 0.25 ? Header : 0,
            )
          b.step(control, rear, front)
          if (
            !(
              b.grip >= 0 &&
              b.grip <= 1 + 1e-10 &&
              b.speed >= 0 &&
              b.frontLoad >= 0 &&
              b.frontLoad <= 272 * 9.81 &&
              Math.abs(b.heading) < 0.63 &&
              Math.abs(b.rollRate) < 3 &&
              Math.abs(b.pitch) < 0.78
            )
          )
            throw new Error(`Lost balance ${speed} m/s, front ${front}, rear ${rear}, tick ${i}`)
          ticks++
        }
      }
  }
  expect(ticks).toBe(576000)
})

test('Spray stays at its emission point through a turn, loses the lifted front contact and clears on recovery', () => {
  const r = new NightRide(),
    wake = new Wake()
  r.traffic.length = 0
  for (let i = 0; i < hz; i++) {
    r.step(command(1, 0, Header))
    wake.trace(r)
  }
  const i = 4 * hz,
    stride = 4 * history
  expect(wake.samples[i]).toBeCloseTo(r.x, 4)
  expect(wake.samples[i + 1]).toBeCloseTo(-r.s, 4)
  expect(wake.samples[i + stride]).toBeGreaterThan(0)
  expect(wake.samples[i + stride + 2]).toBe(0)
  expect(wake.tracks.some(Boolean)).toBe(true)
  const born = wake.samples.slice(i, i + 4)
  for (let j = 0; j < 90; j++) {
    r.step(command(1, 1))
    wake.trace(r)
  }
  expect(wake.samples.slice(i, i + 4)).toEqual(born)
  expect(wake.samples.length).toBe((3 * slots + 1) * stride)
  r.step(Recover)
  wake.trace(r)
  expect(wake.samples.slice(i, i + 4)).toEqual(new Float32Array(4))
  r.reset()
  wake.trace(r)
  expect(wake.samples.some(Boolean)).toBe(false)
  expect(wake.tracks.some(Boolean)).toBe(false)
})

test('The far nose of a divider stops an unfinished crossover without jumping to the next opening', () => {
  const run = new NightRide()
  run.traffic.length = 0
  run.x = 0
  run.s = 179.18
  run.bike.upright(19)
  run.step(command(1, 0))
  expect(run.cause).toBe('median')
  expect(run.s).toBeLessThan(179.25)
  expect(run.bike.speed).toBe(0)
  run.s = 119.1
  run.x = 0
  run.step(command(1, 0))
  expect(run.s).toBeLessThan(120)
})
test('The first two openings allow a clean out-and-back pass against live traffic', () => {
  const run = new NightRide(),
    crossed: number[] = []
  run.reset(speedrunSeed, safeRecoveryRules)
  let index = 0,
    held = 0
  for (let i = 0; i < weave.ticks; i++) {
    if (i === weave.commands[index]) {
      held = weave.commands[index + 1] ?? 0
      index += 2
    }
    const sign = Math.sign(run.x)
    run.step(held)
    if (sign !== Math.sign(run.x)) {
      expect(divided(run.s)).toBe(false)
      crossed.push(run.ticks)
    }
    if (run.s > 184 && run.s < 416 && run.x < halfMedian)
      throw new Error(`Wrong side of the solid median at ${i}`)
  }
  expect(crossed).toEqual([864, 1975])
  expect(run.strikes + run.recoveries).toBe(0)
  expect(run.s).toBeCloseTo(528.255, 2)
  expect(run.x).toBeLessThan(-halfMedian)
})
