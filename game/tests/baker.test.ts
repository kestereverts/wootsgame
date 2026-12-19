import { expect, test } from 'bun:test'
import { Entity, Mat4, Vec3 } from 'playcanvas'
import { bakerFootsteps } from '../src/audio/baker.ts'
import { cues } from '../src/audio/voices.ts'
import { BakerRig } from '../src/city/baker-rig.ts'
import { isBaker, row } from '../src/city/baker-steps.ts'
import { rollAngle } from '../src/simulation/articulation.ts'
import { Bus } from '../src/simulation/bus.ts'
import { frontDoor, rearDoor } from '../src/simulation/passengers.ts'
import { elevation, stops } from '../src/simulation/streets.ts'

function bakery(gap = 0.145, door = frontDoor) {
  const bus = new Bus()
  bus.passengers.queue(0, door, 145, 96, 60, 0, 0, 0, 1, gap, gap)
  const rider = bus.passengers.riders.find(isBaker)
  if (!rider) throw new Error('Baker missing')
  const rig = new BakerRig()
  const seat = new Vec3(-0.961, 0.406, row)
  const frame = { front: new Entity(), back: new Entity() }
  const floor = elevation(bus.x, bus.z)
  for (const section of [frame.front, frame.back]) {
    section.setPosition(stops[0].kerb.x - 1.275 - gap, floor + 0.28, bus.z)
    section.setEulerAngles(0, 0, (-rollAngle * 180) / Math.PI)
  }
  const shadows = { place() {}, submit() {} }
  const pose = (t: number) => {
    bus.ticks = t
    rig.update(bus, rider, frame, seat, shadows)
  }
  function local(p: Vec3, section = frame.front) {
    return new Mat4().invert(section.getWorldTransform()).transformPoint(p)
  }
  return { bus, rider, pose, rig, frame, local, floor }
}

test('Two supports at the sill, then a grip that stays on the sprung pole during pull-away', () => {
  const { rig, pose, local, frame, floor, bus } = bakery()
  pose(256)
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
  const samples: number[] = []
  const listen = () => bakerFootsteps({ shot: (_, clip) => samples.push(clip.start) })
  let steps = listen()
  const at = (t: number) => {
    bus.ticks = t
    steps(0, bus, false)
  }
  for (const t of [211, 223, 223, 247, 259, 259, 282, 296, rider.end, 464]) at(t)
  expect(samples).toEqual([cues.city.shuffle.start, cues.city.heel.start, cues.city.sole.start])
  steps = listen()
  at(256)
  at(256)
  at(0)
  at(227)
  expect(samples).toHaveLength(3)
  at(248)
  at(256)
  expect(samples.at(-1)).toBe(cues.city.heel.start)
  expect(samples).toHaveLength(4)
})
