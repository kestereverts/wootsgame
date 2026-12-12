import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, motion, tyre } from '../src/physics.ts'
import { angle, atStop, offset, start, step, stops, tick, ticksPerSecond } from '../src/drive.ts'

function drive(state, input, seconds) {
  for (let i = 0; i < Math.round(seconds * ticksPerSecond); i++) {
    step(state, { gas: false, reverse: false, brake: false, turn: 0, ...input })
  }
}

test('timer starts with motion, and turning pulls the rear section along', () => {
  const b = start()
  drive(b, {}, 1)
  assert.equal(b.elapsedTicks, 0)
  drive(b, { gas: true, turn: -1 }, 1.6)
  assert.ok(b.h < b.tail && b.h < 0)
  assert.equal(b.elapsedTicks, 192)
  drive(b, { brake: true }, 1.25)
  assert.equal(b.speed, 0)
})

test('a short steering tap sets a new heading that holds as the rear straightens', () => {
  for (const turn of [-1, 1]) {
    const b = { ...start(), speed: 12, x: 0 }
    drive(b, { turn }, 0.1)
    drive(b, {}, 0.05)
    assert.equal(b.steer, 0)
    // Yaw inertia carries the turn briefly after the wheels return to centre.
    const released = b.h
    drive(b, {}, 0.6)
    const heading = b.h
    assert.ok((heading - released) * turn > 0)
    assert.ok(heading * turn > 0 && Math.abs(heading) < 0.135)
    const bend = Math.abs(angle(heading - b.tail))
    drive(b, {}, 1)
    assert.ok(Math.abs(angle(heading - b.tail)) < bend / 2)
    assert.ok(Math.abs(angle(b.h - heading)) < 0.0015)
  }
})

test('a folded rear reacts through the joint without overriding the steering input', () => {
  for (const speed of [8, -3]) {
    const straight = { ...start(), x: 0, speed }
    const bent = { ...structuredClone(straight), tail: 0.3 }
    for (const b of [straight, bent]) {
      drive(b, { turn: 1 }, 0.15)
      drive(b, {}, 0.5)
      assert.equal(b.hit, 0)
    }
    assert.notEqual(straight.tail, bent.tail)
    assert.equal(straight.steer, bent.steer)
    assert.ok(Math.abs(bent.h - straight.h) < 0.01)
    assert.ok(bent.h * speed > 0)
    const bend = Math.abs(angle(bent.tail - bent.h))
    assert.ok(speed > 0 ? bend < 0.3 : bend > 0.3)
  }
})

test('reversing into the course boundary stops both sections and allows recovery', () => {
  const b = start()
  drive(b, { reverse: true }, 10)
  assert.ok(b.hit > 0)
  assert.equal(b.speed, 0)
  const y = b.y
  drive(b, { gas: true }, 1)
  assert.ok(b.y > y)
})

test('a folded bus cannot register a stop, moving interrupts boarding', () => {
  const b = { ...start(), ...stops[0], tail: 0.6, running: true }
  assert.equal(atStop(b), false)
  b.tail = 0
  drive(b, {}, 0.7)
  assert.equal(b.stop, 0)
  drive(b, { gas: true }, 0.1)
  assert.equal(b.dwellTicks, 0)
  drive(b, { brake: true }, 1.2)
  assert.equal(b.stop, 1)
  assert.equal(b.dwellTicks, 0)
})

test('heading wrap and end of run freeze', () => {
  assert.ok(Math.abs(angle(2 * Math.PI - 0.03) + 0.03) < 1e-8)
  const b = { ...start(), ...stops[2], stop: 2, tail: -Math.PI, running: true }
  drive(b, {}, 1.1)
  assert.equal(b.stop, 3)
  const final = structuredClone(b)
  drive(b, { gas: true }, 2)
  assert.deepEqual(b, final)
})

test('braking uses the same tyre force budget as cornering', () => {
  const free = tyre(12, -5, 40000, 0, 0.5, 6.8)
  const braking = tyre(12, -5, 40000, -16000, 0.5, 6.8)
  assert.ok(free.y > 19000 && braking.y < free.y * 0.7)
  assert.ok(Math.hypot(braking.x, braking.y) <= 20000)
  assert.equal(tyre(12, 5, 40000, -25000, 0.5, 6.8).y, 0)
})

test('full throttle and lock run wide with finite grip, even away from the kerbs', () => {
  const b = { ...motion(), speed: 16 }
  for (let i = 0; i < 480; i++) {
    const pose = advance(b, { turn: 1, gas: true, brake: false, reverse: false }, 1 / 120)
    b.h = pose.h
    b.tail = pose.tail
  }
  assert.ok(b.speed > 15)
  assert.ok(b.speed / b.yaw > 48 && b.speed / b.yaw < 65)
  assert.ok(b.frontSlip > 0.2 && b.scrub > 0.8)
  assert.ok(b.sideG > 0.4 && b.sideG < 0.55)
  assert.ok(b.rearG > 0.35 && b.rearG < 0.6)
})

test('the first corner is possible at 30 km/h but the same line at 58 hits the outer kerb', () => {
  const slow = { ...start(), speed: 30 / 3.6, y: 108.91, stop: 1 }
  const fast = { ...structuredClone(slow), speed: 16 }
  drive(fast, { turn: 1 }, 1.5)
  assert.ok(fast.hit > 0 && fast.y > 125 && fast.h < 0.4)
  assert.equal(fast.speed, 0)
  assert.equal(fast.yaw, 0)
  assert.equal(fast.rearYaw, 0)
  drive(slow, { turn: 1 }, 3.75)
  assert.ok(slow.speed > 4 && slow.h > 1.55 && slow.h < 1.7)
  assert.ok(slow.roll > 0 && slow.rearRoll > 0)
  assert.ok(slow.h - slow.tail > 0.45)
})

test('braking pitches the body forward and the springs settle at rest', () => {
  const b = { ...start(), speed: 12 }
  drive(b, { brake: true }, 0.6)
  assert.ok(b.pitch < -0.01)
  drive(b, { brake: true }, 4)
  assert.equal(b.speed, 0)
  assert.ok(Math.abs(b.pitch) < 0.0001)
})

test('reverse jackknife stops at the hinge limit and pulling forward unfolds the bus', () => {
  const b = { ...start(), x: 0, y: 70, tail: 0.45 }
  drive(b, { reverse: true }, 3)
  assert.ok(b.hit > 0 && Math.abs(angle(b.tail - b.h)) > 0.95)
  drive(b, { gas: true }, 2)
  assert.ok(b.speed > 0 && Math.abs(angle(b.tail - b.h)) < 0.7)
})

test('heading is clockwise in radians and travel is metres per second times seconds', () => {
  assert.equal(tick, 1 / 120)
  const east = offset({ x: 0, y: 0, h: Math.PI / 2 }, 0, 5)
  assert.equal(east.x, 5)
  assert.ok(Math.abs(east.y) < 1e-12)
  const b = start()
  step(b, { gas: true, reverse: false, turn: 0, brake: false })
  assert.ok(b.speed > 0)
  assert.equal(b.travel, b.speed * tick)
  assert.equal(b.y, 27 + b.travel)
})

test('every boarding state advances once after 120 consecutive eligible ticks or resets', () => {
  for (const [stop, target] of stops.entries()) {
    for (let dwellTicks = 0; dwellTicks < 120; dwellTicks++) {
      for (const eligible of [true, false]) {
        const b = { ...start(), ...target, tail: target.h, stop, dwellTicks, running: true }
        if (!eligible) b.x += 8
        step(b, { gas: false, reverse: false, turn: 0, brake: false })
        const boarded = eligible && dwellTicks === 119
        assert.equal(b.stop, stop + Number(boarded))
        assert.equal(b.dwellTicks, eligible && !boarded ? dwellTicks + 1 : 0)
      }
    }
  }
})

test('finish is terminal under all digital driving commands', () => {
  const b = { ...start(), stop: stops.length, running: true, elapsedTicks: 5000 }
  const final = structuredClone(b)
  for (let buttons = 0; buttons < 8; buttons++) {
    for (const turn of [-1, 0, 1]) {
      step(b, { gas: !!(buttons & 1), reverse: !!(buttons & 2), brake: !!(buttons & 4), turn })
      assert.deepEqual(b, final)
    }
  }
})

test('each run reuses its own pose and tyre buffers', () => {
  const b = start()
  const other = start()
  const initial = structuredClone(other)
  const { front, middle, rear, pose } = b.scratch
  drive(b, { gas: true, turn: 1 }, 0.5)
  assert.equal(b.scratch.front, front)
  assert.equal(b.scratch.middle, middle)
  assert.equal(b.scratch.rear, rear)
  assert.equal(b.scratch.pose, pose)
  assert.ok(pose.forward > 0)
  assert.deepEqual(other, initial)
})
