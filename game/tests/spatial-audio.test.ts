import { expect, test } from 'bun:test'
import { cropFlow, transmission } from '../src/audio/drive.ts'
import { surface } from '../src/audio/field.ts'
import { Ears, radialPitch } from '../src/audio/spatial.ts'
import { recordWalls, streetSound } from '../src/audio/streets.ts'
import { Bus } from '../src/simulation/bus.ts'
import { columns, rows, trailerX } from '../src/simulation/field.ts'
import { Harvest, hz } from '../src/simulation/harvest.ts'
import { frontDoor, rearDoor } from '../src/simulation/passengers.ts'
import { bridgeZ, elevation } from '../src/simulation/streets.ts'

test('An approaching source rises in pitch and camera jumps invalidate range history', () => {
  const ear = new Ears()
  ear.track(undefined, 'cab', 0, 0, 1, 0, 0)
  ear.track(undefined, 'cab', 2, 0, 1, -0.5, 0)
  expect(ear.cut).toBe(false)
  expect(radialPitch(-0.4, 2 / hz)).toBeGreaterThan(1)
  expect(radialPitch(0.4, 2 / hz)).toBeLessThan(1)
  expect(radialPitch(0.4, 0)).toBe(1)
  ear.track(undefined, 'cab', 4, 0, 1, -1, Math.PI)
  expect(ear.cut).toBe(true)
  ear.track(undefined, 'cab', 6, 0, 1, -24, Math.PI)
  expect(ear.cut).toBe(true)
  ear.track(undefined, 'chase', 8, 0, 1, -24, Math.PI)
  expect(ear.cut).toBe(true)
})

test('Glass, front and rear portals, masonry and open bridge use different paths', () => {
  const bus = new Bus()
  bus.reset()
  const ear = new Ears()
  const street = streetSound(ear)
  const { x, z } = bus
  const y = elevation(x, z) + 1.8
  const wall = recordWalls(bus)
  wall({
    face: { x: x + 6, z: z - 9 },
    h: Math.PI / 2,
    ground: y - 1.8,
    width: 11,
    depth: 8,
    floors: 14,
    bakery: false,
  })
  ear.track(undefined, 'cab', 0, x - 0.7, y, z - 9, 0)
  street.update(bus, true)
  const glass = street.obstruction(x + 3, y, z - 9)
  expect(glass).toBeGreaterThan(0.5)
  expect(street.obstruction(x + 16, y, z - 9)).toBeGreaterThan(glass)
  expect(street.right).toBeGreaterThan(street.left)
  bus.door = 1
  bus.doors = rearDoor
  street.update(bus, true)
  expect(street.obstruction(x + 3, y, z - 9)).toBeGreaterThan(0.5)
  bus.doors = frontDoor
  street.update(bus, true)
  expect(street.obstruction(x + 3, y, z - 9)).toBe(0)
  expect(street.obstruction(x - 3, y, z - 9)).toBeGreaterThan(0.4)
  ear.track(undefined, 'saloon', 2, x, y, z + 3, 0)
  bus.doors = rearDoor
  street.update(bus, true)
  expect(street.obstruction(x + 3, y, z + 3)).toBe(0)
  ear.track(undefined, 'chase', 4, 150, 15, bridgeZ, Math.PI / 2)
  street.update(bus, false)
  expect(street.bridge).toBe(1)
  expect(street.left + street.right).toBe(0)
})

test('The live harvest mask separates grass, the truck road, soil and a cut row', () => {
  const run = new Harvest()
  expect(surface(run, 0, 49)).toBe('grass')
  expect(surface(run, trailerX, -43)).toBe('road')
  expect(surface(run, 0, 0)).toBe('soil')
  run.mask[(rows / 2) * columns + columns / 2] = 255
  expect(surface(run, 0, 0)).toBe('stubble')
})

test('Seeking to a harvested swath or a moving vehicle does not re-trigger past cuts and shifts', () => {
  const flow = cropFlow()
  expect(flow(221212, 0, true)).toBe(0)
  expect(flow(221212, 2 / hz)).toBe(0)
  const motor = transmission(true)
  const first = motor(12001, 7580, 0.65, 5, false, true)
  expect(first.change).toBe(0)
  expect(first.rpm).toBe(7580)
  expect(motor(12003, 7320, 0.65, 5).change).toBe(0)
})
