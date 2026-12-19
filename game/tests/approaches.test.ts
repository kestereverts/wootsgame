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
import { speedrunSeed } from '../src/simulation/random.ts'
import { currentRules, Journey, supportsReplay } from '../src/simulation/replay.ts'
import { offset, roadDistance, stops } from '../src/simulation/streets.ts'

test('Only current Line 10 practice starts upstream. Both earlier services retain their parked starts.', () => {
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
  expect(supportsReplay('bus', 14)).toBe(false)
  expect(supportsReplay('bus', 15)).toBe(true)
  run.reset('bus', speedrunSeed)
  expect(run.bus.along).toBe(-34)
  run.step(0)
  expect(run.ticks).toBe(0)
  for (let tick = 0; tick < 1032; tick++) {
    const right = tick >= 216 && tick < 259
    const left = tick >= 510 && tick < 540
    run.step(tick < 750 ? command(1, Number(right) - Number(left)) : Brake)
  }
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
