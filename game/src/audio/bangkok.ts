import { alignment, approach, elevated, metroOffset, transverse } from '../bangkok/guideway.ts'
import { bridgeEnd, bridgeStart, kerb, trainLength } from '../simulation/avenue.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { throttle } from '../simulation/commands.ts'
import { hz } from '../simulation/harvest.ts'
import { filmDepth } from '../simulation/water.ts'
import { transmission, unit } from './drive.ts'
import { cues, type Stage } from './voices.ts'

export function ride(stage: Stage) {
  const bank = cues.bangkok
  const idle = stage.engine(cues.start.bangkok)
  const low = stage.engine(bank.low)
  const cruise = stage.engine(bank.cruise, -0.07)
  const pipe = stage.engine(bank.pipe)
  const intake = stage.engine(cues.start.intake, 0.11)
  const roar = stage.engine(bank.roar)
  const pulse = stage.engine(bank.pulse)
  const chain = stage.engine(bank.chain, -0.27)
  const rubber = stage.local(bank.rubber, 0.24)
  const spray = stage.local(bank.spray, -0.19)
  const rush = stage.local(bank.rush)
  const rail = stage.local(bank.track)
  const skytrain = stage.nearby(bank.metro)
  const crossTown = stage.nearby(bank.track)
  const storm = stage.nearby(bank.thunder, -0.41)
  const wind = stage.local(bank.wind)
  const drops = stage.nearby(bank.shield)
  const engine = transmission(true)
  let horn = -hz
  let previous = 0,
    bell = 0,
    lifted = false,
    lastRail = 0,
    lastThunder = -hz * 40

  return (t: number, run: RideView, input: number, helmet: boolean, roof: number) => {
    const b = run.bike,
      ticks = run.ticks
    const speed = unit(Math.abs(b.speed) / 47)
    const power = b.braking ? 0 : Math.max(0, throttle(input))
    const motor = engine(ticks, b.rpm, power, b.gear, !!b.shift)
    const { pressure, overrun, change } = motor
    const rpm = motor.rpm * (1 + 0.0016 * Math.sin(t * 11.6) + 0.0012 * Math.sin(t * 24.7))
    const mid = unit((rpm - 1740) / 2320)
    const high = unit((rpm - 4530) / 2930)
    const torque = 0.22 + pressure * 0.78
    idle(t, 0.31 * (1 - mid), rpm / 1430, 0.022)
    low(t, 0.24 * (1 - mid), rpm / 1450, 0.022)
    cruise(t, mid * (0.092 + overrun * 0.204), rpm / 4960, 0.024)
    intake(t, mid * torque * (helmet ? 0.25 : 0.18), rpm / 5280, 0.018)
    pipe(t, high * (helmet ? 0.334 : 0.458) * torque, rpm / 7680, 0.011)
    roar(t, mid * (0.382 - 0.171 * high) * torque, rpm / 5280, 0.015)
    pulse(t, mid * (0.124 + pressure * 0.073), rpm / 7200, 0.015)
    chain(t, speed * (0.034 + 0.027 * overrun), 0.53 + 0.62 * speed, 0.04)
    if (change && b.speed > 2.5) {
      stage.shot(
        t,
        change > 0 ? cues.start.gear : cues.start.clunk,
        0.088,
        change > 0 ? 1.39 + 0.036 * b.gear : 1.21 + 0.025 * b.gear,
        -0.21,
      )
      if (change > 0) stage.shot(t + 0.014, bank.coast, 0.163, 1.16 + 0.048 * b.gear, -0.07)
    }
    if (motor.lift) stage.shot(t + 0.022, bank.coast, 0.235, rpm / 9830, -0.19)
    if (b.pitch > 0.044) lifted = true
    if (lifted && b.pitch === 0) {
      lifted = false
      stage.shot(t, cues.shared.bump, 0.256, 1.08)
      stage.shot(t + 0.04, cues.shared.skid, 0.081, 2.1, 0.18)
    }
    if (run.horn > previous && ticks - horn > 0.27 * hz) {
      stage.shot(t, cues.start.horn, 0.28, 1.29)
      horn = ticks
    }

    const front = filmDepth(run.x + 1.45 * Math.sin(b.heading), run.s + 1.45 * Math.cos(b.heading))
    const contact = 1 - unit(b.pitch * 37)
    const water = unit(Math.sqrt((filmDepth(run.x, run.s) + contact * front) * 524))
    const banked = Math.abs(b.lean)
    const river = unit((run.s - bridgeStart) / 76) * unit((bridgeEnd - run.s) / 76)
    const headwind = speed * speed * (1 - 0.21 * b.tuck + 0.29 * banked + 0.41 * river)
    wind(t, headwind * (helmet ? 0.222 : 0.108) * (1 - 0.27 * roof), 0.67 + 0.63 * speed, 0.098, b.lean * 0.5)
    drops(
      t,
      helmet ? (0.064 + speed * 0.041) * (1 - 0.91 * roof) : 0,
      1.15 + 0.38 * speed,
      0.094,
      b.lean * 0.41,
    )
    const slip = 'rearSpeed' in b ? unit(Math.abs(b.rearSpeed - b.speed) / 2.6) : b.grip
    const wet = speed * (0.21 + water + 0.24 * banked + 0.13 * slip)
    rubber(t, wet * (helmet ? 0.096 : 0.122), 0.73 + 0.33 * speed, 0.076, 0.18 + 0.62 * b.lean)
    spray(t, 0.079 * wet * (1 - roof * 0.68), 0.81 + speed * 0.23, 0.056, -0.22 + 0.35 * b.lean)
    for (const car of run.traffic) {
      const along = car.s - run.s
      if (Math.abs(along) > 27) continue
      const pitch = car.shape === 'scooter' ? 1.82 : car.shape === 'van' ? 0.86 : 1.12
      stage.pass(car.x - run.x, along, b.speed - car.speed * car.direction, pitch)
    }
    const barrier = run.cause === 'kerb' ? Math.sign(run.x) : run.cause === 'median' ? -Math.sign(run.x) : 0
    const time = ticks / hz
    let overhead = 0,
      pan = 0,
      doppler = 1
    for (let i = 0; i < elevated.length; i++) {
      const line = elevated[i]
      if (!line || run.s < line.start - 67 || run.s > line.end + 67) continue
      for (let dir = -1; dir <= 1; dir += 2) {
        const centre = approach(line, i, dir, time) - 30.25 * dir
        const x = alignment(line, centre) - dir * 2.08 - run.x
        const along = centre - run.s
        const level = unit(1 - Math.hypot(x, Math.max(0, Math.abs(along) - 30)) / 66)
        if (level <= overhead) continue
        overhead = level
        pan = stage.direction(0, x, -along, 13)
        doppler = 343 / (343 - (b.speed - dir * 21.6) * Math.tanh(along / 30))
      }
    }
    skytrain(t, 0.132 * overhead * overhead, 0.96 * doppler, 0.096, pan)
    let crossing = 0,
      side = 0
    for (const line of transverse) {
      if (Math.abs(line.s - run.s) > 90) continue
      const x = line.dir * (10 + 19 * metroOffset(time, line.pass)) - run.x
      crossing = unit(1 - Math.hypot(line.s - run.s, Math.max(0, Math.abs(x) - 40)) / 90)
      side = 0.81 * stage.direction(0, x, run.s - line.s, 27)
    }
    crossTown(t, 0.156 * crossing * crossing, 1.03, 0.067, side)
    const train = run.nextCrossing
    const distance = train ? Math.max(0, train.s - run.s) : Infinity
    const warning = train?.lights ? unit(1 - distance / 320) : 0
    if (warning > 0 && ticks >= bell) {
      bell = (Math.floor(ticks / 66) + 1) * 66
      stage.shot(t, bank.crossing, 0.175 * warning, 1.03, -0.29)
    }
    const progress = train ? train.nose * train.direction + kerb : 0
    const lateralGap = train
      ? Math.max(0, Math.abs(train.nose - (train.direction * trainLength) / 2 - run.x) - trainLength / 2)
      : Infinity
    const nearby = train?.lights ? unit(1 - Math.hypot(distance, 1.65 * lateralGap) / 137) : 0
    const trainPan = train
      ? 0.8 * stage.direction(0, train.nose - train.direction * trainLength * 0.5 - run.x, -distance, 33)
      : 0
    const axle = Math.sin(progress * 0.76) ** 8
    rail(t, nearby * (0.27 + 0.163 * axle), 0.81, 0.027, trainPan)
    rush(t, nearby * 0.338, 0.87, 0.145, trainPan)
    if (train && distance < 1.82 && lastRail !== train.s) {
      lastRail = train.s
      stage.shot(t, cues.shared.bump, 0.209, 1.44)
      stage.shot(t + 1.45 / Math.max(5, b.speed), cues.shared.bump, 0.19, 1.21)
    }
    if (ticks - lastThunder > 46 * hz && roof === 0 && !warning) lastThunder = ticks
    storm(
      t,
      0.112 * unit(1 - (ticks - lastThunder) / (5.4 * hz)),
      0.96,
      0.29,
      0.58 * Math.sin(run.sector + 2),
    )
    stage.motion(
      t,
      ticks,
      b.speed,
      run.impact,
      run.recoveries,
      unit((b.grip - 0.81) * 4) * speed * (0.2 + banked),
      barrier,
    )
    previous = ticks
    return warning
  }
}
