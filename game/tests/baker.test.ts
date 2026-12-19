import { expect, test } from 'bun:test'
import { Entity, Mat4, Vec3 } from 'playcanvas'
import { footsteps } from '../src/audio/footsteps.ts'
import { cues } from '../src/audio/voices.ts'
import { row } from '../src/city/baker-steps.ts'
import { isBaker } from '../src/city/footprints.ts'
import { RiderRig } from '../src/city/rider-rig.ts'
import { rollAngle } from '../src/simulation/articulation.ts'
import { Bus } from '../src/simulation/bus.ts'
import { frontDoor, rearDoor } from '../src/simulation/passengers.ts'
import { elevation, stops } from '../src/simulation/streets.ts'

function bakery(gap = 0.145, door = frontDoor) {
  const bus = new Bus()
  bus.passengers.queue(0, door, 145, 96, 60, 0, 0, 0, 1, gap, gap)
  const rider = bus.passengers.riders.find(isBaker)
  if (!rider) throw new Error('Baker missing')
  const rig = new RiderRig(rider)
  const seat = new Vec3(-0.961, 0.406, row)
  const frame = { front: new Entity(), back: new Entity() }
  const floor = elevation(bus.x, bus.z)
  for (const section of [frame.front, frame.back]) {
    section.setPosition(stops[0].kerb.x - 1.275 - gap, floor + 0.28, bus.z)
    section.setEulerAngles(0, 0, (-rollAngle * 180) / Math.PI)
  }
  const stamps: number[] = []
  const shadows = {
    place(_x: number, y: number) {
      stamps.push(y)
    },
    submit() {},
  }
  const pose = (t: number) => {
    stamps.length = 0
    bus.ticks = t
    rig.update(bus, rider, frame, seat, shadows)
  }
  function local(p: Vec3, section = frame.front) {
    return new Mat4().invert(section.getWorldTransform()).transformPoint(p)
  }
  return { bus, rider, pose, rig, frame, local, floor, stamps }
}

test('Two supports at the sill, then a grip that stays on the sprung pole during pull-away', () => {
  const { rig, pose, local, frame, floor, bus, stamps } = bakery()
  pose(241)
  expect(stamps).toHaveLength(1)
  pose(256)
  expect(stamps).toHaveLength(2)
  expect(rig.left.sole.origin.y - floor).toBeCloseTo(0.128, 5)
  const sill = local(rig.right.sole.origin)
  expect(sill.y).toBeCloseTo(0.0025, 5)
  pose(278)
  expect(rig.left.sole.origin.y).toBeGreaterThan(rig.right.sole.origin.y)
  expect(local(rig.right.sole.origin).distance(sill)).toBeLessThan(0.00001)
  pose(523)
  const pole = new Vec3(-0.49, 1.297, -6.76)
  expect(local(rig.free.palm.origin).distance(pole)).toBeLessThan(0.00001)
  pose(753)
  const shoe = local(rig.left.sole.origin)
  bus.splitTicks[0] = 757
  bus.body.acceleration = 1.3
  bus.body.pitchRate = 0.005
  frame.front.setEulerAngles(0.1, 12, -0.6)
  frame.front.setPosition(5, 16.32, 111)
  pose(778)
  expect(rig.flinch).toBeGreaterThan(0.8)
  expect(local(rig.left.sole.origin).distance(shoe)).toBeLessThan(0.00001)
  expect(local(rig.free.palm.origin).distance(pole)).toBeLessThan(0.00001)
})

test('Only a wide arrival calls for an asphalt step, and the rear threshold follows the trailer', () => {
  const narrow = bakery(0.56)
  narrow.pose(241)
  expect(narrow.rig.path.prints.some((p) => p.support === 'road')).toBe(false)
  const { pose, rig, floor, frame, local } = bakery(0.81, rearDoor)
  pose(241)
  const step = rig.path.prints.find((p) => p.support === 'road')
  const sill = rig.path.prints.find((p) => p.support === 'sill')
  if (!step || !sill) throw new Error('Missing road or sill')
  pose(step.at)
  expect(rig.left.sole.origin.y).toBeCloseTo(floor, 5)
  frame.back.setEulerAngles(0, 3, -1.7)
  pose(sill.at)
  const shoe = local(rig.right.sole.origin, frame.back)
  expect(shoe.y).toBeCloseTo(0.0025, 5)
  expect(shoe.z).toBeCloseTo(sill.z, 5)
})

test('One shot per live landing, with no end cue, stale catch-up, pause, seek or restart burst', () => {
  const { bus, rider } = bakery()
  bus.passengers.riders.length = 1
  const samples: number[] = []
  const listen = () => footsteps({ footfall: (_, clip) => samples.push(clip.start) })
  let steps = listen()
  const at = (t: number) => {
    bus.ticks = t
    steps(0, bus, false)
  }
  for (const t of [211, 223, 223, 247, 259, 259, 282, 296, rider.end, 464]) at(t)
  expect(samples).toEqual([cues.city.pavement.start, cues.city.threshold.start, cues.city.sole.start])
  steps = listen()
  at(256)
  at(256)
  at(0)
  at(227)
  expect(samples).toHaveLength(3)
  at(248)
  at(256)
  expect(samples.at(-1)).toBe(cues.city.threshold.start)
  expect(samples).toHaveLength(4)
})

test('The baker turns out of the row without reversing direction or dragging the linen through the pole', () => {
  for (const door of [frontDoor, rearDoor]) {
    const { bus, pose, rig, local } = bakery()
    bus.stop = 1
    bus.passengers.queue(1, door, 4000, 96, 60, 8, 0, 0, 0, 0.145, 0.145)
    let change = 0,
      clearance = Infinity
    const facing = new Vec3(),
      point = new Vec3()
    for (let t = 4000; t <= 4080; t++) {
      pose(t)
      if (t > 4000) change = Math.max(change, facing.distance(rig.coat.right))
      facing.copy(rig.coat.right)
      for (const p of [
        rig.carry.palm.point(point, 0, 0, -0.087).clone(),
        rig.apron.point(point, 0, -0.145, -0.121),
      ]) {
        const { x, z } = local(p)
        clearance = Math.min(clearance, Math.hypot(x + 0.49, z + 6.76))
      }
    }
    expect(change).toBeLessThan(0.1)
    expect(clearance).toBeGreaterThan(0.05)
  }
})

test('Remain standing through the first bend, then sit and rise for Ville Haute', () => {
  const { bus, pose, rig } = bakery()
  bus.splitTicks[0] = 757
  bus.stop = 1
  bus.z = 18
  bus.body.roll = -0.016
  pose(2200)
  expect(rig.sit).toBe(0)
  expect(rig.grip).toBe(1)
  bus.z = -36
  bus.body.roll = 0
  pose(2730)
  expect(rig.sit).toBe(1)
  expect(rig.grip).toBe(0)
  bus.x = stops[1].x
  bus.z = stops[1].z + 28
  bus.body.pitch = -0.0038
  bus.body.acceleration = -4
  pose(4430)
  expect(rig.sit).toBe(0)
  expect(rig.grip).toBe(1)
  expect(rig.head.origin.z).toBeLessThan(rig.pelvis.origin.z - 0.1)
})
