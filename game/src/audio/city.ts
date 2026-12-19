import { expressX, railX, railZ } from '../city/timetable.ts'
import { angle, boardingEdge } from '../simulation/articulation.ts'
import { automaticGear, type BusView, revs } from '../simulation/bus.ts'
import { throttle } from '../simulation/commands.ts'
import { hz } from '../simulation/harvest.ts'
import { doorZ, frontDoor, rearDoor } from '../simulation/passengers.ts'
import { elevation } from '../simulation/streets.ts'
import { transmission, unit } from './drive.ts'
import type { streetSound } from './streets.ts'
import { traffic } from './traffic.ts'
import { cues, type Stage } from './voices.ts'

export function service(stage: Stage, street: ReturnType<typeof streetSound>) {
  const bank = cues.city
  const idle = stage.engine(cues.start.city)
  const drive = stage.engine(bank.drive)
  const high = stage.engine(bank.open)
  const diesel = stage.engine(bank.diesel)
  const charge = stage.engine(bank.charge, -0.15)
  const gearbox = stage.engine(bank.gearbox, 0.19)
  const squeal = stage.local(bank.squeal, -0.15)
  const springs = stage.local(bank.piston, 0.35)
  const trafficMix = traffic(stage, street.obstruction)
  const train = stage.spot(stage.street)
  const express = train.loop(bank.express)
  const breeze = stage.nearby(bank.wind)
  const ownHorn = stage.spot()
  const greeting = stage.spot()
  function queue(door: number) {
    const crowd = stage.spot(stage.street)
    const voices = crowd.loop(bank.voices, door === frontDoor ? 0 : 0.47)
    return (t: number, run: BusView) => {
      const kerb = run.target.kerb
      const station = doorZ(door) - 0.47
      const x = kerb.x + 0.97 * Math.cos(kerb.h) + station * Math.sin(kerb.h)
      const z = kerb.z + 0.97 * Math.sin(kerb.h) - station * Math.cos(kerb.h)
      const y = elevation(x, z) + 1.64
      const level = unit(1 - stage.ear.distance(x, y, z) / 26)
      const pitch = level ? crowd.locate(t, x, y, z, street.obstruction(x, y, z)) : 1
      voices(t, 0.124 * level ** 1.5, (0.975 + 0.023 * run.stop) * pitch, 0.131)
    }
  }
  const frontQueue = queue(frontDoor),
    rearQueue = queue(rearDoor)
  const front = stage.front,
    rear = stage.rear
  if (!front || !rear) throw new Error('Missing door sound sources')
  const nearDoor = front.loop(bank.piston),
    farDoor = rear.loop(bank.piston, 0.37)
  const bellows = stage.local(cues.shared.spring, -0.21, stage.action)
  const cabin = stage.local(bank.interior, 0.15, stage.action)
  const steps = [bank.step, bank.sole, bank.heel, bank.shuffle] as const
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
    if (stage.priming) {
      previous = ticks
      speed = v
      service = run.service
      stop = run.stop
    }
    const ear = stage.ear
    const c = Math.cos(b.h),
      s = Math.sin(b.h)
    const ground = elevation(run.x, run.z)
    const y = ground + 0.34 - 0.16 * run.kneel
    const sill = boardingEdge(run.kneel)
    front.locate(t, run.x + c * sill + s * doorZ(frontDoor), y, run.z + s * sill - c * doorZ(frontDoor))
    const rearCos = Math.cos(b.tail),
      rearSin = Math.sin(b.tail)
    rear.locate(
      t,
      run.x + rearCos * sill + rearSin * doorZ(rearDoor),
      y,
      run.z + rearSin * sill - rearCos * doorZ(rearDoor),
    )
    ownHorn.locate(t, run.x + s * 10.4, ground + 0.9, run.z - c * 10.4)
    stage.room.city(t, street, cab)
    breeze(
      t,
      street.bridge * (0.054 + 0.112 * unit(v / 14)) * (cab ? 0.43 : 1),
      0.83 + 0.31 * unit(v / 16),
      0.28,
      ear.right.z * 0.36,
    )
    frontQueue(t, run)
    rearQueue(t, run)
    const power = b.throttle ? Math.abs(throttle(input)) : 0
    const governor = b.speed >= 15.5 ? 0.42 + 0.58 * unit((16 - b.speed) * 2) : 1
    const motor = engine(ticks, revs(run), power * governor, automaticGear(run), false, stage.priming)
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
    const pressureAtDoor = open || close ? 0.141 : 0
    nearDoor(t, run.doors & frontDoor ? pressureAtDoor : 0, 0.91 + 0.22 * run.door, 0.046)
    farDoor(t, run.doors & rearDoor ? pressureAtDoor * 0.71 : 0, 0.94 + 0.23 * run.door, 0.046)
    const leading = run.doors & frontDoor ? front : rear
    if (service !== state) {
      if (lowering) stage.shot(t, cues.start.dump, 0.19, 0.68, 0.45)
      if (open) leading.shot(t, bank.hinge, 0.29, 1.42)
      if (close) stage.shot(t, cues.shared.bell, 0.125, 1)
      if (service === 'opening') stage.shot(t, cues.shared.bump, 0.265, 1.27, side)
      if (service === 'closing') {
        leading.shot(t, bank.seal, 0.353)
        stage.shot(t + 0.085, cues.start.clunk, 0.176, 0.87, side)
      }
      if (service === 'rising') stage.shot(t, cues.shared.bump, 0.183, 0.82)
    }
    if (state === 'boarding' || service === 'boarding') {
      for (const r of run.passengers.riders) {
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
    if (run.reply > previous && ticks - lastReply > 0.46 * hz) {
      ownHorn.shot(t, cues.start.horn, 0.305, 0.745)
      lastReply = ticks
    }

    const tx = expressX(ticks)
    const dx = tx - ear.x
    const gap = Math.hypot(Math.max(0, Math.abs(dx) - 54.5), railZ - ear.z)
    const strength = unit(1 - gap / 95) ** 2
    let shift = 1
    if (strength) {
      const px = tx - Math.max(-46, Math.min(46, dx))
      const py = elevation(railX, railZ) + 10.83
      shift = train.locate(t, px, py, railZ, street.obstruction(px, py, railZ))
    }
    express(t, 0.235 * strength, 0.93 * shift, 0.091)
    let nearest: BusView['traffic'][number] | undefined
    let separation = 65 ** 2
    for (const car of run.traffic) {
      const coach = car.half > 5
      // The horn fires 27 m from the hinge. A wide chase shot can be another 30 m behind.
      if (coach) {
        const distance = (car.x - run.x) ** 2 + (car.z - run.z) ** 2
        if (distance < separation) {
          separation = distance
          nearest = car
        }
      }
      if (Math.abs(car.x - ear.x) > 34 || Math.abs(car.z - ear.z) > 34) continue
      const height = elevation(car.x, car.z) + 0.87
      trafficMix.consider(
        car.origin,
        coach ? 'coach' : 'car',
        car.x,
        height,
        car.z,
        car.speed,
        Math.abs(b.speed + car.speed),
      )
    }
    if (nearest) {
      const x = nearest.x - nearest.half * Math.sin(nearest.h),
        z = nearest.z + nearest.half * Math.cos(nearest.h),
        y = elevation(x, z) + 0.87
      const pitch = greeting.locate(t, x, y, z, street.obstruction(x, y, z))
      if (run.horn > previous) greeting.shot(t, bank.hello, 0.241, 0.87 * pitch)
    }
    trafficMix.update(t)
    const flex = unit((Math.abs(b.yaw - b.rearYaw) - 0.025) * 6.5 + Math.abs(b.rearRollRate) * 4.1)
    bellows(t, flex * (cab ? 0.125 : 0.072), 0.62 + flex * 0.35, 0.115)
    const shake = unit(v / 16) * (0.51 + unit(6.7 * Math.abs(b.rollRate) + 0.33 * Math.abs(b.acceleration)))
    cabin(t, shake * (cab ? 0.12 : 0.038), 0.74 + 0.021 * v, 0.17)
    const scrub = unit(b.scrub + Math.max(0, Math.abs(angle(b.h - b.tail)) - 0.47) * 1.21) * unit(v / 6)
    const loading = unit(
      0.47 * Math.abs(b.sideG) + 0.12 * Math.abs(b.acceleration) + run.passengers.aboard / 60,
    )
    stage.motion(t, ticks, b.speed, run.collisionTick, run.recoveries, scrub, 0, loading)
    speed = v
    service = state
    previous = ticks
    stop = run.stop
  }
}
