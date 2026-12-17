import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { armLength, gateAngle, openAngle, pivotY, tipOffset } from '../src/bangkok/crossing.ts'
import { Fabric, finish } from '../src/bangkok/geometry.ts'
import { palm, planting } from '../src/bangkok/planting.ts'
import { streetKit } from '../src/bangkok/street-kit.ts'
import { crossingTime, kerb, railways } from '../src/simulation/avenue.ts'
import { hz } from '../src/simulation/harvest.ts'
import { speedrunSeed, stream } from '../src/simulation/random.ts'

const raw = gunzipSync(readFileSync(new URL('../public/models/bangkok-street.bin.gz', import.meta.url)))
const bytes = Uint8Array.from(raw).buffer

test('Drive engagement kicks, takes up the load, then reaches cruising speed', () => {
  for (const [at, sign] of [
    [-456, -1],
    [crossingTime, 1],
  ] as const) {
    const travel = (dt: number) => sign * (gateAngle(at + dt) - gateAngle(at))
    expect(Math.abs(travel(-1))).toBe(0)
    // The first two 60 Hz frames must move even at the slower descent.
    expect(travel(4)).toBeGreaterThan(0.45)
    expect(travel(4)).toBeLessThan(0.9)
    expect(travel(8) - travel(4)).toBeLessThan(travel(4))
    expect(tipOffset(at + 8) * sign).toBeLessThan(-0.06)
    expect(tipOffset(at + hz)).toBe(0)
    expect(travel(hz + 4) - travel(hz)).toBeGreaterThan(travel(8) - travel(4))
  }
})

test('The flexible tip keeps descending as the initial kick fades', () => {
  const release = -3.8 * hz
  // Measure the direction of the visible tip from the pivot, including its bend.
  const tipAngle = (tick: number) =>
    gateAngle(tick) + (Math.atan2(tipOffset(tick), armLength) * 180) / Math.PI
  for (const step of [1, 2, 4]) {
    let slowest = Infinity
    for (let tick = release; tick + step <= release + 1.05 * hz; tick++) {
      slowest = Math.min(slowest, ((tipAngle(tick) - tipAngle(tick + step)) * hz) / step)
    }
    // At least a quarter of cruising speed, even at the handoff from motor to gravity.
    expect(slowest).toBeGreaterThan(6.7)
  }
})

test('The arm flexes past each stop before returning to rest without a persistent wobble', () => {
  for (const [at, sign] of [
    [0, 1],
    [crossingTime + 294, -1],
  ] as const) {
    const stroke = (dt: number) => (sign * (gateAngle(at + dt) - gateAngle(at)) * Math.PI) / 180
    const tip = (dt: number) =>
      armLength * Math.sin(stroke(dt)) + sign * tipOffset(at + dt) * Math.cos(stroke(dt))
    expect(tip(0)).toBeCloseTo(0, 8)
    expect(stroke(8)).toBeGreaterThan(0)
    expect(tip(8)).toBeLessThan(-0.05)
    expect(tip(28)).toBeGreaterThan(0.09)
    expect(tip(47)).toBeLessThan(-0.02)
    expect(tip(68)).toBeGreaterThan(0.005)
    expect(Math.abs(tip(47))).toBeLessThan(Math.abs(tip(8)))
    expect(Math.abs(tip(68))).toBeLessThan(Math.abs(tip(47)))
    expect(Math.abs(stroke(42))).toBe(0)
    expect(Math.abs(tip(hz))).toBe(0)
  }
})

test('All three gate cycles keep the warning and collision schedule and stay within the mechanical stops', () => {
  let fastestDown = 0,
    fastestUp = 0
  for (const [i, crossing] of railways().entries()) {
    const arrival = ([32, 86, 138][i] ?? 0) * hz
    let previous = openAngle
    for (let t = -7 * hz; t < 27 * hz; t++) {
      crossing.setTime(arrival + t)
      const angle = gateAngle(crossing.phaseTicks)
      const speed = (angle - previous) * hz
      const flex = tipOffset(crossing.phaseTicks)
      const theta = (angle * Math.PI) / 180
      const tipY = pivotY + armLength * Math.sin(theta) + flex * Math.cos(theta)
      if (
        crossing.phaseTicks !== t ||
        crossing.lights !== t < 7 * hz ||
        crossing.blocked !== (t > -0.4 * hz && t < 6.2 * hz)
      )
        throw new Error(`Schedule drift at ${arrival + t}`)
      if (!(angle >= 0 && angle <= openAngle && Math.abs(flex) < 0.18 && tipY > 1.14))
        throw new Error(`Out of range at ${arrival + t}`)
      if (t <= 0) {
        if (speed > 0) throw new Error('Barrier reversed on descent')
        fastestDown = Math.max(fastestDown, -speed)
      } else if (t <= crossingTime) {
        if (angle > 0.4 || (t >= hz && (angle !== 0 || flex !== 0))) throw new Error('Closing stop drift')
      } else if (t <= crossingTime + 294) {
        if (speed < 0) throw new Error('Barrier reversed during lift')
        fastestUp = Math.max(fastestUp, speed)
      } else if (
        angle < openAngle - 0.6 ||
        (t >= crossingTime + 294 + hz && (angle !== openAngle || flex !== 0))
      ) {
        throw new Error('Open stop drift')
      }
      previous = angle
    }
    expect(previous).toBe(openAngle)
  }
  expect(fastestDown).toBeCloseTo(26.84, 1)
  expect(fastestUp).toBeCloseTo(42.05, 1)
})

test('Street kit refuses damaged headers, incomplete parts and out-of-range indices', () => {
  expect(() => streetKit(new ArrayBuffer(4))).toThrow()
  expect(() => streetKit(bytes.slice(0, -2))).toThrow()
  const bad = bytes.slice(0)
  const words = new Uint16Array(bad)
  const vertices = words[2] ?? 0
  words[4 + vertices * 5] = vertices
  expect(() => streetKit(bad)).toThrow('index')
  const extra = new Uint8Array(bytes.byteLength + 2)
  extra.set(new Uint8Array(bytes))
  expect(() => streetKit(extra.buffer)).toThrow()
})

test('Wire bundles meet at the same sockets and span the tracks above the carriage', () => {
  const kit = streetKit(bytes)
  function ends(stamp: typeof kit.east, stretch: number) {
    const b = new Fabric()
    stamp(b, 0, 0, 0, 0, 1, 1, stretch)
    const start: string[] = [],
      end: string[] = []
    for (let i = 0; i < b.p.length; i += 3) {
      const x = b.p[i] ?? 0,
        y = b.p[i + 1] ?? 0,
        z = b.p[i + 2] ?? 0
      if (stretch === 2 && Math.abs(z + 30) < 2) expect(y).toBeGreaterThan(4.5)
      // The four additional stays end on the mast, clear of the line sockets.
      if (stretch === 2 && Math.abs(y - 10.43) < 0.04) continue
      if (z === 0) start.push(`${x},${y}`)
      if (z === -30 * stretch) end.push(`${x},${y}`)
    }
    expect(start.length).toBeGreaterThan(60)
    expect(start.sort()).toEqual(end.sort())
    return start
  }
  const east = ends(kit.east, 1)
  expect(ends(kit.west, 1)).toEqual(east)
  expect(ends(kit.railSpan, 2)).toEqual(east)
})

test('Kerbs meet the road on both sides and keep their crown in the reflection', () => {
  for (const side of [-1, 1])
    for (const median of [true, false]) {
      const x = side * (median ? 1.61 : kerb + 0.075)
      const top = []
      for (const far of [false, true]) {
        const b = new Fabric()
        b.kerbBlock(0xffffff, x, 0.5, median, 1, far)
        const y = b.p.filter((_, i) => i % 3 === 1)
        expect(Math.min(...y)).toBe(0)
        top.push(Math.max(...y))
        const z = b.p.filter((_, i) => i % 3 === 2)
        expect(Math.min(...z)).toBeGreaterThan(0)
        expect(Math.max(...z)).toBeLessThan(1)
      }
      expect(top[0]).toBe(top[1])
    }
})

test('Stamped palms and hedges preserve their anchors and material data on reload', () => {
  const make = () => {
    const kit = streetKit(bytes)
    const b = new Fabric()
    palm(b, kit, -14.75, 4, 'Nana')
    planting(b, kit, 22, stream(speedrunSeed, 'flowers'))
    return b
  }
  const a = make(),
    b = make()
  expect(a.indices).toEqual(b.indices)
  expect(a.p).toEqual(b.p)
  expect(a.p.every(Number.isFinite)).toBe(true)
  expect(a.colors.length / 4).toBe(a.p.length / 3)
  expect(a.uv.length / 2).toBe(a.p.length / 3)
  expect(Math.max(...a.indices)).toBeLessThan(a.p.length / 3)
  const materials = new Set(a.colors.filter((_, i) => i % 4 === 3))
  for (const kind of [finish.trunk, finish.frond, finish.pinna, finish.shrub])
    expect(materials.has(kind)).toBe(true)
})
