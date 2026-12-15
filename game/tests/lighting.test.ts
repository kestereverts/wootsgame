import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { grid } from '../src/city/daylight.ts'
import { bridgeZ, stops } from '../src/simulation/streets.ts'

function volume(name: string) {
  return gunzipSync(readFileSync(new URL(`../public/${name}.bin.gz`, import.meta.url)))
}

test('Line 10 opens from the bakery street into western bounce and unobstructed sky on the bridge', () => {
  const data = volume('luxembourg')
  expect(data.length).toBe(grid.side ** 2 * grid.layers * 4)
  function sample(x: number, y: number, z: number) {
    const u = Math.round((x - grid.x) / grid.step)
    const v = Math.round((z - grid.z) / grid.step)
    const h = Math.round((y - grid.y) / grid.rise)
    const at = ((h * grid.side + v) * grid.side + u) * 4
    return {
      sky: data.readUInt8(at),
      bounce: data.readUInt8(at + 1),
      east: data.readUInt8(at + 2) - 128,
      south: data.readUInt8(at + 3) - 128,
    }
  }
  const shop = sample(stops[0].x, 17, stops[0].z)
  const bend = sample(-2, 14, 6)
  expect(shop.sky).toBeLessThan(bend.sky)
  expect(sample(stops[0].x, 33, stops[0].z).sky).toBeGreaterThan(shop.sky)
  expect(bend.bounce).toBeGreaterThan(shop.bounce)
  expect(bend.east).toBeLessThan(-Math.abs(bend.south))
  expect(sample(183, 14, bridgeZ)).toEqual({ sky: 255, bounce: 0, east: 0, south: 0 })
  expect(sample(-48, 12, -312).sky).toBeLessThan(255)
})

test('Both saloons receive light below the diffusers and lose ambient light at the floor', () => {
  const data = volume('saloon')
  expect(data.length).toBe(16 * 108 * 16 * 2)
  function sample(x: number, layer: number, station: number) {
    const at = ((layer * 108 + station) * 16 + x) * 2
    return { open: data.readUInt8(at), lamp: data.readUInt8(at + 1) }
  }
  for (const station of [8, 83]) {
    const below = sample(13, 12, station)
    expect(below.lamp).toBeGreaterThan(sample(7, 12, station).lamp)
    expect(sample(13, 0, station).open).toBeLessThan(sample(13, 8, station).open)
    expect(sample(13, 15, station).lamp).toBe(0)
  }
})
