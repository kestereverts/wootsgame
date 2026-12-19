import { expect, test } from 'bun:test'
import { bearing, contact, cropFlow, transmission } from '../src/audio/drive.ts'
import v4 from '../src/bangkok/night-v4.json'
import v5 from '../src/bangkok/night-v5.json'
import { automaticGear, Bus, revs } from '../src/simulation/bus.ts'
import { Brake, command, Header, throttle } from '../src/simulation/commands.ts'
import { Harvest, hz } from '../src/simulation/harvest.ts'
import { Journey, Playback, readReplay } from '../src/simulation/replay.ts'

test('One impact when pinned against a fence, with another after backing away', () => {
  for (const stride of [1, 2, 4, 8]) {
    const field = new Harvest()
    const hit = contact()
    let strikes = 0
    for (let tick = 0; tick < hz * 18; tick++) {
      field.step(command(tick < hz * 9 || tick >= hz * 11 ? -1 : 1, 0))
      if (field.ticks % stride === 0 && hit(field.ticks, field.impact, field.speed)) strikes++
    }
    expect(strikes).toBe(2)
  }
  const impact = contact()
  impact(0, 0, 14)
  expect(impact(1, 1, 0)).toBe(1)
  for (let tick = 2; tick < 800; tick += 61) expect(impact(tick, tick, 0)).toBe(0)
  expect(impact(1200, 1200, 0)).toBeLessThan(0.25)
})

test('All forward bus gears use the dashboard revs and reverse never upshifts', () => {
  const bus = new Bus()
  bus.body.throttle = true
  const next = transmission(false)
  const shifts: number[] = []
  let last = 0
  for (let tick = 0; tick <= 16 * hz; tick++) {
    bus.body.speed = tick / hz
    const gear = automaticGear(bus)
    expect(gear).toBe(1 + Math.floor(bus.body.speed / 4.3))
    expect(revs(bus)).toBeGreaterThanOrEqual(1050)
    expect(revs(bus)).toBeLessThan(2010)
    if (tick && tick % 516 === 0) expect(revs(bus)).toBeLessThan(last - 325)
    else expect(revs(bus)).toBeGreaterThanOrEqual(last)
    last = revs(bus)
    const motor = next(tick, revs(bus), 1, automaticGear(bus))
    if (motor.change) {
      expect(motor.pressure).toBe(0)
      shifts.push(motor.change)
    }
  }
  expect(shifts).toEqual([1, 1, 1])
  let rpm = 0
  for (let n = 1; n <= 500; n++) {
    bus.body.speed = -n / 100
    expect(automaticGear(bus)).toBe(-1)
    expect(revs(bus)).toBeGreaterThan(rpm)
    rpm = revs(bus)
  }
})

test('Throttle lift, quickshift, torque return, downshift blip and limiter are distinct', () => {
  const next = transmission(true)
  for (let tick = 0; tick < 80; tick++) next(tick, 9200, 1, 1)
  const before = next(80, 9200, 1, 1).rpm
  expect(next(81, 7200, 1, 2, true).change).toBe(1)
  expect(next(87, 7200, 1, 2, true).pressure).toBe(0)
  expect(next(96, 7200, 1, 2).rpm).toBeLessThan(before)
  expect(next(107, 7200, 1, 2).pressure).toBeGreaterThan(0.95)
  expect(next(108, 7200, 0, 2).lift).toBe(true)
  expect(next(111, 7100, 0, 2).lift).toBe(false)
  expect(next(144, 5500, 0, 2).overrun).toBeGreaterThan(0.6)
  expect(next(151, 6700, 0, 1, true).change).toBe(-1)
  expect(next(158, 6700, 0, 1).pressure).toBeGreaterThan(0.65)
  const fresh = transmission(true)
  expect(fresh(0, 1450, 0, 1).rpm).toBe(1450)
  const limit = fresh(120, 10100, 1, 1)
  expect(limit.pressure).toBeLessThan(limit.load)
})

test('Both motorcycle recordings drive the same audible changes at 120, 60 and 30 updates per second', () => {
  for (const input of [v4, v5]) {
    const trace = readReplay(input)
    const schedules: number[][] = []
    for (const stride of [1, 2, 4]) {
      const drive = new Journey()
      drive.reset(trace.mode, trace.seed, trace.rules)
      const playback = new Playback(trace)
      const next = transmission(true)
      const shifts: number[] = []
      for (let tick = 0; tick < trace.ticks; tick++) {
        const data = playback.input(tick)
        drive.step(data)
        if (drive.ticks % stride) continue
        const bike = drive.ride.bike
        const motor = next(
          drive.ride.ticks,
          bike.rpm,
          data & Brake ? 0 : Math.max(0, throttle(data)),
          bike.gear,
          !!bike.shift,
        )
        if (motor.change) shifts.push(motor.change * bike.gear)
        if (!Number.isFinite(motor.rpm + motor.pressure) || motor.pressure < 0 || motor.pressure > 1)
          throw new Error(`Invalid engine response on rules ${trace.rules} tick ${tick}`)
      }
      expect(drive.finished).toBe(true)
      expect(drive.ticks).toBe(trace.ticks)
      expect(drive.ride.splitTicks).toEqual(trace.districts ?? [])
      expect(shifts.slice(0, 5)).toEqual([2, 3, 4, 5, 6])
      schedules.push(shifts)
    }
    expect(schedules[0]).toEqual(schedules[1])
    expect(schedules[1]).toEqual(schedules[2])
  }
})

test('Turning the camera round swaps stereo sides, independent of the vehicle heading', () => {
  for (let i = 0; i < 128; i++) {
    const h = (Math.PI * i) / 64
    const x = Math.cos(h),
      z = Math.sin(h)
    const listener = { right: { x, z } }
    const rear = { right: { x: -x, z: -z } }
    const pan = bearing(listener, 0, x, z, 1)
    expect(pan).toBeGreaterThan(0.7)
    expect(bearing(rear, 0, x, z, 1)).toBe(-pan)
    expect(bearing(undefined, h, x, z, 1)).toBe(pan)
    expect(bearing(listener, 0, z, -x, 1)).toBe(0)
  }
})

function passLoad(x: number, version: number) {
  const means: number[] = []
  for (const stride of [1, 2, 3, 4, 5, 6, 8]) {
    const field = new Harvest(undefined, version)
    field.x = x
    const flow = cropFlow()
    let sum = 0,
      count = 0,
      feed = 0
    for (let tick = 0; tick < 33 * hz; tick++) {
      field.step(command(1, 0, tick === 0 ? Header : 0))
      if (field.ticks % stride) continue
      feed = flow(field.cutCells, stride / hz)
      if (tick >= 4 * hz && tick < 27 * hz) {
        sum += feed
        count++
      }
    }
    expect(feed).toBeLessThan(0.01)
    means.push(sum / count)
  }
  expect(Math.max(...means) - Math.min(...means)).toBeLessThan(0.005)
  return Math.min(...means)
}

test('Cutting audio follows the available wheat at every frame rate and runs out over stubble', () => {
  expect(passLoad(19.2, 1)).toBeGreaterThan(0.95)
  const full = passLoad(0, 8)
  const edge = passLoad(19.2, 8)
  expect(full).toBeGreaterThan(0.85)
  expect(edge).toBeGreaterThan(0.6)
  expect(edge).toBeLessThan(full - 0.2)
})
