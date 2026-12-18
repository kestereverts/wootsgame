import { expect, test } from 'bun:test'
import recorded from '../src/city/line-10-v2.json'
import { instruction } from '../src/city/navigation.ts'
import { stationApron } from '../src/city/quarters.ts'
import { recordKey } from '../src/records.ts'
import { angle } from '../src/simulation/articulation.ts'
import {
  alignedDoors,
  Bus,
  doorTime,
  lowerTime,
  maximumGap,
  minimumGap,
  originalRouteRules,
  riseTime,
  routeRules,
  serviceSpeed,
  signalState,
  signalZ,
} from '../src/simulation/bus.ts'
import { Brake, command, Header, Horn, Pipe, Recover, validCommand } from '../src/simulation/commands.ts'
import { hz } from '../src/simulation/harvest.ts'
import { frontDoor, Passengers, rearDoor } from '../src/simulation/passengers.ts'
import { Journey, Playback, Recorder, type Replay, readReplay } from '../src/simulation/replay.ts'
import { halfRoad, roadDistance, roadLength, route, stopBox, stops } from '../src/simulation/streets.ts'
import { text } from '../src/text.ts'
import { Batch } from '../src/world/mesh.ts'
import { busDrive, busReplay, speedrunReplay } from './bus-route.ts'
import { fieldRun } from './route.ts'

function step(b: Bus, ticks: number, signal = 0) {
  for (let i = 0; i < ticks; i++) b.step(signal, true)
}
function park(stop: number, version = routeRules) {
  const b = new Bus()
  b.reset(version)
  b.stop = stop
  b.x = b.target.x
  b.z = b.target.z
  b.body.tail = b.body.h = b.target.h
  b.step(0, true)
  return b
}
test('Rules 2 still require a separate kneel request and an interlocked close', () => {
  const b = new Bus()
  b.reset(originalRouteRules)
  b.step(0)
  b.step(Recover)
  expect(b.ticks).toBe(0)
  expect(b.aligned).toBe(3)
  expect(b.eligible).toBe(0)
  b.step(Header)
  expect(b.refused).toBe(1)
  b.step(Pipe)
  expect(b.service).toBe('lowering')
  const x = b.x,
    z = b.z
  step(b, lowerTime - 1, command(1, 1, Recover))
  expect(b.service).toBe('lowering')
  b.step(Header)
  expect(b.kneel).toBe(1)
  expect(b.stepHeight).toBe(120)
  expect(b.doors).toBe(3)
  step(b, doorTime - 1, command(-1, -1, Pipe))
  expect(b.door).toBe((doorTime - 1) / doorTime)
  expect(b.passengers.aboard).toBe(0)
  b.step(Header)
  expect(b.closeQueued).toBe(true)
  expect(b.service).toBe('boarding')
  step(b, 239, command(1, 1, Recover | Pipe))
  expect(b.passengers.aboard).toBe(6)
  b.step(0)
  expect(b.passengers.aboard).toBe(8)
  expect(b.service).toBe('closing')
  step(b, doorTime, command(1, 0))
  expect(b.service).toBe('rising')
  expect(b.door).toBe(0)
  step(b, riseTime, command(1, 0, Header | Recover))
  expect([b.x, b.z, b.recoveries, b.kneel, b.stop, b.body.speed]).toEqual([x, z, 0, 0, 1, 0])
  b.step(command(1, 0))
  expect(b.body.speed).toBeGreaterThan(0)
  b.reset()
  expect(b).toEqual(new Bus())
})

test('All four platform heights, manual kneeling, heading and the single-door fallback', () => {
  for (const b of [park(0), park(1), park(2), park(3)]) {
    expect(b.stepHeight).toBe([200, 140, 160, 100][b.stop] ?? 0)
    expect(b.eligible).toBe([0, 3, 0, 3][b.stop] ?? 0)
    b.step(Pipe)
    step(b, lowerTime)
    if (b.stop === 3) {
      expect(b.kneel).toBe(0)
      expect(b.refused).toBeGreaterThan(0)
      expect(b.service).toBe('driving')
    } else {
      expect(b.service).toBe('lowered')
      expect(b.stepHeight).toBe([120, 60, 80][b.stop] ?? 0)
      b.step(Pipe)
      step(b, riseTime)
      expect(b.service).toBe('driving')
      expect(b.stop).toBe(b.target.index)
    }
    const p = b.target,
      k = p.kerb
    expect(alignedDoors(p.x - 9 * Math.sin(p.h), p.z + 9 * Math.cos(p.h), p.h, p.h, k)).toBe(frontDoor)
    expect(alignedDoors(p.x + 8 * Math.sin(p.h), p.z - 8 * Math.cos(p.h), p.h, p.h, k)).toBe(rearDoor)
    expect(alignedDoors(p.x, p.z, p.h, p.h + 0.18, k)).toBe(3)
    expect(alignedDoors(p.x, p.z, p.h, p.h + 0.36, k)).toBe(frontDoor)
    expect(alignedDoors(p.x, p.z, p.h + 0.21, p.h, k)).toBe(rearDoor)
    for (const gap of [minimumGap - 0.003, maximumGap + 0.003]) {
      const x = k.x - (1.275 + gap) * Math.cos(p.h),
        z = k.z - (1.275 + gap) * Math.sin(p.h)
      expect(alignedDoors(x, z, p.h, p.h, k)).toBe(0)
    }
  }
})

test('One door command serves each height and a manual kneel still works', () => {
  for (let i = 0; i < 4; i++) {
    const b = park(i)
    const lower = i === 0 || i === 2
    b.step(Header)
    expect(b.service).toBe(lower ? 'lowering' : 'opening')
    if (lower) step(b, lowerTime)
    expect(b.kneel).toBe(Number(lower))
    expect(b.service).toBe('opening')
    expect(b.doors).toBe(3)
    step(b, doorTime)
    expect(b.service).toBe('boarding')
  }
  const b = park(3)
  b.step(Header | Pipe)
  expect(b.service).toBe('opening')
  expect(b.kneel).toBe(0)
})

test('All four amber bays accept a kerb touch, a wide stop and a slightly crooked arrival', () => {
  for (const p of stops) {
    const c = Math.cos(p.h),
      s = Math.sin(p.h)
    const placement = (gap: number, along = 0, yaw = 0, tail = 0, kneel = 0) =>
      alignedDoors(
        p.kerb.x - (1.275 + gap) * c + along * s,
        p.kerb.z - (1.275 + gap) * s - along * c,
        p.h + yaw,
        p.h + tail,
        p.kerb,
        kneel,
      )
    for (const gap of [0, 0.001, 0.5595, 0.7, 0.95, 1.1]) {
      for (const along of [-6, -4, 0, 4, 6]) {
        expect(placement(gap, along)).toBe(3)
        expect(placement(gap, along, 0, 0, 1)).toBe(3)
      }
    }
    expect(placement(1.6, 0, 0.1, 0.02)).toBe(frontDoor)
    expect(placement(1.6, 0, -0.01, -0.05)).toBe(rearDoor)
    expect(placement(1.4, 0, 0.135, 0.21)).toBe(frontDoor)
    expect(placement(1.35, 0, 0, -0.25)).toBe(rearDoor)
    expect(placement(1.8)).toBe(frontDoor)
    expect(placement(1.8, 11)).toBe(rearDoor)
    expect(placement(stopBox.width - 1.275 + 0.1)).toBe(0)
    expect(placement(0.145, 19)).toBe(0)
    expect(placement(0.145, -19)).toBe(0)
    expect(placement(0.145, 0, Math.PI, Math.PI)).toBe(0)
    expect(placement(1.55, 0, 0.4, 0.4)).toBe(0)
  }
})

test('A request during the last metres of braking stops the bus before service and rechecks the landing', () => {
  for (const speed of [serviceSpeed, -0.65]) {
    const b = park(2)
    b.body.speed = speed
    b.step(Header)
    expect(b.service).toBe('stopping')
    for (let i = 0; i < hz && b.body.speed; i++) {
      expect(b.kneel).toBe(0)
      expect(b.door).toBe(0)
      b.step(0)
    }
    expect(b.body.speed).toBe(0)
    expect(b.service).toBe('lowering')
    const z = b.z
    step(b, lowerTime + doorTime)
    expect(b.z).toBe(z)
    expect(b.service).toBe('boarding')
  }
  const fast = park(1)
  fast.body.speed = serviceSpeed + 0.1
  fast.step(Brake | Header)
  step(fast, hz, Brake)
  expect(fast.service).toBe('driving')
  expect(fast.door).toBe(0)
  const past = park(1)
  past.z -= 18.4
  past.body.speed = serviceSpeed
  past.step(0)
  past.step(Header)
  step(past, hz)
  expect(past.missed).toBe(true)
  expect(past.service).toBe('driving')
  expect(past.door).toBe(0)
})

test('The same wide stop which failed in rules 2 now boards and departs through one door', () => {
  for (const version of [originalRouteRules, routeRules]) {
    const b = park(0, version)
    b.x -= 1.5
    b.step(0)
    b.step(Header)
    if (version === originalRouteRules) {
      expect(b.service).toBe('driving')
      expect(b.aligned).toBe(0)
      continue
    }
    expect(b.aligned).toBe(frontDoor)
    b.step(Header)
    step(b, lowerTime + doorTime - 1)
    expect(b.doors).toBe(frontDoor)
    expect(b.closeQueued).toBe(true)
    step(b, 18 * hz)
    expect(b.stop).toBe(1)
    expect(b.service).toBe('driving')
    expect(b.passengers.aboard).toBe(8)
  }
})

test('Every pre-latch close request during the 96 opening and 240 boarding ticks waits for both thresholds', () => {
  for (let requested = 1; requested <= doorTime + 240; requested++) {
    const b = new Bus()
    b.step(Pipe | Header)
    step(b, lowerTime)
    step(b, requested - 1)
    b.step(Header | Recover | Pipe)
    step(b, doorTime + 240 - requested)
    if (
      b.service !== 'closing' ||
      b.door !== 1 ||
      b.passengers.remaining ||
      b.passengers.aboard !== 8 ||
      b.recoveries
    )
      throw new Error(`Unsafe closure at ${requested}`)
  }
  const b = new Bus()
  b.step(Pipe | Header)
  step(b, lowerTime + doorTime + 360)
  expect(b.service).toBe('boarding')
  expect(b.passengers.remaining).toBe(0)
  b.step(Header)
  expect(b.service).toBe('closing')
})

test('All 81 combinations of usable doors at the four stops preserve capacity and alighting priority', () => {
  let worst = 0
  for (let choices = 0; choices < 81; choices++) {
    const p = new Passengers()
    let tick = 1
    const occupied = new Set<number>()
    for (let stop = 0; stop < 4; stop++) {
      const doors = 1 + (Math.floor(choices / 3 ** stop) % 3)
      const opening = tick + doorTime
      p.queue(stop, doors, tick, doorTime, stop === 1 ? 84 : 60, 0, 0, 0)
      const queue = p.riders.filter((r) => r.event === stop).sort((a, b) => a.end - b.end)
      const last = [0, opening, opening]
      const boarding = [false, false, false]
      for (const r of queue) {
        if (!(r.door & doors) || r.start < (last[r.door] ?? 0) || r.end - r.start !== (stop === 1 ? 84 : 60))
          throw new Error('Threshold collision')
        if (r.board === stop) {
          boarding[r.door] = true
          if (occupied.has(r.seat)) throw new Error('Occupied seat')
          occupied.add(r.seat)
        } else if (boarding[r.door] || !occupied.delete(r.seat)) throw new Error('Alighting out of order')
        last[r.door] = r.end
        worst = Math.max(worst, r.walk)
      }
      for (; tick <= Math.max(...last); tick++) p.cross(stop, tick)
      expect(p.remaining).toBe(0)
      expect(p.aboard).toBe(occupied.size)
      expect(p.aboard).toBe([8, 22, 20, 0][stop] ?? 0)
    }
  }
  expect(worst).toBeGreaterThan(9 * hz)
})

test('Line 10 distinguishes each kerb contact from the joint limit and road ends', () => {
  for (const [x, z, h, tail, speed, reason] of [
    [4.99, 90, 0.013, 0, 6, 'frontRight'],
    [-4.99, 90, -0.013, 0, 6, 'frontLeft'],
    [4.99, 90, 0, -0.058, -1, 'rearRight'],
    [-4.99, 90, 0, 0.058, -1, 'rearLeft'],
    [1, 115, 0, 0.83999, -0.5, 'jointLimit'],
    [2, 155.44, 0, 0, -4, 'roadEnd'],
  ] as const) {
    const b = new Bus()
    b.stop = 1
    b.x = x
    b.z = z
    b.body.h = h
    b.body.tail = tail
    b.body.speed = speed
    b.step(command(Math.sign(speed), 0))
    expect(b.impact).toBe(1)
    expect(b.obstruction).toBe(reason)
    expect(b.collisionTick).toBe(reason === 'jointLimit' ? 0 : 1)
    for (const lang of ['en', 'lb'] as const)
      expect(instruction(b, text(lang), 'keyboard')).toBe(text(lang)[reason])
    b.step(Recover)
    expect(b.obstruction).toBeUndefined()
    expect(b.collisionTick).toBe(0)
  }
})
test('Traffic contact names the obstacle and clears on restart', () => {
  const b = new Bus()
  const car = b.traffic[1]
  if (!car) throw new Error('Empty street')
  b.stop = 1
  b.x = -2.85
  b.z = 112
  b.body.speed = 4
  Object.assign(car, { x: -2.85, z: 99.38, h: 0, s: 64.62 })
  b.step(command(1, 0))
  expect(b.obstruction).toBe('trafficHit')
  expect(b.collisionTick).toBe(1)
  expect(instruction(b, text('en'), 'keyboard')).toBe(text('en').trafficHit)
  b.reset()
  expect(b.obstruction).toBeUndefined()
})
test('Speed and yaw interlocks, red signal, recovery and collision with a parked coach', () => {
  const b = park(1)
  b.step(command(1, 0))
  b.step(Pipe | Header | command(1, 0))
  expect(b.service).toBe('driving')
  expect(b.refused).toBe(b.ticks)
  b.step(Recover)
  expect(b.body.speed).toBe(0)
  expect(b.recoveries).toBe(1)
  const c = park(3)
  c.x = 532
  c.z = signalZ - 10.459
  c.body.tail = c.body.h = Math.PI
  c.ticks = hz * 18
  expect(signalState(c.ticks)).toBe('red')
  step(c, 90, command(1, 0))
  expect(c.redLight).toBe(true)
  expect(c.collisionTick).toBe(0)
  expect(instruction(c, text('en'), 'keyboard')).toBe(text('en').redLight)
  expect(c.z + 10.45).toBeLessThanOrEqual(signalZ)
  step(c, 5 * hz, command(1, 0))
  expect(c.z + 10.45).toBeGreaterThan(signalZ)
  const d = park(3)
  d.x -= 73
  step(d, 5 * hz, command(1, 0))
  expect(d.impact).toBeGreaterThan(0)
  expect(d.collisionTick).toBe(d.impact)
  expect(instruction(d, text('en'), 'keyboard')).toBe(text('en').parkedCoach)
  expect(d.body.speed).toBe(0)
  const f = park(1)
  f.z -= 19
  f.step(0)
  expect(f.missed).toBe(true)
  f.step(Recover)
  expect(f.along).toBeCloseTo(-25)
  expect(f.missed).toBe(false)
})

function sample(replay: Replay, perFrame: number) {
  const journey = new Journey(),
    inputs = new Playback(replay),
    writer = new Recorder()
  journey.reset(replay.mode, replay.seed, replay.rules)
  const snapshots: number[][] = []
  let peak = 0
  for (let frame = 0; frame < replay.ticks; frame += perFrame) {
    for (let i = frame; i < Math.min(replay.ticks, frame + perFrame); i++) {
      const input = inputs.input(i)
      writer.record(i, input)
      journey.step(input)
      const bus = journey.bus,
        b = bus.body
      if (journey.ticks !== i + 1 || bus.impact || bus.recoveries)
        throw new Error(`Unexpected motion at tick ${i}`)
      peak = Math.max(peak, Math.abs(angle(b.h - b.tail)))
      if (bus.service === 'boarding' && Math.abs(b.pitch) * 9 > 0.00035)
        throw new Error(`Dived door sill at ${i}`)
      if (bus.ticks > 0 && bus.ticks % 60 === 0)
        snapshots.push([
          bus.x,
          bus.z,
          b.h,
          b.tail,
          b.speed,
          bus.eligible,
          bus.stepHeight,
          bus.passengers.aboard,
          bus.horn,
        ])
    }
  }
  expect(journey.finished).toBe(true)
  expect(peak).toBeGreaterThan(0.15)
  expect(peak).toBeLessThanOrEqual(0.84)
  expect(writer.result(journey.field, replay.mode, journey.bus)).toEqual(replay)
  const b = journey.bus
  const last = Math.max(...b.passengers.riders.map((r) => r.end))
  expect(last).toBe(b.ticks)
  expect(b.door).toBe(1)
  expect(b.passengers.aboard).toBe(0)
  expect(b.horn).toBeGreaterThan(0)
  const snapshot = JSON.stringify(journey)
  journey.step(command(1, 0.5, Brake | Header | Pipe | Recover | Horn))
  expect(JSON.stringify(journey)).toBe(snapshot)
  return snapshots
}
test('Both roads complete with digital or analogue steering', () => {
  expect(roadLength(route(true))).toBeGreaterThan(roadLength(route(false)))
  for (const long of [false, true]) {
    const gamepad = busDrive(long, false)
    expect(gamepad.ticks).toBeLessThan(5 * 60 * hz)
    const digital = busReplay(long)
    expect(readReplay(digital)).toEqual(digital)
    expect(digital.ticks).toBeGreaterThan(3 * 60 * hz)
    expect(digital.ticks).toBeLessThan(5 * 60 * hz)
  }
})
test('One, two and four ticks per frame reproduce the live speedrun', () => {
  const speedrun = speedrunReplay()
  const canonical = sample(speedrun, 1)
  expect(sample(speedrun, 2)).toEqual(canonical)
  expect(sample(speedrun, 4)).toEqual(canonical)
  expect(sample(busReplay(), 2)).toEqual(canonical)
  for (const [x = 0, z = 0] of canonical) if (roadDistance(x, z) > 8.6) throw new Error('Off the road')
  expect(readReplay(speedrun)).toEqual(speedrun)
})
test('Legacy field, full speedrun and bus records stay separate. Reject invented stops, commands and clocks.', () => {
  const old = fieldRun(true)
  const bus = busReplay()
  const journey = new Journey()
  journey.reset('speedrun', bus.seed)
  journey.field.phase = 'finished'
  journey.step(0)
  expect(journey.bus.ticks).toBe(1)
  expect(validCommand(Horn)).toBe(false)
  expect(validCommand(Horn, true)).toBe(true)
  expect(readReplay(old)).toEqual(old)
  expect(recordKey(old.mode, old.seed, 1)).not.toBe(recordKey(old.mode, old.seed))
  expect(recordKey(bus.mode, bus.seed)).not.toBe(recordKey('practice', bus.seed))
  for (const wrong of [
    { rules: 1 },
    { rules: 9 },
    { mode: 'speedrun' },
    { fieldTicks: 1 },
    { stops: [] },
    { stops: [757, 5915, 16176, 5] },
    { ticks: bus.ticks - 1 },
    { commands: [0, Horn | (1 << 21)] },
    { commands: [0, Pipe, 0, Header] },
  ]) {
    expect(() => readReplay({ ...bus, ...wrong })).toThrow()
  }
  expect(() => readReplay({ ...old, commands: [0, Horn] })).toThrow()
  expect(() => readReplay({ ...old, rules: 2, commands: [0, Horn] })).toThrow()
  expect(roadDistance(stops[0].x, stops[0].z)).toBeCloseTo(stops[0].edge - 1.42)
})

test('The built-in ride is still attainable with live controls. Both routes work with 150 ms between steering corrections.', () => {
  const playable = readReplay(recorded)
  expect(playable.rules).toBe(originalRouteRules)
  expect(busReplay()).toEqual({ ...playable, rules: routeRules })
  expect(playable.stops).toEqual(recorded.stops)
  for (const boulevard of [false, true]) {
    const manual = busReplay(boulevard, 18)
    expect(manual.commands.length / 2).toBeLessThan(1000)
    expect(readReplay(manual)).toEqual(manual)
  }
})

test('Rules 2 retain the original rolled-sill rejection for playback', () => {
  const b = park(1, originalRouteRules)
  b.x = b.target.kerb.x - 1.275 - (0.56 - 0.0005)
  b.step(0)
  expect(b.eligible).toBe(3)
  b.step(Pipe | Header)
  step(b, lowerTime)
  expect(b.service).toBe('lowered')
  expect(b.openQueued).toBe(false)
  expect(b.eligible).toBe(0)
  expect(b.door).toBe(0)
  b.step(Pipe)
  step(b, riseTime)
  expect(b.eligible).toBe(3)
  expect(b.stop).toBe(1)
})
test('Rules 2 preserve the original last legal rear landing', () => {
  for (let i = 0; i < 4; i++) {
    const b = park(i, originalRouteRules)
    b.x += Math.sin(b.target.h) * 16.393
    b.z -= Math.cos(b.target.h) * 16.393
    b.step(0, true)
    expect(b.aligned).toBe(rearDoor)
    expect(b.missed).toBe(false)
    b.x += Math.sin(b.target.h) * 0.019
    b.z -= Math.cos(b.target.h) * 0.019
    b.step(0, true)
    expect(b.aligned).toBe(0)
    expect(b.missed).toBe(true)
  }
})
test('Recovery leaves room to move on the bends, bridge, bay approach and station forecourt', () => {
  const replay = readReplay(recorded)
  for (const second of [22, 59, 65, 84, 119, 164, 203, 212]) {
    const b = new Bus(),
      play = new Playback(replay)
    for (let i = 0; i < hz * second; i++) b.step(play.input(i))
    expect(b.service).toBe('driving')
    const served = b.stop
    b.step(Recover)
    expect(b.stop).toBe(served)
    expect(b.body.speed).toBe(0)
    expect(b.body.h).toBe(b.body.tail)
    expect(b.recoveries).toBe(1)
    expect(roadDistance(b.x, b.z)).toBeLessThan(6.41)
    step(b, 18, command(1, 0))
    expect(b.impact).toBe(0)
    expect(b.body.speed).toBeGreaterThan(0)
  }
})
test('An oncoming vehicle stops before the crossing on red, then moves away on green', () => {
  const b = new Bus()
  const car = b.traffic.find((c) => c.half < 3)
  if (!car) throw new Error('Empty street')
  const crossing = stops[2].s
  b.ticks = hz * 17
  const path = route(false)
  const at = path.find((p) => p.x === 535 && p.z >= signalZ + 16 && p.s > crossing)
  if (!at) throw new Error('Missing crossing')
  car.s = at.s
  car.z = at.z
  car.x = at.x + 2.85
  step(b, 4 * hz)
  expect(car.z - car.half).toBeCloseTo(signalZ + 8)
  expect(car.speed).toBeCloseTo(0)
  step(b, 2 * hz)
  expect(car.speed).toBeGreaterThan(0)
  expect(car.z - car.half).toBeLessThan(signalZ + 8)
})

test('Station forecourt stays behind the inner kerb throughout the final turn', () => {
  const slab = new Batch()
  stationApron(slab, 2)
  expect(slab.indices.length).toBeGreaterThan(0)
  for (let i = 0; i < slab.p.length; i += 3) {
    const x = slab.p[i],
      z = slab.p[i + 2]
    if (x === undefined || z === undefined) throw new Error('Missing forecourt vertex')
    expect(roadDistance(x, z)).toBeGreaterThan(halfRoad + 3.5)
  }
})
