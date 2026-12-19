import { alignment, approach, elevated, metroOffset, transverse } from '../bangkok/guideway.ts'
import { bridgeEnd, bridgeStart, kerb, trainLength } from '../simulation/avenue.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { throttle } from '../simulation/commands.ts'
import { hz } from '../simulation/harvest.ts'
import { filmDepth } from '../simulation/water.ts'
import { transmission, unit } from './drive.ts'
import { traffic } from './traffic.ts'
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
  const road = traffic(stage)
  const hornSource = stage.spot()
  const freight = stage.spot()
  const rush = freight.loop(bank.rush)
  const rail = freight.loop(bank.track)
  const overpass = stage.spot(stage.street)
  const crossTown = overpass.loop(bank.track)
  function metro(dir: number) {
    const train = stage.spot(stage.street)
    const rumble = train.loop(bank.metro, dir > 0 ? 0.41 : 0)
    return (t: number, time: number, roof: number) => {
      const ear = stage.ear
      for (let i = 0; i < elevated.length; i++) {
        const line = elevated[i]
        if (!line || -ear.z < line.start - 67 || -ear.z > line.end + 67) continue
        const centre = approach(line, i, dir, time) - 30.25 * dir
        const along = centre + ear.z
        const s = centre - Math.max(-30, Math.min(30, along)) * 0.82
        const x = alignment(line, s) - dir * 2.08
        const level = unit(1 - Math.hypot(x - ear.x, Math.max(0, Math.abs(along) - 39)) / 66)
        if (!level) continue
        const pitch = train.locate(t, x, 13.07, -s, 0.25 + 0.46 * roof)
        rumble(t, 0.153 * level * level, 0.96 * pitch, 0.082)
        return
      }
      rumble(t, 0)
    }
  }
  const inbound = metro(-1),
    outbound = metro(1)
  const storm = stage.nearby(bank.thunder, -0.41)
  const wind = stage.local(bank.wind)
  const drops = stage.nearby(bank.shield)
  const engine = transmission(true)
  let horn = -hz
  let previous = 0,
    bell = 0,
    lifted = false,
    lastRail = 0

  return (t: number, run: RideView, input: number, helmet: boolean, roof: number) => {
    const b = run.bike,
      ticks = run.ticks
    const speed = unit(Math.abs(b.speed) / 47)
    const power = b.braking ? 0 : Math.max(0, throttle(input))
    const motor = engine(ticks, b.rpm, power, b.gear, !!b.shift, stage.priming)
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
    const c = Math.cos(b.heading),
      s = Math.sin(b.heading)
    hornSource.locate(t, run.x + s * 1.17, 0.86, -run.s - c * 1.17)
    if (run.horn > previous && ticks - horn > 0.27 * hz) {
      hornSource.shot(t, cues.start.horn, 0.28, 1.29)
      horn = ticks
    }

    const front = filmDepth(run.x + 1.45 * s, run.s + 1.45 * c)
    const rear = filmDepth(run.x, run.s)
    const contact = b.pitch > 0 ? 0 : unit(b.frontLoad / 2668)
    const backSpeed = 'rearSpeed' in b ? b.rearSpeed : b.speed
    const frontSpeed = 'frontSpeed' in b ? b.frontSpeed : b.speed
    const rearHiss = Math.sqrt(rear * 930) * unit(Math.abs(backSpeed) / 43)
    const frontHiss = Math.sqrt(front * 930) * unit(Math.abs(frontSpeed) / 43)
    const water = (1 - 0.67 * contact) * rearHiss + 0.85 * contact * frontHiss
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
    const wet = unit(water + speed * (0.18 + 0.24 * banked + 0.18 * slip))
    rubber(t, wet * (helmet ? 0.096 : 0.122), 0.68 + 0.39 * speed + 0.09 * slip, 0.044, 0.18 + 0.62 * b.lean)
    spray(t, 0.105 * water * (1 - roof * 0.31), 0.78 + speed * 0.29, 0.038, -0.22 + 0.35 * b.lean)
    const ear = stage.ear
    const forward = 'forward' in b ? b.forward : b.speed * c
    for (const car of run.traffic) {
      if (Math.abs(car.s + ear.z) > 40) continue
      const kind = car.shape === 'scooter' || car.shape === 'van' ? car.shape : 'car'
      road.consider(
        car.id,
        kind,
        car.x,
        kind === 'scooter' ? 0.52 : 0.79,
        -car.s,
        car.speed,
        Math.abs(forward - car.speed * car.direction),
      )
    }
    road.update(t)
    const barrier = run.cause === 'kerb' ? Math.sign(run.x) : run.cause === 'median' ? -Math.sign(run.x) : 0
    const time = ticks / hz
    inbound(t, time, roof)
    outbound(t, time, roof)
    let crossing = 0,
      crossPitch = 1
    for (const line of transverse) {
      if (Math.abs(line.s + ear.z) > 90) continue
      const offset = metroOffset(time, line.pass)
      if (Math.abs(offset) >= 7) continue
      const x = line.dir * (10 + 19 * offset)
      const dx = x - ear.x
      const z = -line.s + line.dir * 2.08
      crossing = unit(1 - Math.hypot(z - ear.z, Math.max(0, Math.abs(dx) - 40)) / 90)
      if (crossing) crossPitch = overpass.locate(t, x - Math.max(-32, Math.min(32, dx)), 12.087, z, 0.22)
    }
    crossTown(t, 0.156 * crossing * crossing, 1.03 * crossPitch, 0.067)
    const gate = run.nextCrossing
    const distance = gate ? Math.max(0, gate.s - run.s) : Infinity
    const warning = gate?.lights ? unit(1 - distance / 320) : 0
    stage.warning(t, warning)
    if (gate && warning > 0 && ticks >= bell) {
      bell = (Math.floor(ticks / 66) + 1) * 66
      const pan = stage.direction(b.heading, -kerb - ear.x, -gate.s - ear.z, 7)
      stage.alert(t, bank.crossing, 0.232 * warning, 1.03, 0.48 * pan)
    }
    let train: RideView['crossings'][number] | undefined
    for (const line of run.crossings) if (Math.abs(line.s + ear.z) < 137) train = line
    stage.room.avenue(t, -ear.z, roof, train ? unit(1 - Math.abs(ear.z + train.s) / 33) : 0, helmet)
    const progress = train ? train.nose * train.direction + kerb : 0
    let nearby = 0,
      pitch = 1
    if (train) {
      const centre = train.nose - (train.direction * trainLength) / 2
      const dx = centre - ear.x
      const gap = Math.max(0, Math.abs(dx) - trainLength / 2)
      nearby = unit(1 - Math.hypot(train.s + ear.z, 1.65 * gap) / 137)
      if (nearby) pitch = freight.locate(t, centre - Math.max(-34, Math.min(34, dx)), 1.53, -train.s)
    }
    const axle = Math.sin(progress * 0.76) ** 8
    rail(t, nearby * (0.27 + 0.163 * axle), 0.81 * pitch, 0.027)
    rush(t, nearby * 0.338, 0.87 * pitch, 0.126)
    if (gate && distance < 1.82 && lastRail !== gate.s) {
      lastRail = gate.s
      stage.shot(t, cues.shared.bump, 0.209, 1.44)
      stage.shot(t + 1.45 / Math.max(5, b.speed), cues.shared.bump, 0.19, 1.21)
    }
    const thunderAge = (ticks + 40 * hz) % (46 * hz)
    storm(
      t,
      0.112 * unit(1 - thunderAge / (5.4 * hz)) * (1 - 0.83 * roof) * (1 - warning),
      0.96,
      0.29,
      0.58 * Math.sin(run.sector + 2),
      (0.96 * thunderAge) / (hz * bank.thunder.length),
    )
    stage.motion(
      t,
      ticks,
      b.speed,
      run.impact,
      run.recoveries,
      unit((b.grip - 0.81) * 4) * speed * (0.2 + banked),
      barrier,
      unit(banked + slip + Math.abs(b.acceleration) / 13),
    )
    previous = ticks
    return warning
  }
}
