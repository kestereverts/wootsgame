import { Brake, throttle } from '../simulation/commands.ts'
import { dischargeTime, headerTime, hz, pipeTime, type View } from '../simulation/harvest.ts'
import { cropFlow, follow, unit } from './drive.ts'
import { cues, type Stage } from './voices.ts'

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
  const pour = stage.local(bank.pour, -0.57)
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
    const dt = (run.ticks - previous) / hz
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
    const feed = flow(run.cutCells, dt)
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
    rpm = follow(rpm, targetRpm, dt, rpm < targetRpm ? 0.31 : 0.55)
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
    const side = stage.direction(run.heading, -Math.cos(run.heading), -Math.sin(run.heading), 1.44)
    pour(
      t,
      auger ? 0.427 * Math.min(1, (dischargeTime - run.unloaded) / 48) : 0,
      0.88 + (run.unloaded / dischargeTime) * 0.12,
      0.082,
      side,
    )
    if (down !== run.headerDown || extended !== run.pipeOut)
      stage.shot(t, cues.start.clunk, 0.158, 0.71, swing ? -0.44 : 0.12)
    if ((header !== run.header && !lift) || (pipe !== run.pipe && !swing))
      stage.shot(t, cues.start.stop, 0.26, run.headerDown ? 0.89 : 1.05, pipe !== run.pipe ? -0.51 : 0)
    if (run.targetTick && !target) stage.shot(t, cues.shared.bell, 0.087, 0.84)
    if (auger && !unloading) stage.shot(t, bank.spill, 0.28, 0.75, side)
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
