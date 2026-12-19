import { expect, test } from 'bun:test'
import { recordKey } from '../src/records.ts'
import {
  approachRules,
  avenueParking,
  beyondApproach,
  entries,
  stationCoach,
} from '../src/simulation/approaches.ts'
import { Bus, lowerTime } from '../src/simulation/bus.ts'
import { Brake, command, Header, Recover } from '../src/simulation/commands.ts'
import { frontDoor, rearDoor } from '../src/simulation/passengers.ts'
import { speedrunSeed } from '../src/simulation/random.ts'
import { currentRules, Journey, readReplay, supportsReplay } from '../src/simulation/replay.ts'
import { offset, roadDistance, stops } from '../src/simulation/streets.ts'
import { bakeryDrive, busReplay } from './bus-route.ts'

test('Both streets serve the four revised approaches with digital controls and no collisions', () => {
  for (const boulevard of [false, true]) {
    const replay = busReplay(boulevard, 0, approachRules)
    expect(replay.stops).toEqual(boulevard ? [1748, 7066, 19932, 31436] : [1748, 7066, 17997, 29064])
    expect(readReplay(replay)).toEqual(replay)
  }
})

test('Current Line 10 and speedruns start upstream. Earlier services retain their parked starts.', () => {
  const run = new Journey()
  expect(currentRules('bus')).toBe(15)
  for (const version of [2, 3]) {
    expect(supportsReplay('bus', version)).toBe(true)
    expect(recordKey('bus', speedrunSeed)).not.toBe(recordKey('bus', speedrunSeed, version))
    run.reset('bus', speedrunSeed, version)
    expect(run.bus.version).toBe(version)
    expect(run.bus.aligned).toBe(3)
    expect(run.bus.along).toBe(0)
    run.reset('speedrun', speedrunSeed, version)
    expect(run.bus.version).toBe(version)
  }
  run.reset('speedrun', speedrunSeed, 13)
  expect(run.bus.version).toBe(3)
  run.reset('speedrun', speedrunSeed)
  expect(run.bus.version).toBe(approachRules)
  expect(run.bus.along).toBe(-34)
  expect(supportsReplay('bus', 14)).toBe(false)
  expect(supportsReplay('bus', 15)).toBe(true)
  run.reset('bus', speedrunSeed)
  expect(run.bus.along).toBe(-34)
  run.step(0)
  expect(run.ticks).toBe(0)
  const { commands, ticks } = bakeryDrive
  for (let i = 0; i < commands.length; i += 2) {
    const until = commands[i + 2] ?? ticks
    for (let t = commands[i] ?? 0; t < until; t++) run.step(commands[i + 1] ?? 0)
  }
  expect(run.ticks).toBe(ticks)
  expect(run.bus.impact).toBe(0)
  expect(Math.abs(run.bus.along)).toBeLessThan(0.1)
  expect(run.bus.aligned).toBe(3)
  run.step(Header)
  for (let i = 0; i < lowerTime; i++) run.step(0)
  expect(run.bus.doors).toBe(3)
})

test('The boarding faces stay straight through both landing margins and recovery clears each approach', () => {
  const bus = new Bus()
  for (const [i, stop] of stops.entries()) {
    for (const along of [-9.5, -3, 9, 15.5]) {
      for (const side of [-0.01, 0.01]) {
        const { x, z } = offset(stop.kerb, side, along)
        expect(beyondApproach(x, z, roadDistance(x, z), 0)).toBe(side > 0)
      }
    }
    bus.reset(approachRules)
    bus.stop = i
    bus.missed = true
    bus.step(Recover, true)
    const entry = entries[i]
    if (!entry) throw new Error('Missing stop recovery')
    expect([bus.x, bus.z]).toEqual([entry.x, entry.z])
    bus.step(command(1, 0))
    expect(bus.body.speed).toBeGreaterThan(0)
    expect(bus.ticks).toBe(2)
  }
})

test('Parked cars and the station coach stop either section, including while reversing', () => {
  const bus = new Bus()
  for (const direction of [-1, 1]) {
    const car = direction > 0 ? avenueParking[0] : avenueParking.at(-1)
    if (!car) throw new Error('Empty parking lane')
    for (const site of [car, stationCoach]) {
      bus.reset(approachRules)
      bus.stop = site === stationCoach ? 3 : 2
      const extent = direction > 0 ? 10.45 : 7.55
      const p = offset(site, -0.65, -direction * (extent + site.half + 0.001))
      bus.x = p.x
      bus.z = p.z
      bus.body.h = bus.body.tail = p.h
      bus.body.speed = direction
      bus.step(command(direction, 0))
      expect(bus.obstruction).toBe(site === stationCoach ? 'parkedCoach' : 'parkedCar')
      expect(bus.body.speed).toBe(0)
    }
  }
})

test('Braking at Gare Centrale serves both doors. Hitting the island cannot substitute for braking.', () => {
  for (const brake of [false, true]) {
    const bus = new Bus()
    bus.reset(approachRules)
    bus.stop = 3
    const p = offset(stops[3].kerb, -1.315, -19)
    bus.x = p.x
    bus.z = p.z
    bus.body.h = bus.body.tail = p.h
    bus.body.speed = 13
    for (let tick = 0; tick < 450 && bus.body.speed; tick++) bus.step(brake ? Brake : command(1, 0))
    expect(bus.body.speed).toBe(0)
    expect(bus.obstruction).toBe(brake ? undefined : 'frontRight')
    bus.step(Header)
    expect(bus.doors).toBe(brake ? frontDoor | rearDoor : rearDoor)
  }
})
