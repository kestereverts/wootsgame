import { expect, test } from 'bun:test'
import {
  Brake,
  command,
  Header,
  Pipe,
  Recover,
  steering,
  throttle,
  validCommand,
} from '../src/simulation/commands.ts'
import {
  boom,
  cells,
  collides,
  cut,
  density,
  overTrailer,
  pipeZ,
  required,
  trailerX,
  trailerZ,
} from '../src/simulation/field.ts'
import { dischargeTime, Harvest, headerTime, hz, pipeTime, rules } from '../src/simulation/harvest.ts'
import { campaignSeed, stream, xoshiro } from '../src/simulation/random.ts'
import { Playback, Recorder, readReplay } from '../src/simulation/replay.ts'
import reference from './fixtures/harvest-v1.json'
import { fieldRun } from './route.ts'

test('xoshiro128** known vector, domain separation and retry', () => {
  const next = xoshiro(1, 2, 3, 4)
  expect(Array.from({ length: 6 }, () => next() * 4294967296)).toEqual([
    11520, 0, 5927040, 70819200, 2031721883, 1637235492,
  ])
  const field = stream(campaignSeed, 'field'),
    retry = stream(campaignSeed, 'field'),
    dust = stream(campaignSeed, 'dust')
  for (let i = 0; i < 32; i++) {
    const n = field()
    expect(n).not.toBe(dust())
    expect(retry()).toBe(n)
  }
  expect(() => stream('bad', 'field')).toThrow()
})

test('all pairs of quantised axes round-trip independently of actions', () => {
  for (let drive = -127; drive <= 127; drive++)
    for (let turn = -127; turn <= 127; turn++) {
      const data = command(drive / 127, turn / 127, Header | Brake | Pipe | Recover)
      if (!validCommand(data) || throttle(data) !== drive / 127 || steering(data) !== turn / 127)
        throw new Error('Bad axes')
    }
  for (const n of [-1, 128, 32768, 1 << 20, 3.8]) expect(validCommand(n)).toBeFalse()
})

test('cut cells have area and overlap is never harvested twice', () => {
  const mask = new Uint8Array(cells)
  let n = 0
  for (let i = 0; i <= 1000; i++) n += cut(mask, 0, i / 100, 0, 1)
  expect(Math.abs(n / (density * density) - 100)).toBeLessThan(3)
  for (let i = 1000; i >= 0; i--) expect(cut(mask, 0, i / 100, 0, 1)).toBe(0)
})

test('start, header engagement, reverse, brake, collision and recovery', () => {
  const run = new Harvest()
  run.step(0)
  run.step(Recover)
  expect<Harvest['phase']>(run.phase).toBe('ready')
  expect(run.ticks).toBe(0)
  run.step(Header)
  for (let i = 1; i < headerTime; i++) run.step(0)
  expect(run.header).toBe(headerTime)
  for (let i = 0; i < hz * 5; i++) run.step(command(1, 0))
  const harvested = run.cutCells
  expect(harvested).toBeGreaterThan(0)
  for (let i = 0; i < hz; i++) run.step(Brake)
  expect(run.speed).toBe(0)
  const stopped = run.cutCells
  for (let i = 0; i < 20 * hz; i++) run.step(command(-1, 0))
  expect(run.cutCells).toBe(stopped)
  expect(run.impact).toBeGreaterThan(0)
  expect(run.speed).toBe(0)
  const t = run.ticks,
    z = run.z
  run.step(Recover)
  expect(run.ticks).toBe(t + 1)
  expect(run.z).toBeLessThan(z)
  expect(run.cutCells).toBe(stopped)
  run.reset()
  expect(run.mask.some(Boolean)).toBeFalse()
  expect(run).toEqual(new Harvest())
})

test('truck, fence and pipe agree with rendered footprints', () => {
  expect(collides(trailerX, trailerZ, 0, 1)).toBeTrue()
  expect(collides(39, 0, 0, 1)).toBeTrue()
  expect(collides(0, -62, 0, 1)).toBeTrue()
  expect(collides(trailerX + 5, trailerZ, 0, 1)).toBeTrue()
  expect(collides(trailerX + boom, trailerZ, 0, 1)).toBeFalse()
  expect(overTrailer(trailerX + boom, trailerZ - pipeZ, 0, 1)).toBeTrue()
  expect(overTrailer(trailerX + boom + 1, trailerZ, 0, 1)).toBeFalse()
})

test('unloading gate over all pipe positions, coverage boundary, speed and alignment', () => {
  const run = new Harvest()
  for (let i = 0; i <= pipeTime; i++)
    for (const enough of [true, false])
      for (const fast of [true, false])
        for (const aligned of [true, false]) {
          run.phase = 'driving'
          run.cutCells = required - (enough ? 0 : 1)
          run.targetTick = enough ? 1 : 0
          run.x = trailerX + boom + (aligned ? 0 : 2)
          run.z = trailerZ
          run.pipe = i
          run.pipeOut = true
          run.speed = fast ? 0.8 : 0
          run.step(0)
          expect<Harvest['phase']>(run.phase).toBe(
            enough && !fast && aligned && i + 1 >= pipeTime ? 'unloading' : 'driving',
          )
        }
  run.phase = 'unloading'
  const start = run.ticks
  for (let i = 1; i <= dischargeTime; i++) {
    run.step(command(1, -1, Recover | Pipe | Header))
    expect<Harvest['phase']>(run.phase).toBe(i === dischargeTime ? 'finished' : 'unloading')
    expect(run.unloaded).toBe(i)
  }
  run.step(command(-1, 1, Recover))
  expect(run.ticks).toBe(start + dischargeTime)
})

test('recorded full route reaches the trailer near three minutes with identical checkpoints at 30, 60 and 120 fps', () => {
  const record = fieldRun()
  expect(record.ticks).toBeGreaterThan(hz * 160)
  expect(record.ticks).toBeLessThan(hz * 190)
  expect(record.cutCells).toBeGreaterThanOrEqual(required)
  expect(readReplay(JSON.parse(JSON.stringify(record)))).toEqual(record)
  const run = new Harvest(),
    recorder = new Recorder()
  const checkpoints: number[][] = []
  for (const group of [1, 2, 4]) {
    run.reset()
    recorder.reset()
    const playback = new Playback(record)
    let index = 0
    for (let i = 0; i < record.ticks; i += group) {
      for (let j = 0; j < group; j++) {
        const data = playback.input(run.ticks)
        recorder.record(run.ticks, data)
        run.step(data)
      }
      if (run.ticks % hz === 0 || run.phase === 'finished') {
        const snapshot = [
          run.x,
          run.z,
          run.heading,
          run.speed,
          run.ticks,
          run.cutCells,
          run.unloaded,
          run.suspension.lift,
          run.suspension.pitch,
          run.suspension.roll,
          ...run.suspension.wheels.flatMap((w) => [w.height, w.angle, w.travel, w.steer]),
          run.mask.reduce((h, v) => Math.imul(h ^ v, 16777619), 2166136261),
        ]
        if (group === 1) checkpoints.push(snapshot)
        else expect(checkpoints[index]).toEqual(snapshot)
        index++
      }
    }
    expect<Harvest['phase']>(run.phase).toBe('finished')
    expect(recorder.result(run, 'campaign')).toEqual(record)
  }
  for (const invalid of [
    { ticks: record.ticks - 1 },
    { rules: rules + 1 },
    { seed: 'bad' },
    { mode: 'time' },
    { targetTick: 0 },
    { cutCells: required },
    { commands: [0, 1, 0, 2] },
    { commands: [0, 128] },
    { commands: [0, 0] },
  ]) {
    expect(() => readReplay({ ...record, ...invalid })).toThrow()
  }
})

test('rules v1 preserve the reference keyboard drive and reject truncated and reordered runs', () => {
  const replay = readReplay(reference)
  expect(fieldRun(true)).toEqual(replay)
  expect(() => readReplay({ ...replay, commands: replay.commands.slice(0, -2) })).toThrow()
  expect(() => readReplay({ ...replay, commands: [0, Header, 3, Brake, 1, Pipe] })).toThrow()
  expect(() => readReplay({ ...replay, ticks: replay.ticks + 1 })).toThrow()
})
