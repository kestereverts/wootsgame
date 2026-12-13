import { expect, test } from 'bun:test'
import originalTrace from '../src/bangkok/night-v4.json'
import { recordKey } from '../src/records.ts'
import {
  divided,
  finishLine,
  halfMedian,
  kerb,
  railways,
  startX,
  surfaceGrip,
} from '../src/simulation/avenue.ts'
import { NightRide, railStop } from '../src/simulation/bangkok.ts'
import { Brake, command, Header, Pipe, Recover } from '../src/simulation/commands.ts'
import { hz } from '../src/simulation/harvest.ts'
import { Motorcycle } from '../src/simulation/motorcycle.ts'
import { speedrunSeed, stream } from '../src/simulation/random.ts'
import { Journey, Playback, Recorder, type Replay, readReplay } from '../src/simulation/replay.ts'
import { fullSpeedrun, night } from './bangkok-route.ts'
import { speedrunReplay } from './bus-route.ts'

function drive(replay: Replay, cadence: number) {
  const journey = new Journey(),
    reader = new Playback(replay),
    writer = new Recorder()
  journey.reset(replay.mode, replay.seed, replay.rules)
  const run = journey.ride,
    b = run.bike
  const path = []
  for (let f = 0; f < replay.ticks; f += cadence) {
    for (let i = f; i < Math.min(replay.ticks, f + cadence); i++) {
      const data = reader.input(i)
      writer.record(journey.ticks, data)
      journey.step(data)
      if (journey.ticks !== i + 1 || run.strikes || run.recoveries) throw new Error(`Diverged on tick ${i}`)
      if (journey.leg === 'bangkok' && run.ticks % 60 === 0 && run.ticks) {
        path.push([
          run.ticks,
          run.x,
          run.s,
          b.speed,
          b.lean,
          b.steer,
          b.gear,
          b.pitch,
          b.fork,
          b.rear,
          run.passes,
          run.nextCrossing?.nose,
          run.traffic[15]?.s,
        ])
      }
    }
  }
  expect(journey.finished).toBe(true)
  expect(run.s).toBe(finishLine)
  expect(run.passes).toBeGreaterThan(70)
  expect(run.bestLift).toBeGreaterThan(10)
  expect(run.topSpeed * 3.6).toBeGreaterThan(160)
  expect(run.ticks / hz).toBeGreaterThan(170)
  expect(run.ticks / hz).toBeLessThan(190)
  expect(
    writer.result(journey.field, replay.mode, replay.mode === 'speedrun' ? journey.bus : undefined, run),
  ).toEqual(replay)
  const frozen = JSON.stringify(run)
  journey.step(command(1, -1, Header | Recover))
  expect(JSON.stringify(run)).toBe(frozen)
  return path
}

test('A single keyboard trace completes the last leg and the connected clock at 30, 60 and 120 fps', () => {
  const checkpoints = drive(night, 1)
  expect(drive(night, 4)).toEqual(checkpoints)
  const earlier = speedrunReplay()
  const speedrun = fullSpeedrun(earlier)
  expect(readReplay(speedrun)).toEqual(speedrun)
  expect(drive(speedrun, 2)).toEqual(checkpoints)
  expect(night.rules).toBe(5)
  expect(night.ticks).toBe(22019)
  expect(night.districts).toEqual([3569, 7771, 11977, 15020, 18989, 22019])
  expect(night.passes).toBe(110)
  expect(readReplay(earlier)).toEqual(earlier)
  expect(recordKey('speedrun', speedrunSeed)).not.toBe(recordKey('speedrun', speedrunSeed, 3))
  expect(recordKey('bus', speedrunSeed)).toBe(recordKey('bus', speedrunSeed, 3))
}, 15000)

test('Original Bangkok and full speedrun recordings still use the rules 4 integrator', () => {
  const past = readReplay(originalTrace)
  expect(past.rules).toBe(4)
  expect(past.ticks).toBe(22035)
  expect(past.passes).toBe(108)
  expect(past.districts).toEqual([3585, 7761, 11937, 15007, 18971, 22035])
  expect(drive(fullSpeedrun(speedrunReplay(), past), 2)).toEqual(drive(past, 4))
  for (const mode of ['speedrun', 'bangkok'] as const)
    expect(recordKey(mode, speedrunSeed)).not.toBe(recordKey(mode, speedrunSeed, 4))
  expect(() => readReplay({ ...past, rules: 5 })).toThrow()
  expect(() => readReplay({ ...night, rules: 4 })).toThrow()
}, 15000)

test('Only a matching ride, seed, mode, trace, score and final split can be played back', () => {
  for (const change of [
    { mode: 'bus' },
    { rules: 3 },
    { fieldTicks: 0 },
    { stops: [] },
    { commands: [0, Pipe] },
    { ticks: night.ticks - 1 },
    { passes: 0 },
    { strikes: 2 },
    { wheelieMm: -1 },
    { districts: [] },
    { seed: '88888888888888888888888888888888' },
  ]) {
    expect(() => readReplay({ ...night, ...change })).toThrow()
  }
}, 10000)

test('No hidden roll before launch. The previous race, traffic queues and controls reset on retry', () => {
  const run = new NightRide()
  const initial = JSON.stringify(run)
  for (let t = 0; t < hz; t++) run.step(Recover)
  expect(JSON.stringify(run)).toBe(initial)
  for (let t = 0; t < 1800; t++) run.step(command(1, 0))
  expect(run.strikes).toBeGreaterThan(0)
  run.step(Recover)
  expect(run.bike.speed).toBe(0)
  expect(run.recoveries).toBe(1)
  run.reset()
  expect(JSON.stringify(run)).toBe(initial)
  run.step(0, true)
  expect(run.ticks).toBe(1)
})

test('A live right turn crosses the first opening. Oncoming traffic sends the bike back to the left', () => {
  const r = new NightRide()
  let previous = r.x
  let crossed = false
  for (let i = 0; i < 1102; i++) {
    r.step(command(1, i >= 576 && i < 882 ? 1 : 0, i < 120 ? Header : 0))
    if (previous < 0 && r.x >= 0) {
      expect(divided(r.s)).toBe(false)
      crossed = true
    }
    previous = r.x
    if (i === 1020) {
      expect(r.x).toBeGreaterThan(halfMedian)
      expect(r.strikes).toBe(0)
    }
  }
  expect(crossed).toBe(true)
  expect(r.cause).toBe('car')
  expect(r.x).toBeLessThan(-halfMedian)
  expect(r.recoveries).toBe(1)
  expect(r.ticks).toBe(1102)
})

test('Both pavements remain solid at side streets and each divider holds through a full-lock turn', () => {
  const run = new NightRide()
  run.traffic.length = 0
  for (const side of [-1, 1])
    for (const s of [40, 134, 6450]) {
      for (const turn of [-1, 1]) {
        run.s = s
        run.x = side * 6.92
        run.bike.upright(12)
        for (let i = 0; i < 276; i++) {
          run.step(command(1, turn))
          if (Math.abs(run.x) > kerb || (divided(run.s) && Math.abs(run.x) < halfMedian))
            throw new Error(`Left the avenue on ${run.ticks}`)
        }
        if (turn === side) expect(run.cause).toBe('kerb')
        if (s !== 134) expect(Math.sign(run.x)).toBe(side)
      }
    }
})

test('All train phases at each crossing keep both approaches closed while tracks are occupied', () => {
  for (const crossing of railways()) {
    let covered = 0,
      clear = 0
    for (let t = 0; t < 34 * hz; t++) {
      crossing.setTime(t)
      for (let cm = -1215; cm <= 1215; cm += 5) {
        if (!crossing.spans(cm * 0.01)) continue
        covered++
        if (!crossing.lights || !crossing.blocked)
          throw new Error(`Unprotected crossing at ${crossing.s} m, tick ${t}`)
      }
      if (!crossing.lights) clear++
    }
    expect(covered).toBeGreaterThan(0)
    expect(clear).toBe(20 * hz)
  }
})

test('Hitting a barrier stops the bike. Entering before closure and stopping on the railway meets the train', () => {
  const r = new NightRide()
  r.traffic.length = 0
  r.ticks = 32 * hz
  r.s = 1350 - railStop - 0.01
  r.bike.speed = 41
  r.step(command(1, 0))
  expect(r.cause).toBe('barrier')
  expect(r.bike.speed).toBe(0)
  expect(r.s).toBeCloseTo(1350 - railStop)
  r.s = 1349
  for (let i = 0; i < hz; i++) r.step(Brake)
  expect(r.cause).toBe('train')
  expect(r.s).toBeLessThan(1350 - railStop)
  for (let i = 0; i < 8 * hz; i++) r.step(command(1, 0))
  expect(r.s).toBeGreaterThan(1350)
})

test('Combined tyre grip, countersteer and bank govern lane changes. Releasing input settles without snapping to a lane', () => {
  const r = new NightRide()
  r.traffic.length = 0
  const b = r.bike
  b.speed = 43
  r.step(command(1, 1))
  expect(b.steer).toBeLessThan(0)
  expect(b.yawRate).toBeLessThan(0)
  let peak = 0
  for (let i = 1; i < 5 * hz; i++) {
    r.step(command(1, i < 72 ? 1 : 0))
    peak = Math.max(peak, b.lean)
  }
  expect(r.x - startX).toBeGreaterThan(3.2)
  expect(r.x - startX).toBeLessThan(4.2)
  expect(peak).toBeGreaterThan(0.61)
  expect(Math.abs(b.lean) + Math.abs(b.heading)).toBeLessThan(0.001)
  const braked = new Motorcycle(),
    coast = new Motorcycle(),
    straight = new Motorcycle()
  braked.upright(37)
  coast.upright(37)
  straight.upright(37)
  for (let i = 0; i < 65; i++) {
    braked.step(command(0, 1, Brake), 0.94)
    coast.step(command(0, 1), 0.94)
    straight.step(Brake, 0.94)
  }
  expect(braked.lateral).toBeLessThan(coast.lateral * 0.79)
  expect(braked.lean).toBeLessThan(coast.lean)
  expect(braked.acceleration).toBeLessThan(-5)
  expect(braked.fork).toBeGreaterThan(0.012)
  expect(braked.rear).toBeLessThan(0)
  expect(straight.fork).toBeGreaterThan(0.025)
  expect(straight.speed).toBeLessThan(braked.speed)
})

test('Load transfers off the front only under power. Front freewheels, landing damps and wet paint lengthens braking', () => {
  const b = new Motorcycle()
  for (let i = 0; i < 2 * hz; i++) b.step(Header, 0.94)
  expect(b.pitch).toBe(0)
  for (let i = 0; i < 180; i++) b.step(command(1, 0, Header), 0.94)
  expect(b.frontLoad).toBe(0)
  expect(b.frontTravel).toBeLessThan(b.rearTravel)
  expect(b.pitch).toBeGreaterThan(0.39)
  for (let i = 0; i < 36; i++) b.step(command(1, 1, Header), 0.94)
  expect(b.heading).toBe(0)
  for (let i = 0; i < 240; i++) b.step(command(1, 0), 0.94)
  expect(b.pitch).toBe(0)
  expect(b.frontLoad).toBeGreaterThan(0)
  function stop(mu: number) {
    const bike = new Motorcycle()
    bike.speed = 31
    for (let i = 0; i < hz * 6; i++) bike.step(Brake, mu)
    expect(bike.speed).toBe(0)
    expect(Math.abs(bike.fork)).toBeLessThan(0.0001)
    return bike.rearTravel
  }
  expect(stop(surfaceGrip(startX, 129))).toBeGreaterThan(stop(surfaceGrip(startX, 62)) + 6)
})

test('The starting queues clear all occupied tracks and a hard stop cannot compress the following queue through itself', () => {
  const run = new NightRide()
  const hardStop = '00000000000000000000000000000006'
  for (const seed of [speedrunSeed, hardStop]) {
    run.reset(seed)
    const random = stream(seed, 'test-controls6')
    let input = Brake
    const end = seed === hardStop ? 32000 : 8 * hz
    for (let i = 0; i < end; i++) {
      if (seed === hardStop && i % 30 === 0)
        input = command(
          0.8 + random() * 0.2,
          random() < 0.43 ? 0 : random() < 0.5 ? 1 : -1,
          random() < 0.22 ? Brake : random() < 0.17 ? Header : random() < 0.023 ? Recover : 0,
        )
      run.step(input)
      for (const v of run.traffic) {
        const ahead = run.traffic[v.next]
        if (!ahead || Math.abs(ahead.s - v.s) < ahead.half + v.half)
          throw new Error(`Overlapping queue, seed ${seed}, tick ${run.ticks}, vehicle ${v.id}`)
        for (const t of run.crossings)
          if (Math.abs(t.s - v.s) < v.half + 1.6 && t.spans(v.x))
            throw new Error(`Train contact, seed ${seed}, tick ${run.ticks}, vehicle ${v.id}`)
      }
    }
    expect(run.ticks).toBe(end)
  }
}, 12000)
