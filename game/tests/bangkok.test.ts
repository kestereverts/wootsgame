import { expect, test } from 'bun:test'
import originalTrace from '../src/bangkok/night-v4.json'
import forwardTrace from '../src/bangkok/night-v5.json'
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
import {
  backExtent,
  frontExtent,
  NightRide,
  railStop,
  reverseRules,
  safeRecoveryRules,
} from '../src/simulation/bangkok.ts'
import { Brake, command, Header, Pipe, Recover, steering, throttle } from '../src/simulation/commands.ts'
import { harvestRules, hz, taperedRules } from '../src/simulation/harvest.ts'
import { Motorcycle } from '../src/simulation/motorcycle.ts'
import { speedrunSeed, stream } from '../src/simulation/random.ts'
import {
  currentRules,
  Journey,
  Playback,
  Recorder,
  type Replay,
  readReplay,
  supportsReplay,
} from '../src/simulation/replay.ts'
import { currentNight, currentSpeedrun, fullSpeedrun, night, safeLanding } from './bangkok-route.ts'
import { speedrunReplay } from './bus-route.ts'
import recovery from './fixtures/bangkok-recovery-v6.json'

function drive(replay: Replay, cadence: number, limitSeconds = 190) {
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
  expect(run.ticks / hz).toBeLessThan(limitSeconds)
  expect(
    writer.result(journey.field, replay.mode, replay.mode === 'speedrun' ? journey.bus : undefined, run),
  ).toEqual(replay)
  const frozen = JSON.stringify(run)
  journey.step(command(1, -1, Header | Recover))
  expect(JSON.stringify(run)).toBe(frozen)
  return path
}

test('Rules 16 record the three current jobs on one clock and reproduce the practice ride at 30, 60 and 120 fps', () => {
  const replay = currentSpeedrun()
  expect(currentRules('speedrun')).toBe(16)
  expect(replay.rules).toBe(16)
  expect(replay.fieldTicks).toBe(20699)
  expect(replay.stops).toEqual([1748, 7066, 17997, 29064])
  expect(replay.districts).toEqual([3759, 8273, 12617, 15654, 19715, 22747])
  expect(replay.ticks).toBe(72510)
  expect(replay.strikes).toBe(0)
  expect(replay.passes).toBe(88)
  expect(replay.wheelieMm).toBe(11774)
  for (let i = 1; i < replay.commands.length; i += 2) {
    const data = replay.commands[i] ?? 0
    if (!Number.isInteger(steering(data)) || !Number.isInteger(throttle(data)))
      throw new Error(`Analogue input at tick ${replay.commands[i - 1]}`)
  }
  const checkpoints = drive(currentNight, 1)
  for (const cadence of [1, 2, 4]) expect(drive(replay, cadence)).toEqual(checkpoints)
  expect(readReplay({ ...replay, mode: 'campaign' })).toEqual(replay)
  expect(recordKey(replay.mode, replay.seed)).toBe(`woot.best.1.16.campaign.${replay.seed}`)
  expect(recordKey(replay.mode, replay.seed, 13)).not.toBe(recordKey(replay.mode, replay.seed))
}, 15000)

test('Only issued versions can start and replay in each mode, including old campaign records', () => {
  const journey = new Journey()
  const versions = {
    speedrun: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16],
    practice: [1, 8, 9, 10, 11, 12, 13],
    bus: [2, 3, 15],
    bangkok: [4, 5, 6, 7, 14],
  }
  for (const mode of ['speedrun', 'practice', 'bus', 'bangkok'] as const) {
    expect(versions[mode].at(-1)).toBe(currentRules(mode))
    for (let version = 0; version <= 17; version++) {
      const supported = versions[mode].includes(version)
      expect(supportsReplay(mode, version)).toBe(supported)
      if (!supported) {
        expect(() => journey.reset(mode, speedrunSeed, version)).toThrow('Unsupported replay version')
        expect(() => readReplay({ format: 1, mode, rules: version })).toThrow('Unsupported replay version')
        continue
      }
      journey.reset(mode, speedrunSeed, version)
      if (mode === 'speedrun') {
        expect(journey.field.version).toBe(version === 16 ? 13 : version < 8 ? 1 : version)
        expect(journey.bus.version).toBe(version === 16 ? 15 : version === 2 ? 2 : 3)
        if (version >= 4) expect(journey.ride.version).toBe(version === 16 ? 14 : Math.min(version, 7))
      }
    }
  }
  for (const rules of [14, 15])
    expect(() => readReplay({ format: 1, mode: 'campaign', rules })).toThrow('Unsupported replay version')
})

test('A single keyboard trace completes the last leg and the connected clock at 30, 60 and 120 fps', () => {
  const checkpoints = drive(night, 1)
  expect(drive(night, 4)).toEqual(checkpoints)
  const earlier = speedrunReplay()
  const speedrun = fullSpeedrun(earlier)
  expect(readReplay(speedrun)).toEqual(speedrun)
  expect(drive(speedrun, 2)).toEqual(checkpoints)
  expect(night.rules).toBe(7)
  expect(drive(readReplay({ ...night, rules: reverseRules }), 4)).toEqual(checkpoints)
  expect(night.ticks).toBe(22019)
  expect(night.districts).toEqual([3569, 7771, 11977, 15020, 18989, 22019])
  expect(night.passes).toBe(110)
  expect(readReplay(earlier)).toEqual(earlier)
  expect(recordKey('speedrun', speedrunSeed)).not.toBe(recordKey('speedrun', speedrunSeed, 3))
  expect(recordKey('bus', speedrunSeed)).toBe(recordKey('bus', speedrunSeed, 15))
}, 15000)

test('Rules 5 records keep their forward-only controls and keys', () => {
  const past = readReplay(forwardTrace)
  expect(past.rules).toBe(5)
  expect(drive(fullSpeedrun(speedrunReplay(), past), 2)).toEqual(drive(past, 4))
  for (const mode of ['speedrun', 'bangkok'] as const)
    expect(recordKey(mode, speedrunSeed)).not.toBe(recordKey(mode, speedrunSeed, 5))
}, 15000)

test('A brake, reverse and relaunch in Talat Noi replay through the finish at three render rates', () => {
  const trace = {
    ...night,
    ticks: 23179,
    passes: 102,
    districts: [3569, 7771, 11977, 15020, 18989, 23179],
    commands: [...night.commands, 21400, command(-1, 0), 22360, command(1, 0)],
  }
  const checkpoints = drive(readReplay(trace), 1, 194)
  expect(drive(readReplay({ ...trace, rules: reverseRules }), 2, 194)).toEqual(checkpoints)
  expect(checkpoints.some((row) => (row[3] ?? 0) < -1.6)).toBe(true)
  for (const stride of [2, 4]) expect(drive(trace, stride, 194)).toEqual(checkpoints)
  expect(() => readReplay({ ...trace, rules: 5 })).toThrow()
}, 15000)

test('Reverse stops at the start, divider, traffic behind and the far railway gate', () => {
  const ride = new NightRide()
  ride.traffic.length = 0
  const back = command(-1, 0)
  const reverse = (count: number) => {
    for (let i = 0; i < count; i++) ride.step(back)
  }
  reverse(hz)
  expect(ride.s).toBe(0)
  expect(ride.bike.speed).toBe(0)
  expect(ride.bike.rearTravel).toBe(0)
  ride.s = 120
  ride.x = 0
  reverse(2 * hz)
  expect(ride.cause).toBe('median')
  expect(ride.s).toBeGreaterThan(119 + backExtent)
  expect(ride.x).toBe(0)
  ride.x = startX
  ride.s = 1357
  ride.ticks = 32 * hz
  reverse(hz)
  expect(ride.cause).toBe('barrier')
  expect(ride.s).toBeCloseTo(1356.2 + backExtent)
  ride.reset()
  const car = ride.traffic.find((v) => v.direction === 1 && v.lane === startX)
  if (!car) throw new Error('Missing following vehicle')
  ride.traffic.length = 0
  ride.traffic.push(car)
  car.s = 20
  car.speed = car.desired = 0
  ride.s = car.s + car.half + 1.5
  reverse(2 * hz)
  expect(ride.cause).toBe(car.shape === 'scooter' ? 'scooter' : 'car')
  expect(ride.s - car.s).toBeCloseTo(car.half + backExtent, 8)
  expect(car.s).toBe(20)
  expect(car.speed).toBeGreaterThanOrEqual(0)
})

test('From rules 6 the bike walks back. Braking holds it, and both wheels roll with the bike', () => {
  for (const version of [4, 5, 6, 7]) {
    const r = new NightRide()
    r.reset(speedrunSeed, version)
    r.traffic.length = 0
    r.s = 40
    for (let i = 0; i < hz; i++) r.step(command(-1, 0, Brake))
    expect(r.s).toBe(40)
    for (let i = 0; i < hz; i++) r.step(command(-0.5, 0, Header))
    if (version < 6) {
      expect(r.bike.speed).toBe(0)
      expect(r.s).toBe(40)
      continue
    }
    expect(r.bike.speed).toBeCloseTo((-63 / 127) * 1.65, 8)
    expect(r.bike.pitch).toBe(0)
    expect(r.bike.rearTravel).toBeCloseTo(r.s - 40, 8)
    expect(r.bike.frontTravel).toBeCloseTo(r.bike.rearTravel, 8)
    for (let i = 0; i < hz; i++) r.step(0)
    expect(r.bike.speed).toBe(0)
    const stopped = r.s
    for (let i = 0; i < hz; i++) r.step(Brake)
    expect(r.s).toBe(stopped)
  }
})

test('Every reverse and steering command from rest rolls back under control and stops on release', () => {
  const ride = new NightRide()
  ride.traffic.length = 0
  const bike = ride.bike
  for (let drive = 1; drive <= 127; drive++) {
    for (let turn = -127; turn <= 127; turn++) {
      ride.s = 90
      ride.x = startX
      bike.reset()
      const input = command(-drive / 127, turn / 127, Header)
      ride.step(input | Brake)
      if (ride.s !== 90 || bike.speed !== 0) throw new Error(`Brake released on command ${input}`)
      for (let tick = 0; tick < hz; tick++) {
        const last = ride.s
        ride.step(input)
        if (!(ride.s < last && bike.speed >= -1.65 && bike.pitch === 0 && Math.abs(bike.heading) <= 0.58))
          throw new Error(`Invalid reverse on command ${input}, tick ${tick}`)
      }
      if (Math.sign(ride.x - startX) !== Math.sign(turn) || !(bike.frontTravel < 0 && bike.rearTravel < 0))
        throw new Error(`Invalid wheel travel on command ${input}`)
      for (let tick = 0; tick < 34; tick++) ride.step(0)
      if (bike.speed !== 0) throw new Error(`Rolled after release on command ${input}`)
    }
  }
  expect(ride.strikes).toBe(0)
  expect(ride.recoveries).toBe(0)
})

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

test('A rules 7 right turn crosses the first opening. Oncoming traffic sends the bike back to the left', () => {
  const r = new NightRide()
  r.reset(speedrunSeed, safeRecoveryRules)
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
  r.reset(speedrunSeed, safeRecoveryRules)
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

function crowded(ride: NightRide) {
  return ride.traffic.some(
    (v) =>
      Math.abs(v.x - ride.x) < v.width + 0.397 &&
      v.s + v.half > ride.s - backExtent &&
      v.s - v.half < ride.s + frontExtent,
  )
}

test('Recovery checks the start lanes and stays in place if all five are occupied', () => {
  for (const version of [reverseRules, safeRecoveryRules])
    for (const request of [1200, 4099]) {
      const ride = new NightRide()
      ride.reset(speedrunSeed, version)
      for (let i = 0; i < request; i++) ride.step(i < 80 ? command(1, 0) : Brake)
      const stopped = ride.s
      expect(stopped).toBeCloseTo(3.18, 2)
      ride.step(Recover)
      expect(ride.s).toBe(request === 4099 && version === safeRecoveryRules ? stopped : 0)
      expect(crowded(ride)).toBe(version === reverseRules)
      expect(ride.bike.speed).toBe(0)
      for (let i = 0; i < hz; i++) ride.step(0)
      expect(ride.strikes).toBe(version === reverseRules ? 1 : 0)
      expect(ride.recoveries).toBe(1)
      expect(ride.ticks).toBe(request + 1 + hz)
    }
})

test('A train hit clears a waiting queue without adding a car impact under rules 7', () => {
  for (const version of [reverseRules, safeRecoveryRules])
    for (const x of [-10.4, -6.9, -3.4]) {
      const ride = new NightRide()
      ride.reset(speedrunSeed, version)
      for (let i = 0; i < 1500; i++) ride.step(Brake)
      ride.s = 1349.5
      ride.x = x
      for (let i = 1500; i < 4200 && ride.cause !== 'train'; i++) ride.step(Brake)
      expect(ride.cause).toBe('train')
      expect(ride.ticks).toBeGreaterThan(3800)
      expect(ride.s).toBeLessThan(1350 - railStop)
      const hit = ride.strikes
      if (version === reverseRules) {
        expect(crowded(ride)).toBe(true)
        expect(ride.recoveries).toBe(0)
      } else {
        expect(crowded(ride)).toBe(false)
        expect(ride.recoveries).toBe(1)
        expect(ride.x).toBeLessThan(-halfMedian)
      }
      for (let i = 0; i < 2 * hz; i++) ride.step(Brake)
      expect(ride.strikes - hit).toBe(version === reverseRules ? 1 : 0)
    }
})

test('The same train collision finishes with separate rules 6 and 7 scores and record keys', () => {
  const previous = readReplay(recovery)
  expect(previous.rules).toBe(reverseRules)
  expect(previous.ticks).toBe(70357)
  expect(() => readReplay({ ...recovery, rules: safeRecoveryRules })).toThrow()
  expect(readReplay(safeLanding)).toEqual(safeLanding)
  for (const mode of ['speedrun', 'bangkok'] as const)
    expect(recordKey(mode, speedrunSeed)).not.toBe(recordKey(mode, speedrunSeed, recovery.rules))
}, 15000)

test('Connected replays keep each Gutland rules version and its own record key', () => {
  const keys = new Set<string>()
  for (let version = taperedRules; version <= harvestRules; version++) {
    const run = fullSpeedrun(speedrunReplay(version))
    expect(run.rules).toBe(version)
    expect(readReplay({ ...run, mode: 'campaign' })).toEqual(run)
    keys.add(recordKey(run.mode, run.seed, run.rules))
  }
  expect(keys.size).toBe(harvestRules - taperedRules + 1)
}, 15000)
