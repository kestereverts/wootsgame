import { expect, test } from 'bun:test'
import {
  Brake,
  command,
  Header,
  Nitros,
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
  columns,
  cropEdge,
  cut,
  density,
  length,
  meadowCell,
  overTrailer,
  pipeZ,
  railX,
  required,
  rows,
  trailerX,
  trailerZ,
  width,
} from '../src/simulation/field.ts'
import {
  burstRules,
  curvedRules,
  dischargeTime,
  Harvest,
  harvestRules,
  headerTime,
  hz,
  nitrosDuration,
  parkedRules,
  pipeTime,
  rules,
  shortBoostRules,
  taperedRules,
} from '../src/simulation/harvest.ts'
import { speedrunSeed, stream, xoshiro } from '../src/simulation/random.ts'
import { Playback, Recorder, readReplay } from '../src/simulation/replay.ts'
import reference from './fixtures/harvest-v1.json'
import { fieldRun } from './route.ts'

test('xoshiro128** known vector, domain separation and retry', () => {
  const next = xoshiro(1, 2, 3, 4)
  expect(Array.from({ length: 6 }, () => next() * 4294967296)).toEqual([
    11520, 0, 5927040, 70819200, 2031721883, 1637235492,
  ])
  const field = stream(speedrunSeed, 'field'),
    retry = stream(speedrunSeed, 'field'),
    dust = stream(speedrunSeed, 'dust')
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
  const run = new Harvest(undefined, 1)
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
  expect(run).toEqual(new Harvest(undefined, 1))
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
  const run = new Harvest(undefined, 1)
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
  const run = new Harvest(undefined, 1),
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
    expect(recorder.result(run, 'speedrun')).toEqual(record)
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

test('The entire crop starts uncut inside the curved rails and the engine recovers on stubble', () => {
  const run = new Harvest()
  expect(run.mask.includes(255)).toBeFalse()
  expect(run.cutCells).toBe(0)
  const outside = run.mask.filter((v) => v === meadowCell).length
  expect(outside).toBeGreaterThan(0)
  expect(run.area).toBe(cells - outside)
  for (let row = 0; row < rows; row++) {
    const z = (row + 0.5) / density - length / 2
    const start = row * columns
    const strip = run.mask.subarray(start, start + columns)
    expect(strip.indexOf(0)).toBe(Math.round((cropEdge(-1, z) + width / 2) * density))
    expect(strip.lastIndexOf(0) + 1).toBe(Math.round((cropEdge(1, z) + width / 2) * density))
    for (const side of [-1, 1]) {
      const rail = railX(side, z)
      expect(side * (rail - cropEdge(side, z))).toBeGreaterThan(9.8)
      expect(collides(rail - 5 * side, z + 3.5, 0, 1, trailerZ, true)).toBeTrue()
    }
  }
  run.x = 0
  run.step(Header)
  for (let t = 0; t < 10 * hz; t++) run.step(command(1, 0))
  const loaded = run.speed
  const cellsCut = run.cutCells
  expect(run.workload).toBeGreaterThan(0.65)
  run.z = 46
  for (let t = 0; t < 4 * hz; t++) run.step(command(1, 0))
  expect(run.cutCells).toBe(cellsCut)
  expect(run.speed).toBeGreaterThan(loaded + 1)
  expect(run.workload).toBeLessThan(0.01)
})

test('New runs keep the truck at the gate and require a stop before unloading', () => {
  const run = new Harvest()
  expect(run.truckZ).toBe(trailerZ)
  run.x = trailerX + boom
  run.z = trailerZ + 3
  run.cutCells = Math.ceil(run.area * 0.95)
  run.targetTick = 1
  run.pipeOut = true
  run.pipe = pipeTime
  run.speed = 1
  run.step(command(1, 0))
  expect(run.aligned).toBeTrue()
  expect(run.pouring).toBeFalse()
  expect(run.unloaded).toBe(0)
  for (let i = 0; i < hz; i++) run.step(Brake)
  expect(run.phase).toBe('unloading')
  expect(run.truckZ).toBe(trailerZ)
  expect(run.speed).toBe(0)
  const record = fieldRun(true, harvestRules)
  expect(readReplay(record)).toEqual(record)
  expect(record.ticks - record.targetTick).toBeGreaterThan(dischargeTime)
})

test('Rules 9 preserve rolling unload and parking with a stationary fallback', () => {
  const record = fieldRun(true, curvedRules)
  expect(record.rules).toBe(curvedRules)
  expect(fieldRun(true, taperedRules).ticks).toBe(19858)
  expect(readReplay(record)).toEqual(record)
  expect(() => readReplay({ ...record, rules })).toThrow()
  expect(() => readReplay({ ...record, fieldTicks: 1 })).toThrow()
  expect(() => readReplay({ ...record, districts: [] })).toThrow()
  for (const stride of [1, 2, 4]) {
    const run = new Harvest(undefined, curvedRules)
    const playback = new Playback(record)
    let rolling = 0,
      moving = 0
    for (let i = 0; i < record.ticks; i += stride) {
      for (let j = 0; j < stride; j++) {
        const previous = run.truckZ
        run.step(playback.input(run.ticks))
        if (run.truckZ < previous) moving++
        if (run.pouring && run.phase === 'driving') {
          if (!run.targetTick || !run.aligned || run.pipe !== pipeTime) throw new Error('Invalid pour')
          if (run.truckSpeed > 0) rolling++
        }
      }
    }
    expect(rolling).toBeGreaterThan(6 * hz)
    expect(moving).toBeGreaterThan(rolling)
    expect(run.unloaded).toBe(dischargeTime)
    expect(run.phase).toBe('finished')
    expect(run.fill).toBe(0)
    expect(run.ticks).toBe(record.ticks)
    expect(run.cutCells).toBe(record.cutCells)
    expect(run.targetTick).toBe(record.targetTick)
    run.reset()
    expect(run).toEqual(new Harvest(undefined, curvedRules))
  }
  const late = new Harvest(undefined, curvedRules)
  const player = new Playback(record)
  for (let t = 0; t < record.ticks; t++) late.step(player.input(t) & ~Pipe)
  expect(late.phase).toBe('driving')
  expect(late.unloaded).toBe(0)
  late.step(Pipe)
  for (let i = 0; i < pipeTime + dischargeTime; i++) late.step(Brake)
  expect(late.phase).toBe('finished')
  expect(late.ticks).toBeGreaterThan(record.ticks + dischargeTime)
})

test('Rules 9: losing the trailer pauses the pour and the truck waits at the gate without driving through the combine', () => {
  const record = fieldRun(true, curvedRules)
  const run = new Harvest(undefined, curvedRules)
  const player = new Playback(record)
  while (run.ticks < record.targetTick + hz) run.step(player.input(run.ticks))
  const saved = run.unloaded
  expect(saved).toBeGreaterThan(0)
  run.step(Recover)
  expect(run.pouring).toBeFalse()
  expect(run.unloaded).toBe(saved)
  run.x = trailerX
  run.z = trailerZ + 3
  for (let t = 0; t < 10 * hz; t++) {
    run.step(Brake)
    if (collides(run.x, run.z, Math.sin(run.heading), Math.cos(run.heading), run.truckZ))
      throw new Error('Truck entered combine')
  }
  expect(run.truckZ).toBeGreaterThan(trailerZ)
  expect(run.truckSpeed).toBe(0)
  run.x = 0
  for (let t = 0; t < 10 * hz; t++) run.step(Brake)
  expect(run.truckZ).toBe(trailerZ)
  expect(run.unloaded).toBe(saved)
  run.x = trailerX + boom
  run.z = trailerZ
  run.heading = 0
  run.step(Pipe)
  for (let t = 1; t < pipeTime; t++) run.step(Brake)
  expect(run.phase).toBe('unloading')
  for (let t = saved; t < dischargeTime; t++) run.step(0)
  expect(run.phase).toBe('finished')
  expect(run.unloaded).toBe(dischargeTime)
})

test('NITROS spends only powered, held ticks and saves the balance across release and recovery', () => {
  const run = new Harvest()
  run.step(Nitros)
  expect(run.ticks).toBe(0)
  run.step(command(1, 0, Nitros))
  run.step(command(1, 0, Brake | Header | Nitros))
  run.step(command(-1, 0, Nitros))
  expect(run.nitrosLeft).toBe(nitrosDuration)
  for (let i = 0; i < 2 * hz; i++) run.step(command(1, 0))
  const boost = command(1, 0, Nitros)
  for (let i = 0; i < hz; i++) run.step(boost)
  expect(run.boosting).toBeTrue()
  expect(run.nitrosLeft).toBe(6 * hz)
  run.step(command(1, 0))
  expect(run.boosting).toBeFalse()
  run.step(command(1, 0, Brake | Nitros))
  run.step(Nitros)
  run.step(Recover)
  expect(run.nitrosLeft).toBe(6 * hz)
  for (let i = 0; i < 6 * hz; i++) run.step(boost)
  expect(run.nitrosLeft).toBe(0)
  expect(run.boosting).toBeTrue()
  run.step(boost)
  expect(run.boosting).toBeFalse()
  run.reset()
  expect(run.nitrosLeft).toBe(nitrosDuration)
  expect(run.boosting).toBeFalse()
})

test('Rules 11 still spend the whole charge after one tap and older rules ignore it', () => {
  const run = new Harvest(undefined, burstRules)
  run.step(command(1, 0, Header | Nitros))
  for (let i = 1; i < 3 * hz; i++) run.step(command(1, 0))
  expect(run.speed).toBeCloseTo(6.6)
  expect(run.nitrosLeft).toBe(0)
  run.step(command(1, 0))
  expect(run.boosting).toBeFalse()
  run.reset(run.seed, parkedRules)
  run.step(command(1, 0, Header | Nitros))
  expect(run.boosting).toBeFalse()
})

test('Rules 12 retain three seconds of held boost when replayed', () => {
  const run = new Harvest(undefined, shortBoostRules)
  expect(run.nitrosCapacity).toBe(3 * hz)
  run.step(command(1, 0, Header | Nitros))
  run.step(command(1, 0))
  expect(run.nitrosLeft).toBe(3 * hz - 1)
  for (let i = 1; i < 3 * hz; i++) run.step(command(1, 0, Nitros))
  expect(run.nitrosLeft).toBe(0)
})
