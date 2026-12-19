import { isBaker } from '../city/baker-steps.ts'
import { expressX, railZ } from '../city/timetable.ts'
import { angle } from '../simulation/articulation.ts'
import { automaticGear, type BusView, revs } from '../simulation/bus.ts'
import { throttle } from '../simulation/commands.ts'
import { hz } from '../simulation/harvest.ts'
import { frontDoor } from '../simulation/passengers.ts'
import { bakerFootsteps } from './baker.ts'
import { transmission, unit } from './drive.ts'
import { cues, type Stage } from './voices.ts'

export function service(stage: Stage) {
  const bank = cues.city
  const idle = stage.engine(cues.start.city)
  const drive = stage.engine(bank.drive)
  const high = stage.engine(bank.open)
  const diesel = stage.engine(bank.diesel)
  const charge = stage.engine(bank.charge, -0.15)
  const gearbox = stage.engine(bank.gearbox, 0.19)
  const squeal = stage.local(bank.squeal, -0.15)
  const springs = stage.local(bank.piston, 0.35)
  const doors = stage.local(bank.piston, 0.55, stage.action)
  const express = stage.nearby(bank.express)
  const bellows = stage.local(cues.shared.spring, -0.21, stage.action)
  const cabin = stage.local(bank.interior, 0.15, stage.action)
  const steps = [bank.step, bank.sole, bank.heel, bank.shuffle] as const
  const baker = bakerFootsteps(stage)
  const engine = transmission(false)
  let previous = 0,
    speed = 0,
    stop = 0,
    lastReply = -hz,
    lastRefusal = -hz,
    lastBrake = -hz,
    brakeAir = 0
  let service: BusView['service'] = 'driving'

  return (t: number, run: BusView, input: number, cab: boolean) => {
    const b = run.body,
      ticks = run.ticks,
      v = Math.abs(b.speed)
    const power = b.throttle ? Math.abs(throttle(input)) : 0
    const governor = b.speed >= 15.5 ? 0.42 + 0.58 * unit((16 - b.speed) * 2) : 1
    const motor = engine(ticks, revs(run), power * governor, automaticGear(run))
    const { pressure, overrun } = motor
    const rpm = motor.rpm + 4.8 * Math.sin(t * 7.3) + 2.95 * Math.sin(t * 13.3)
    const mid = unit((rpm - 820) / 429)
    const top = unit((rpm - 1275) / 539)
    const kick = 0.232 + pressure * 0.278
    idle(t, 0.28 * (1 - mid), rpm / 800)
    diesel(t, 0.184 + 0.149 * pressure, rpm / 1200)
    drive(t, mid * Math.sqrt(1 - top) * kick, rpm / 1260)
    high(t, Math.sqrt(top) * kick, rpm / 1760)
    charge(t, 0.084 * (1 - mid) + pressure * 0.071, rpm / 904)
    gearbox(t, (cab ? 0.193 : 0.125) * (0.32 + mid + 0.6 * overrun), rpm / 1110, 0.099)
    stage.turbo(t, motor.load * (0.019 + 0.046 * mid), 0.35 + rpm / 2300 + pressure * 0.18, 0.19)
    if (motor.change) stage.shot(t + 0.071, cues.start.clunk, motor.change > 0 ? 0.092 : 0.073, 0.63)
    const slowing = b.braking && v > 0.16
    if (speed > 0) brakeAir = unit(brakeAir + ((b.braking ? 1.94 : -0.78) * (ticks - previous)) / hz)
    squeal(t, slowing ? 0.044 * unit(1 - v / 4.5) : 0, 0.88 + v * 0.035, 0.052)
    if (speed > 0 && !v && ticks - lastBrake > hz && ticks - run.collisionTick > 24) {
      stage.shot(t, cues.start.dump, 0.053 + brakeAir * 0.168, 1.17 - 0.2 * brakeAir, -0.29)
      lastBrake = ticks
    }

    if (!v) brakeAir = 0
    const state = run.service
    const open = state === 'opening',
      close = state === 'closing'
    const side = run.doors & frontDoor ? 0.57 : 0.21
    const lowering = state === 'lowering'
    const pressureDrop = lowering
      ? 0.13 * (1.2 - run.kneel)
      : state === 'rising'
        ? 0.081 * (0.38 + run.kneel)
        : 0
    springs(t, pressureDrop, lowering ? 0.78 : 0.57, 0.09)
    doors(t, open || close ? 0.152 : 0, 0.91 + 0.22 * run.door, 0.046, side)
    if (service !== state) {
      if (lowering) stage.shot(t, cues.start.dump, 0.19, 0.68, 0.45)
      if (open) stage.shot(t, bank.hinge, 0.29, 1.42, side)
      if (close) stage.shot(t, cues.shared.bell, 0.125, 1)
      if (service === 'opening') stage.shot(t, cues.shared.bump, 0.265, 1.27, side)
      if (service === 'closing') {
        stage.shot(t, bank.seal, 0.353, 1, side)
        stage.shot(t + 0.085, cues.start.clunk, 0.176, 0.87, side)
      }
      if (service === 'rising') stage.shot(t, cues.shared.bump, 0.183, 0.82)
    }
    baker(t, run, cab)
    if (state === 'boarding' || service === 'boarding') {
      for (const r of run.passengers.riders) {
        if (isBaker(r)) continue
        if (r.event !== stop || r.end <= previous || r.end > ticks || ticks - r.end > hz * 0.18) continue
        const rate = 0.84 + ((r.seat * 5 + stop) % 7) * 0.055
        const x = r.door === frontDoor ? 0.51 : 0.14
        const level = (cab ? 0.29 : 0.188) * (r.door === frontDoor ? 1 : 0.72)
        const shoe = steps[(r.seat * 7 + stop + r.rank * 3) % 4] ?? bank.step
        const at = t + ((r.rank * 11 + r.seat) % 7) * 0.014
        stage.shot(at, shoe, level, rate, x)
        if (r.rank % 3)
          stage.shot(at + 0.172, r.seat % 2 ? bank.heel : bank.shuffle, level * 0.4, 1.12 * rate, x - 0.15)
      }
    }
    if (stop !== run.stop) stage.shot(t, cues.shared.bell, 0.065, 1.187)
    if (run.refused > previous && ticks - lastRefusal > 0.76 * hz) {
      stage.shot(t, cues.shared.beep, 0.074, 0.61, 0.32)
      lastRefusal = ticks
    }
    if (run.horn > previous) stage.shot(t, bank.hello, 0.205, 0.87, -0.71)
    if (run.reply > previous && ticks - lastReply > 0.46 * hz) {
      stage.shot(t, cues.start.horn, 0.305, 0.745, 0.1)
      lastReply = ticks
    }

    const c = Math.cos(b.h),
      s = Math.sin(b.h)
    const train = expressX(ticks) - run.x,
      span = railZ - run.z
    const gap = Math.hypot(Math.max(0, Math.abs(train) - 54.5), span)
    const sideOfTrain = stage.direction(b.h, train, span, 35)
    express(
      t,
      0.204 * unit(1 - gap / 95) ** 2,
      0.93 - 0.054 * Math.tanh(train / 35),
      0.14,
      0.81 * sideOfTrain,
    )
    for (const car of run.traffic) {
      const dx = car.x - run.x,
        dz = car.z - run.z
      if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue
      stage.pass(
        dx * c + dz * s,
        dx * s - dz * c - (cab ? 8 : 0),
        b.speed + car.speed,
        car.half > 5 ? 0.68 : 1.17,
        b.h,
      )
    }
    const flex = unit((Math.abs(b.yaw - b.rearYaw) - 0.025) * 6.5 + Math.abs(b.rearRollRate) * 4.1)
    bellows(t, flex * (cab ? 0.125 : 0.072), 0.62 + flex * 0.35, 0.115)
    const shake = unit(v / 16) * (0.51 + unit(6.7 * Math.abs(b.rollRate) + 0.33 * Math.abs(b.acceleration)))
    cabin(t, shake * (cab ? 0.12 : 0.038), 0.74 + 0.021 * v, 0.17)
    const scrub = unit(b.scrub + Math.max(0, Math.abs(angle(b.h - b.tail)) - 0.47) * 1.21) * unit(v / 6)
    stage.motion(t, ticks, b.speed, run.collisionTick, run.recoveries, scrub)
    speed = v
    service = state
    previous = ticks
    stop = run.stop
  }
}
