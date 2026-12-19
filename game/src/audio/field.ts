import { Brake, throttle } from '../simulation/commands.ts'
import {
  boom,
  columns,
  density,
  headland,
  length,
  meadowCell,
  pipeZ,
  rows,
  width,
} from '../simulation/field.ts'
import { dischargeTime, headerTime, hz, pipeTime, taperedRules, type View } from '../simulation/harvest.ts'
import { roadDistance, roadHalfWidth } from '../world/farm-road.ts'
import { lane } from '../world/layout.ts'
import { cropFlow, follow, unit } from './drive.ts'
import { cues, type Stage } from './voices.ts'

export function surface(run: View, x: number, z: number) {
  if ((z < -40 && Math.abs(x - lane(z)) < 2.86) || (run.curved && roadDistance(x, z) < roadHalfWidth))
    return 'road'
  const i = Math.floor((x + width / 2) * density),
    j = Math.floor((z + length / 2) * density)
  if (i < 0 || j < 0 || i >= columns || j >= rows) {
    if (
      run.version === taperedRules &&
      Math.abs(x) < width / 2 + headland &&
      Math.abs(z) < length / 2 + headland
    )
      return 'stubble'
    return 'grass'
  }
  const cell = run.mask[j * columns + i]
  return cell === meadowCell ? 'grass' : cell === 255 ? 'stubble' : 'soil'
}

function tyres(stage: Stage) {
  const tread = stage.local(cues.field.tread)
  const roll = stage.local(cues.shared.tyre)
  const stems = stage.local(cues.field.crop)
  const straw = stage.local(cues.field.dry)
  return (t: number, run: View, load: number) => {
    const body = run.suspension
    const c = Math.cos(run.heading),
      s = Math.sin(run.heading)
    let grass = 0,
      road = 0,
      harvested = 0,
      soil = 0,
      lug = 0,
      balance = 0
    for (const w of body.wheels) {
      const x = run.x + w.side * c - w.back * s,
        z = run.z + w.side * s + w.back * c
      const rolling = Math.hypot(run.speed - body.yawRate * w.side, body.yawRate * w.back)
      const amount = unit(rolling / 5.5) * (w.back ? 0.21 : 0.29)
      const ground = surface(run, x, z)
      if (ground === 'road') road += amount
      else if (ground === 'grass') grass += amount
      else if (ground === 'stubble') harvested += amount
      else soil += amount
      balance += amount * w.side * (ground === 'road' ? 1 : ground === 'stubble' ? 0.72 : 0.29)
      lug += amount * Math.cos(w.angle * (w.back ? 18 : 22))
    }
    const velocity = unit(Math.abs(run.speed) / 7.5)
    const weight = 0.86 + 0.21 * load + 0.18 * run.fill + 0.18 * lug
    const side = (stage.ear.right.x * c + stage.ear.right.z * s) * balance * 0.64
    const pressure = 0.126 * soil + 0.069 * harvested + 0.143 * road + 0.031 * grass
    tread(t, weight * pressure, 0.46 + 0.52 * velocity + 0.38 * road, 0.069, side)
    roll(t, weight * (0.146 * road + 0.035 * soil), 0.57 + 0.52 * velocity, 0.06, side)
    stems(t, 0.115 * grass, 0.46 + 0.31 * velocity, 0.074, side)
    straw(t, 0.133 * harvested * weight, 0.62 + 0.53 * velocity, 0.057, side)
  }
}

export function harvest(stage: Stage) {
  const bank = cues.field
  const idle = stage.engine(cues.start.field)
  const block = stage.engine(bank.block, 0.14)
  const work = stage.engine(bank.work, -0.08)
  const cab = stage.engine(cues.start.governor)
  const diesel = stage.engine(bank.diesel)
  const reel = stage.local(bank.reel)
  const straw = stage.local(bank.dry, 0.43)
  const crop = stage.local(bank.crop, -0.34)
  const outlet = stage.spot()
  const pour = outlet.loop(bank.pour)
  const rolling = tyres(stage)
  const pump = stage.engine(cues.start.pump, -0.2)
  const fittings = stage.local(cues.shared.loose, 0.21, stage.action)
  const spring = stage.local(cues.shared.spring, -0.34)
  const flow = cropFlow()
  let previous = 0,
    rpm = 850,
    speed = 0
  let spinPhase = 0
  let header = 0,
    pipe = 0,
    target = false,
    boosting = false,
    unloading = false,
    down = false,
    extended = false

  return (t: number, run: View, input: number, inside: boolean) => {
    const dt = stage.priming ? 0 : (run.ticks - previous) / hz
    const moving = Math.abs(run.speed)
    const boost = run.boosting
    if (boost && !boosting) stage.shot(t, cues.start.dump, 0.26, 1.52, -0.15)
    if (!boost && boosting) stage.shot(t, cues.start.dump, 0.16, 0.79, 0.14)
    boosting = boost
    const auger = run.pouring
    const knives = run.header / headerTime
    const lift = run.header > 0 && run.header < headerTime
    const swing = run.pipe > 0 && run.pipe < pipeTime
    const driving = input & Brake || run.phase === 'unloading' ? 0 : Math.abs(throttle(input))
    const acceleration = dt ? unit((moving - speed) / (dt * 2.6)) : 0
    const feed = flow(run.cutCells, dt, stage.priming)
    const load = unit(
      0.28 * driving +
        0.46 * acceleration +
        0.23 * knives +
        0.37 * feed +
        (0.11 * run.cutCells) / run.area +
        (auger ? 0.69 : 0) +
        (lift || swing ? 0.16 : 0),
    )
    const governor = Math.max(knives, auger ? 0.86 : 0, 0.47 * driving + (0.37 * moving) / 7.5)
    const targetRpm =
      850 +
      1090 * governor +
      (boost ? 740 * driving : 0) -
      feed * 51 -
      run.workload * 125 -
      acceleration * 67 +
      (swing ? 65 : 0)
    rpm = stage.priming ? targetRpm : follow(rpm, targetRpm, dt, rpm < targetRpm ? 0.31 : 0.55)
    rolling(t, run, load)
    stage.room.valley(t, (stage.ear.x + run.x) / 2, (stage.ear.z + run.z) / 2, inside)
    const revs = rpm + 5.2 * Math.sin(t * 3.14) + 3.1 * Math.sin(t * 5.1)
    const spin = unit((rpm - 940) / 795)
    idle(t, 0.422 * (1 - spin), revs / 855)
    block(t, (0.21 - 0.11 * spin) * (inside ? 0.37 : 1), revs / 851)
    work(t, spin * (0.195 + 0.113 * load) * (inside ? 0.46 : 1), revs / 1920)
    cab(t, (inside ? 0.412 : 0.219) * spin, revs / 1840)
    diesel(t, 0.165 + 0.184 * load, revs / 1800)
    stage.turbo(
      t,
      0.042 * load + (boost ? 0.14 * driving : 0),
      0.4 + revs / 2800 + load * 0.07,
      boost ? 0.07 : 0.23,
    )
    spinPhase = (spinPhase + dt * run.reelSpeed) % (2 * Math.PI)
    const bat = Math.cos(6 * spinPhase)
    reel(t, knives * (0.086 + feed * 0.057) * (1 + 0.19 * bat), 0.53 + 0.46 * knives, 0.047)
    straw(t, 0.099 * feed * (1 + 0.22 * bat), 0.74 + 0.27 * feed, 0.041)
    crop(t, 0.063 * feed, 0.79 + 0.11 * feed + 0.026 * Math.sin(t * 0.63), 0.105)
    pump(
      t,
      lift || swing ? 0.174 : 0,
      swing ? 0.76 + (run.pipe / pipeTime) * 0.22 : 0.88 + knives * 0.36,
      0.043,
    )
    const c = Math.cos(run.heading),
      s = Math.sin(run.heading)
    if (auger)
      outlet.locate(t, run.x - boom * c - pipeZ * s, 3.54, run.z - boom * s + pipeZ * c, inside ? 0.62 : 0)
    pour(
      t,
      auger ? 0.427 * Math.min(1, (dischargeTime - run.unloaded) / 48) : 0,
      0.88 + (run.unloaded / dischargeTime) * 0.12,
      0.082,
    )
    if (down !== run.headerDown || extended !== run.pipeOut)
      stage.shot(t, cues.start.clunk, 0.158, 0.71, swing ? -0.44 : 0.12)
    if ((header !== run.header && !lift) || (pipe !== run.pipe && !swing))
      stage.shot(t, cues.start.stop, 0.26, run.headerDown ? 0.89 : 1.05, pipe !== run.pipe ? -0.51 : 0)
    if (run.targetTick && !target) stage.shot(t, cues.shared.bell, 0.087, 0.84)
    if (auger && !unloading) outlet.shot(t, bank.spill, 0.28, 0.75)
    const body = run.suspension
    const jolt = unit((Math.abs(body.vertical) - 0.069) * 11 + Math.abs(body.pitchRate) * 2.1)
    const twist = unit(3.1 * Math.abs(body.rollRate) + 0.54 * Math.abs(body.yawRate))
    fittings(t, (inside ? 0.074 : 0.038) * jolt, 0.66 + 0.26 * jolt, 0.088)
    spring(t, twist * 0.098, 0.73 + 0.23 * twist, 0.092)
    stage.motion(t, run.ticks, run.speed, run.impact, run.recoveries, 0)
    previous = run.ticks
    speed = moving
    header = run.header
    pipe = run.pipe
    target = !!run.targetTick
    down = run.headerDown
    extended = run.pipeOut
    unloading = auger
  }
}
