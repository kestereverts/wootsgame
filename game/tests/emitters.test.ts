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
  vehiclePaint,
  windowBase,
  windowStart,
  windows,
  windowsPerCoach,
} from '../src/bangkok/emitters.ts'
import * as sign from '../src/bangkok/sign-light.generated.ts'
import * as pane from '../src/bangkok/train-pane.generated.ts'
import * as vehicle from '../src/bangkok/vehicle-light.generated.ts'
import { trainLength } from '../src/simulation/avenue.ts'
import { Journey, Playback } from '../src/simulation/replay.ts'
import { night } from './bangkok-route.ts'
import { bufferBytes, fullRig, records, sentinel } from './emitter-layout.ts'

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

test('A nearby market lamp can replace a distant sign without retaining its awning', () => {
  const { rig, ride } = fullRig()
  const id =
    rig.shops.push({ x: 0, y: 6.58, z: -ride.s - 12, width: 25.6, height: 0.65, color: 0xff5124 }) - 1
  rig.update(ride)
  expect(rig.grid[2]).toBe(sign.count)
  const base = sign.start * 4 + (sign.count - 1) * sign.floats
  expect(rig.data[base + sign.sourceFrontageIndex]).toBe(id)
  expect(Array.from(rig.data.subarray(base + sign.sourceReachIndex, base + sign.floats))).toEqual([0, 0, 0])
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

test('Generated emitter layouts keep the hand-checked offsets, order and padding', () => {
  const modules = { vehicle, sign, pane }
  for (const [name, layout] of Object.entries(records)) {
    const generated: Record<string, unknown> = { ...modules[name as keyof typeof modules] }
    expect([name, generated.start, generated.stride, generated.count, generated.floats]).toEqual([
      name,
      layout.start / 16,
      layout.stride / 16,
      layout.count,
      layout.stride / 4,
    ])
    expect(generated.bufferVectors).toBe(bufferBytes / 16)
    for (const [word, offset] of Object.entries(layout.words))
      expect([word, generated[word]]).toEqual([word, offset / 16])
    const fields: Record<string, number> = layout.fields
    const vectors: Record<string, string> = layout.vectors
    for (const [field, offset] of Object.entries(fields))
      expect([field, generated[`${field}Index`], generated[field]]).toEqual([
        field,
        offset / 4,
        'xyzw'[(offset % 16) / 4],
      ])
    for (const [field, swizzle] of Object.entries(vectors))
      expect([field, generated[field]]).toEqual([field, swizzle])
    const listed = Object.keys(generated).filter((key) => key.endsWith('Index'))
    expect(listed.filter((key) => !(key.slice(0, -5) in fields) && !(key.slice(0, -5) in vectors))).toEqual(
      [],
    )
    const used = new Set(Object.values(fields).map((offset) => offset % layout.stride))
    for (const offset of layout.padding) expect(used.has(offset)).toBe(false)
    expect(used.size + layout.padding.length).toBe(layout.stride / 4)
  }
  expect(records.sign.start - records.vehicle.start).toBe(records.vehicle.count * records.vehicle.stride)
  expect(records.pane.start - records.sign.start).toBe(records.sign.count * records.sign.stride)
  expect(bufferBytes - records.pane.start).toBe(records.pane.count * records.pane.stride)
  expect(windows).toBe((trainLength / coachLength) * windowsPerCoach)
  expect(capacity).toBe(64)
})

test('The writer packs every vehicle and sign field at its hand-checked offset', () => {
  const { rig, ride } = fullRig()
  const v = records.vehicle.fields
  const quadrants = new Set<string>()
  for (let slot = 0; slot < 64; slot++) {
    const car = ride.traffic[slot]
    if (!car) throw new Error('Missing vehicle')
    const j = (records.vehicle.start + slot * records.vehicle.stride) / 4
    const at = (offset: number) => rig.data[j + offset / 4]
    const f = Math.fround
    const small = car.shape === 'scooter'
    expect([at(v.placeX), at(v.placeZ), at(v.placeHeadingX), at(v.placeHeadingS)]).toEqual([
      f(car.x),
      f(-car.s),
      f(Math.sin(car.h) * car.direction),
      f(Math.cos(car.h) * car.direction),
    ])
    quadrants.add(`${Math.sign(at(v.placeHeadingX) ?? 0)},${Math.sign(at(v.placeHeadingS) ?? 0)}`)
    expect([at(v.lampsHalfLength), at(v.lampsOffset), at(v.lampsBrake)]).toEqual([
      f(car.half),
      small ? 0 : f(car.width * 0.71),
      car.brake ? 1 : f(0.24),
    ])
    const height = { van: 2.35, pickup: 1.83, scooter: 1.39, taxi: 1.47, compact: 1.47 }[car.shape]
    expect([at(v.lampsPower), at(v.bodyWidth), at(v.bodyHeight), at(v.bodyId), at(v.bodyPaint)]).toEqual([
      f(Math.min(1, (96 - Math.abs(car.s - ride.s - 12)) / 14)),
      f(car.width),
      f(height),
      car.id,
      vehiclePaint(car),
    ])
  }
  expect(quadrants.size).toBe(4)
  const s = records.sign.fields
  for (let slot = 0; slot < 64; slot++) {
    const light = rig.shops[slot]
    if (!light) throw new Error('Missing shop light')
    const j = (records.sign.start + slot * records.sign.stride) / 4
    const at = (offset: number) => rig.data[j + offset / 4]
    const f = Math.fround
    expect([at(s.panelPositionX), at(s.panelPositionY), at(s.panelPositionZ), at(s.panelHalfWidth)]).toEqual([
      f(light.x),
      f(light.y),
      f(light.z),
      f(light.width / 2),
    ])
    expect([at(s.glowHalfHeight), at(s.sourceFrontage)]).toEqual([f(light.height / 2), slot])
    const fade = Math.min(1, (88 - Math.abs(light.z + ride.s + 12)) / 14)
    const channel = (shift: number) => f((((light.color >> shift) & 255) / 255) ** 2 * fade)
    expect([at(s.glowRadianceX), at(s.glowRadianceY), at(s.glowRadianceZ)]).toEqual([
      channel(16),
      channel(8),
      channel(0),
    ])
    expect([at(s.sourceReach), at(s.sourceHem), at(s.sourceHalfSpan)]).toEqual([
      f(light.reach ?? 0),
      f(light.hem ?? 0),
      f(light.halfSpan ?? 0),
    ])
    expect(rig.data.subarray(j, j + 12).includes(sentinel)).toBe(false)
  }
  expect([rig.grid[1], rig.grid[2]]).toEqual([64, 64])
  const last = (records.pane.start + (records.pane.count - 1) * records.pane.stride) / 4
  expect(rig.data[last + records.pane.fields.paneHalfWidth / 4]).toBeCloseTo(
    paneWidth(windowsPerCoach - 1) / 2,
  )
  expect(rig.data.length).toBe(bufferBytes / 4)
})
