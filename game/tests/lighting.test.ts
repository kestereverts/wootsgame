import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { calculateNormals } from 'playcanvas'
import { frontage } from '../src/city/architecture/frontage.ts'
import { grid, levels } from '../src/city/daylight.ts'
import { railX, railZ } from '../src/city/timetable.ts'
import { Harvest } from '../src/simulation/harvest.ts'
import { bridgeZ, stops } from '../src/simulation/streets.ts'
import { coachEdges } from '../src/world/bevel.ts'
import { DischargeTrail } from '../src/world/chaff.ts'
import { Batch } from '../src/world/mesh.ts'

test('Moving mirror housings retain the bracket finish on split edges', () => {
  const positions = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, -1, 0, 1]
  const d = Math.SQRT1_2
  for (const part of ['Split mirrors', 'Mirror L', 'Mirror R', 'Mirror aisle']) {
    const normals = [0, 0, 1, 0, 0, 1, 0, 0, 1, d, 0, d, d, 0, d, d, 0, d]
    coachEdges(part, positions, normals, [0, 1, 2, 3, 4, 5], false)
    expect(normals[0]).toBeCloseTo(1 / Math.sqrt(5))
    expect(normals.slice(0, 3)).toEqual(normals.slice(9, 12))
  }
})

test('Line 10 fanlight bars face outwards on both sides of each diagonal', () => {
  const detail = new Batch()
  frontage(new Batch(), detail, 12.6, 4, false, 0xffe6bc, 1, 0)
  const normals = calculateNormals(detail.p, detail.indices)
  const barDepth = -0.266
  const facing = normals.filter((_, i) => i % 3 === 2 && detail.p[i] === barDepth)
  expect(facing).toHaveLength(5 * 4)
  expect(Math.min(...facing)).toBeCloseTo(1, 6)
})

function volume(name: string) {
  return gunzipSync(readFileSync(new URL(`../public/${name}.bin.gz`, import.meta.url)))
}

test('Line 10 opens from the bakery street into western bounce and unobstructed sky on the bridge', () => {
  const data = volume('luxembourg')
  expect(data.length).toBe(grid.side ** 2 * grid.layers * 8)
  function sample(x: number, height: (typeof levels)[number], z: number) {
    const u = Math.round((x - grid.x) / grid.step)
    const v = Math.round((z - grid.z) / grid.step)
    const h = levels.indexOf(height)
    const at = ((h * grid.side + v) * grid.side + u) * 4
    return {
      sky: data.readUInt8(at),
      red: data.readUInt8(at + 1),
      green: data.readUInt8(at + 2),
      blue: data.readUInt8(at + 3),
      east: data.readUInt8(at + data.length / 2) - 128,
      south: data.readUInt8(at + data.length / 2 + 1) - 128,
    }
  }
  const shop = sample(stops[0].x, 0.25, stops[0].z)
  const bend = sample(-2, 2.25, 6)
  expect(shop.sky).toBeLessThan(bend.sky)
  expect(sample(stops[0].x, 20.25, stops[0].z).sky).toBeGreaterThan(shop.sky)
  expect(bend.red).toBeGreaterThan(shop.red)
  expect(bend.red).toBeGreaterThan(bend.green)
  expect(bend.green).toBeGreaterThan(bend.blue)
  expect(bend.east).toBeLessThan(-Math.abs(bend.south))
  expect(sample(183, 2.25, bridgeZ)).toEqual({ sky: 255, red: 0, green: 0, blue: 0, east: 0, south: 0 })
  expect(sample(183, -6, bridgeZ).sky).toBeLessThan(90)
  expect(sample(railX, 2.25, railZ).sky).toBeLessThan(sample(railX, 12.25, railZ).sky)
  expect(sample(-48, 4.25, -312).sky).toBeLessThan(255)
})

test('Both saloons receive light below the diffusers and lose ambient light at the floor', () => {
  const data = volume('saloon')
  expect(data.length).toBe(16 * 108 * 16 * 4)
  function sample(x: number, layer: number, station: number) {
    const at = ((layer * 108 + station) * 16 + x) * 4
    return {
      open: data.readUInt8(at),
      lamp: data.readUInt8(at + 1),
      left: data.readUInt8(at + 2),
      right: data.readUInt8(at + 3),
    }
  }
  for (const station of [8, 83]) {
    const below = sample(13, 12, station)
    expect(below.lamp).toBeGreaterThan(sample(7, 12, station).lamp)
    expect(sample(13, 0, station).open).toBeLessThan(sample(13, 8, station).open)
    expect(sample(13, 15, station).lamp).toBe(0)
    for (const side of ['left', 'right'] as const) {
      expect(sample(7, 9, station)[side]).toBeGreaterThan(sample(7, 15, station)[side])
    }
  }
})

test('Dust keeps its release pose through a turn, expires and clears on recovery or a fresh run', () => {
  const run = new Harvest()
  const trail = new DischargeTrail()
  expect(trail.active(0)).toBe(false)
  run.ticks = run.lastCut = 4
  run.x = 11
  run.z = 7
  trail.trace(run)
  expect(trail.active(run.ticks)).toBe(true)
  run.x = 9
  run.heading = 1
  run.ticks = 8
  trail.trace(run)
  expect([...trail.poses.slice(4, 7)]).toEqual([11, 7, 0])
  expect([...trail.poses.slice(8, 11)]).toEqual([9, 7, 1])
  for (run.ticks = 9; run.ticks <= 300; run.ticks++) trail.trace(run)
  expect(trail.active(run.ticks)).toBe(false)
  expect(trail.poses[7]).toBe(0)
  run.ticks = run.lastCut = 304
  trail.trace(run)
  expect(trail.active(run.ticks)).toBe(true)
  run.recoveries++
  run.ticks++
  trail.trace(run)
  expect(trail.active(run.ticks)).toBe(false)
  run.ticks = 308
  trail.trace(run)
  expect(trail.active(run.ticks)).toBe(false)
  expect(trail.poses.every((v) => v === 0)).toBe(true)
  run.ticks = run.lastCut = 312
  trail.trace(run)
  expect(trail.active(run.ticks)).toBe(true)
  trail.clear()
  expect(trail.poses.every((v) => v === 0)).toBe(true)
  expect(trail.active(0)).toBe(false)
})
