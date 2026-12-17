import { expect, test } from 'bun:test'
import { gateAngle, warningPhase } from '../src/bangkok/crossing.ts'
import {
  capacity,
  coachLength,
  Emitters,
  glassZ,
  isDoor,
  paneWidth,
  pitch,
  windowBase,
  windowStart,
  windows,
  windowsPerCoach,
} from '../src/bangkok/emitters.ts'
import { trainLength } from '../src/simulation/avenue.ts'
import { Journey, Playback } from '../src/simulation/replay.ts'
import { night } from './bangkok-route.ts'

test('Light apertures fit the four coach bodies and leave a gap between cars', () => {
  const rig = new Emitters()
  expect(windows).toBe(52)
  expect((windows / windowsPerCoach) * coachLength).toBe(trainLength)
  expect(glassZ).toBeGreaterThan(1.4)
  let previous = 0
  for (let i = 0; i < windows; i++) {
    const column = i % windowsPerCoach
    const centre = Math.floor(i / windowsPerCoach) * coachLength + windowStart + column * pitch
    const edge = paneWidth(column) / 2
    expect(centre - edge).toBeGreaterThan(previous)
    previous = centre + edge
    const j = (windowBase + i) * 4
    expect(rig.data[j + 3]).toBeCloseTo(edge)
    expect(rig.data[j + 1]).toBeGreaterThan(0)
    expect(isDoor(column)).toBe([1, 6, 11].includes(column))
  }
  expect(previous).toBeLessThan(trainLength)
})

test('A crowded queue cannot evict the vehicle beside the rider', () => {
  const ride = new Journey().ride
  const vehicle = ride.traffic[0]
  if (!vehicle) throw new Error('Empty street')
  const traffic = Array.from({ length: capacity + 1 }, (_, id) => ({
    ...vehicle,
    id,
    s: 12 + capacity - id,
  }))
  const rig = new Emitters()
  ride.traffic = traffic
  rig.update(ride)
  const selected = Array.from({ length: capacity }, (_, slot) => rig.data[slot * 12 + 10])
  expect(new Set(selected).size).toBe(capacity)
  expect(selected).toContain(capacity)
  expect(selected).not.toContain(0)
})

test('Rail warnings move to the other lens every 66 ticks without a dark beat', () => {
  for (const tick of [0, 65, 66, 131, 132, 4320, 10800, 17160]) {
    const phase = warningPhase(tick)
    expect(Math.abs(phase)).toBe(1)
    expect(warningPhase(tick + 66)).toBe(-phase)
    expect(warningPhase(tick + 132)).toBe(phase)
  }
  expect(warningPhase(65)).toBe(-1)
  expect(warningPhase(66)).toBe(1)
})

test('Street light selection follows live train schedules and covers the recorded queue without overflow', () => {
  const journey = new Journey()
  journey.reset('bangkok', night.seed, night.rules)
  const input = new Playback(night)
  const rig = new Emitters()
  const ride = journey.ride
  let peak = 0
  const tracks = new Set<number>()
  for (let t = 0; t < night.ticks; t++) {
    journey.step(input.input(t))
    if (t % 6 !== 5) continue
    rig.update(ride)
    let count = 0
    for (const vehicle of ride.traffic) {
      if (Math.abs(vehicle.s - ride.s - 12) >= 96) continue
      if (rig.data[count * 12 + 10] !== vehicle.id) throw Error(`Wrong vehicle at tick ${ride.ticks}`)
      count++
    }
    peak = Math.max(peak, count)
    expect(rig.grid[1]).toBe(count)
    const crossing = ride.crossings.find((c) => Math.abs(c.s - ride.s) < 60)
    if (crossing) {
      tracks.add(crossing.s)
      expect(rig.railway[0]).toBe(-crossing.s)
      expect(rig.railway[1]).toBe(Math.fround(crossing.nose))
      expect(rig.railway[2]).toBe(crossing.direction)
      expect(rig.railway[3]).toBe(crossing.lights ? warningPhase(ride.ticks) : 0)
      expect(rig.grid[3]).toBe(Math.fround((gateAngle(crossing.phaseTicks) * Math.PI) / 180))
    }
  }
  expect(peak).toBeGreaterThan(32)
  expect(peak).toBeLessThanOrEqual(capacity)
  expect([...tracks]).toEqual([1350, 3450, 5550])
  expect(ride.finished).toBe(true)
  expect(ride.ticks).toBe(night.ticks)
  expect(night.passes).toBe(ride.passes)
  expect(night.strikes).toBe(ride.strikes)
})
