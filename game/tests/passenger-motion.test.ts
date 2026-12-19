import { expect, test } from 'bun:test'
import { Entity, Vec3 } from 'playcanvas'
import { footsteps } from '../src/audio/footsteps.ts'
import { type FootContact, locate } from '../src/city/foot-contact.ts'
import recording from '../src/city/line-10-v2.json'
import { RiderRig } from '../src/city/rider-rig.ts'
import { routeFor, seatX } from '../src/city/rider-steps.ts'
import { halfWidth, rollAngle } from '../src/simulation/articulation.ts'
import { Bus } from '../src/simulation/bus.ts'
import { frontDoor, rearDoor, seatStation } from '../src/simulation/passengers.ts'
import { Playback, readReplay } from '../src/simulation/replay.ts'
import { elevation } from '../src/simulation/streets.ts'

function board(number: number) {
  const b = new Bus()
  b.kneel = 1
  b.body.h = 0.031
  b.body.tail = -0.074
  b.body.roll = 0.005
  b.body.rearRoll = -0.01
  b.body.pitch = 0.003
  b.passengers.queue(0, 3, 145, 96, 60, 0, b.body.h, b.body.tail, 1, 0.145, 0.81)
  const rider = b.passengers.riders.find((r) => r.board === 0 && r.seat === number)
  if (!rider) throw new Error('Unassigned rider')
  const body = new RiderRig(rider)
  const chassis = new Entity(),
    front = new Entity(),
    back = new Entity(),
    trailer = new Entity()
  chassis.addChild(front)
  chassis.addChild(trailer)
  trailer.addChild(back)
  const deg = 180 / Math.PI
  chassis.setPosition(b.x, elevation(b.x, b.z), b.z)
  chassis.setEulerAngles(0, -b.body.h * deg, 0)
  trailer.setLocalEulerAngles(0, (b.body.h - b.body.tail) * deg, 0)
  for (const section of [front, back]) {
    section.setLocalPosition(halfWidth * (Math.cos(rollAngle) - 1), 0.28, 0)
    section.setLocalEulerAngles(
      b.body.pitch * deg,
      0,
      ((section === front ? b.body.roll : b.body.rearRoll) - rollAngle) * deg,
    )
  }
  const seat = new Vec3(seatX(number), number > 24 ? 1.137 : 0.406, seatStation(number))
  const pose = (t: number) => {
    b.ticks = t
    body.update(b, rider, { front, back }, seat, { place() {}, submit() {} })
  }
  pose(200)
  return { b, body, back, rider, pose }
}

test('Opening the bakery doors leaves the waiting line balanced through the first step', () => {
  const replay = readReplay(recording)
  const player = new Playback(replay)
  const bus = new Bus()
  bus.reset(replay.rules)
  const frame = { front: new Entity(), back: new Entity() }
  const line = bus.passengers.riders
    .filter((r) => r.board === 0)
    .map((r) => ({
      rider: r,
      body: new RiderRig(r),
      seat: new Vec3(seatX(r.seat), r.seat > 24 ? 1.137 : 0.406, seatStation(r.seat)),
      previous: new Vec3(),
    }))
  const shadows = { place() {}, submit() {} }
  let maxYield = 0,
    maxRecline = -Infinity,
    maxIdleLean = -Infinity,
    maxJump = 0,
    minKneeDot = 1
  for (let tick = 1; tick <= 468; tick++) {
    bus.step(player.input(bus.ticks))
    if (tick !== 145 && (tick < 136 || tick % 4 !== 0)) continue
    const roll = rollAngle * bus.kneel
    for (const section of [frame.front, frame.back]) {
      section.setLocalPosition(
        bus.x + halfWidth * (Math.cos(roll) - 1),
        elevation(bus.x, bus.z) + 0.32 - halfWidth * Math.sin(roll),
        bus.z,
      )
      section.setLocalEulerAngles(0, 0, (-roll * 180) / Math.PI)
    }
    for (const { body, rider, seat, previous } of line) {
      body.update(bus, rider, frame, seat, shadows)
      maxYield = Math.max(maxYield, body.path.yielding)
      maxRecline = Math.max(maxRecline, -body.coat.back.y)
      if (!body.left.walking && !body.right.walking && !body.sit)
        maxIdleLean = Math.max(maxIdleLean, body.coat.back.y)
      if (tick === 144) {
        previous.copy(body.head.origin)
        for (const leg of [body.left, body.right])
          minKneeDot = Math.min(minKneeDot, leg.thigh.up.dot(leg.calf.up))
      }
      if (tick === 145) maxJump = Math.max(maxJump, previous.distance(body.head.origin))
    }
  }
  expect(bus.body.speed).toBe(0)
  expect(bus.passengers.aboard).toBe(6)
  expect(maxYield).toBe(0)
  expect(maxRecline).toBeLessThan(0.02)
  expect(maxIdleLean).toBeLessThan(Math.sin(0.06))
  expect(maxJump).toBeLessThan(0.004)
  expect(minKneeDot).toBeGreaterThan(Math.cos(0.35))
})

test('Both queues and the one-door terminus plan one threshold crossing per ticket', () => {
  const b = new Bus()
  let crossings = 0,
    joint = false
  for (const stop of [0, 1, 2, 3]) {
    b.ticks = 1200 + stop * 3000
    b.stop = stop
    b.passengers.queue(stop, stop === 3 ? frontDoor : 3, b.ticks, 96, 84, 0, 0, 0, 0, 0.138, 0.19)
    for (const rider of b.passengers.riders) {
      if (rider.event !== stop) continue
      const track = routeFor(rider)
      track.update(b, rider)
      const sill = track.prints.filter((p) => p.support === 'sill')
      expect(sill).toHaveLength(1)
      expect(sill[0]?.at).toBeGreaterThan(rider.start)
      expect(sill[0]?.at).toBeLessThan(rider.end)
      if (stop === 3 && rider.seat === 26)
        joint = track.prints.some((p) => p.support === 'floor' && Math.abs(p.z) < 0.8)
      crossings++
    }
  }
  expect(crossings).toBe(60)
  expect(joint).toBe(true)
})

test('The offline contact and the shoe agree through a wide gap, articulated kneel and rear steps', () => {
  const { b, body, rider, pose } = board(26)
  expect(rider.door).toBe(rearDoor)
  const contact: FootContact = { support: 'floor', x: 0, y: 0, z: 0 }
  const landings = body.path.prints.filter(
    (p) => p.support === 'road' || p.support === 'sill' || (p.support === 'floor' && p.z >= 5.28),
  )
  expect(landings.some((p) => p.support === 'road')).toBe(true)
  expect(landings.filter((p) => p.z >= 5.28 && p.support === 'floor').length).toBeGreaterThanOrEqual(3)
  for (const mark of landings) {
    pose(mark.at)
    const shoe = mark.side < 0 ? body.left : body.right
    locate(contact, mark, body.path.stop, b)
    expect(shoe.sole.origin.distance(new Vec3(contact.x, contact.y, contact.z))).toBeLessThan(0.00002)
  }
})

test('A rear-lobby rider holds a real pole under braking and roll while the occupied hand stays free of it', () => {
  const { b, body, back, pose } = board(19)
  b.stop = 1
  b.splitTicks[0] = 757
  b.body.pitch = 0
  b.body.rearRoll = 0
  pose(1250)
  const hip = body.pelvis.origin.clone()
  const planted = body.right.sole.origin.clone()
  expect(body.grip).toBe(0)
  b.body.rearRoll = 0.023
  pose(1267)
  const pole = back.getWorldTransform().transformPoint(new Vec3(0.568, 1.319, 2.132))
  expect(body.grip).toBe(1)
  expect(body.free.palm.origin.distance(pole)).toBeLessThan(0.00002)
  expect(body.carry.palm.origin.distance(pole)).toBeGreaterThan(0.1)
  expect(body.pelvis.origin.distance(hip)).toBeGreaterThan(0.012)
  b.body.rearRoll = 0
  b.body.pitch = -0.0038
  b.body.acceleration = -4
  pose(1342)
  expect(body.grip).toBe(1)
  expect(body.right.sole.origin.distance(planted)).toBeLessThan(0.00001)
  expect(body.head.origin.z).toBeLessThan(hip.z - 0.058)
})

test('A crowded frame produces one supported cue per landing and no pause or seek burst', () => {
  const { b } = board(19)
  const sounds: FootContact[] = []
  const play = footsteps({
    shot(_time, _clip, level, _rate, _pan, contact) {
      if (!contact) throw new Error('Missing support')
      expect(level).toBeLessThan(0.29)
      sounds.push({ ...contact })
    },
  })
  const advance = (t: number) => {
    b.ticks = t
    play(0, b, true)
  }
  advance(245)
  advance(261)
  const count = sounds.length
  expect(sounds.some((p) => p.support === 'road')).toBe(true)
  expect(sounds.some((p) => p.support === 'sill')).toBe(true)
  advance(261)
  advance(1700)
  advance(250)
  expect(sounds).toHaveLength(count)
})

test('The fold-up pair leaves room on the pavement and queue order holds inside', () => {
  function at(stop: number) {
    const bus = new Bus()
    bus.stop = stop
    bus.passengers.queue(stop, frontDoor | rearDoor, 4000, 96, 60, 8, 0, 0, 0, 0.145, 0.145)
    const frame = { front: new Entity(), back: new Entity() }
    return (seat: number, leaving: boolean, offset: number) => {
      const r = bus.passengers.riders.find((p) => p.seat === seat && (leaving ? p.leave : p.board) === stop)
      if (!r) throw new Error('Missing fixture')
      const body = new RiderRig(r)
      bus.ticks = 4000 + offset
      body.update(bus, r, frame, new Vec3(seatX(seat), 0.406, seatStation(seat)), { place() {}, submit() {} })
      return body
    }
  }
  const upper = at(1),
    avenue = at(2),
    terminus = at(3)
  const chest = (body: RiderRig) => body.coat.point(new Vec3(), 0, 0.29, 0)
  const waiting = avenue(3, true, 84)
  expect(waiting.sit).toBe(1)
  expect(waiting.path.yielding).toBe(1)
  expect(avenue(4, true, 84).path.yielding).toBe(0)
  expect(avenue(3, true, 192).path.yielding).toBe(0)
  expect(chest(upper(14, false, 0)).distance(chest(upper(18, false, 0)))).toBeGreaterThan(0.45)
  expect(chest(avenue(13, false, 0)).distance(chest(avenue(17, false, 0)))).toBeGreaterThan(0.45)
  const aisle = avenue(3, true, 144)
  const outside = avenue(4, true, 144)
  expect(aisle.sit).toBeGreaterThan(0.7)
  expect(aisle.head.origin.distance(chest(outside))).toBeGreaterThan(0.3)
  for (const t of [378, 462, 532, 546]) {
    const leader = chest(terminus(16, true, t)),
      follower = chest(terminus(14, true, t))
    expect(leader.distance(follower)).toBeGreaterThan(0.45)
    if (t >= 462) expect(leader.z).toBeGreaterThan(follower.z)
  }
})
