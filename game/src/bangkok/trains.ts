import { Entity } from 'playcanvas'
import { crossingSetback, kerb, railways, trainLength } from '../simulation/avenue.ts'
import type { RideView } from '../simulation/bangkok.ts'
import type { readHead } from '../world/faces.ts'
import { commuters } from './commuter.ts'
import { coachLength } from './emitters.ts'
import { Fabric, finish as f, instance, type Streetscape } from './geometry.ts'
import { alignment, approach, elevated, metroOffset, transverse } from './guideway.ts'
import type { Lights } from './light.ts'
import { panel } from './signs.ts'

const body = 0xafb3b5,
  red = 0xe22325,
  steel = 0x545365,
  rubber = 0x161624
function carriage() {
  const b = new Fabric()
  const color = 0xf9f1e6
  b.use(f.metal)
  b.box(rubber, -10, 0.69, 0, 19.7, 0.73, 2.52)
  b.box(color, -10, 2.263, 0, 19.82, 2.842, 2.885)
  b.box(steel, -10, 3.682, 0, 19.55, 0.262, 2.674)
  b.box(body, -10, 3.86, 0, 18.22, 0.177, 2.224)
  for (const s of [-1, 1]) {
    const z = 1.462 * s
    b.use(f.matte)
    b.box(0x2644b2, -10, 1.58, z, 19.81, 0.33, 0.06)
    b.box(0xea3341, -10, 3.44, z, 19.81, 0.133, 0.067)
    for (let i = 0; i < 5; i++) b.box(steel, -10, 0.985 + i * 0.086, z, 19.81, 0.026, 0.067)
    for (let i = 0; i < 13; i++) {
      const x = -1.24 - i * 1.445
      const door = i === 1 || i === 6 || i === 11
      b.use(f.matte)
      if (door) {
        b.box(0x697588, x, 2.084, z, 1.341, 2.53, 0.145)
        b.box(rubber, x, 2.061, z + s * 0.082, 0.026, 2.505, 0.045)
      }
      b.box(rubber, x, 2.58, z + s * 0.102, 1.29, 1.085, 0.076)
      b.use(f.train).box(i % 3 === 0 ? 0xffdda3 : 0x9fe5fa, x, 2.58, z + s * 0.15, 1.12, 0.899, 0.027)
      if (i % 3 !== 1) {
        const shift = i % 2 ? 0.164 : -0.296
        const pz = z + s * 0.175
        b.use(f.matte).face(
          0x313247,
          [x + shift - 0.24, 2.1, pz],
          [x + shift + 0.24, 2.1, pz],
          [x + shift + 0.2, 2.46, pz],
          [x + shift - 0.2, 2.46, pz],
        )
        const hy = 2.595 + (i % 3) * 0.06
        b.face(
          0x232737,
          [x + shift - 0.09, hy - 0.14, pz],
          [x + shift + 0.15, hy - 0.14, pz],
          [x + shift + 0.17, hy + 0.12, pz],
          [x + shift - 0.07, hy + 0.12, pz],
        )
      }
      b.use(f.metal).bar(steel, x, 2.946, z + s * 0.174, 1.164, 0.036, 0.035)
      if (door) b.use(f.matte).bar(rubber, x, 2.58, z + s * 0.19, 0.07, 1.01, 0.028)
    }
    for (const x of [-17.2, -2.8]) {
      b.box(rubber, x, 0.517, s * 1.1, 2.72, 0.617, 0.232)
      for (const d of [-0.84, 0.84])
        b.pole(steel, [x + d, 0.45, s * 0.71], [x + d, 0.45, s * 1.28], 0.419, 0.416, 6)
    }
  }
  for (const end of [-0.086, -19.914]) {
    const sign = end > -1 ? 1 : -1
    b.use(f.train).box(0x255ac7, end, 2.06, 0, 0.135, 2.67, 2.91)
    b.use(f.glass).box(0x161e38, end + sign * 0.082, 2.71, 0, 0.084, 1.22, 2.594)
    b.use(f.matte).box(rubber, end + sign * 0.12, 2.71, 0, 0.078, 1.38, 0.118)
    for (const dz of [-1, 1])
      b.use(f.lamp).box(sign > 0 ? 0xd4faff : red, end + sign * 0.11, 1.626, dz, 0.161, 0.192, 0.367)
  }
  return b
}

export function railCrossings(city: Streetscape, light: Lights, head: ReturnType<typeof readHead>) {
  const passengerTrain = commuters(city, light, head)
  const signs = new Fabric()
  signs.use(f.lamp)
  for (const k of [-1, 1]) signs.pole(red, [0.254 * k, 0, 0], [0.254 * k, 0, 0.12], 0.154, 0.154, 12)
  const redLight = signs.bake(city.app)
  const shadowHull = new Fabric()
  shadowHull.use(f.rail).box(steel, -trainLength * 0.5, 2.15, 0, trainLength, 3.6, 2.9)
  const trainShadow = shadowHull.bake(city.app)
  const gates = railways().map((t) => {
    const train = passengerTrain()
    const station = new Entity(`Level crossing ${t.s}`)
    city.root.addChild(station)
    station.setLocalPosition(0, 0, -t.s)
    const b = new Fabric(),
      arm = new Fabric()
    for (let i = 0; i < 24; i++)
      arm
        .use(i % 2 ? f.matte : f.train)
        .box(i % 2 ? red : 0xfff5e4, (i + 0.5) * 0.51, 0, 0, 0.51, 0.156, 0.121)
    for (const x of [3.1, 7.15, 11.86]) arm.use(f.tube).box(red, x, 0.129, 0, 0.136, 0.146, 0.11)
    const boom = arm.bake(city.app)
    const parts = []
    b.use(f.matte).box(0x373243, 0, 0.005, 0, 173, 0.011, 4.47)
    for (let j = -64; j <= 64; j++) {
      if (Math.abs(j) < 13) continue
      b.box(0x76615b, j, 0.017, 0, 0.284, 0.053, 3.26)
    }
    for (const side of [-1, 1]) {
      const x = side * (kerb + 0.36),
        z = crossingSetback
      b.use(f.metal).box(0xafa79f, 0, 0.033, 0.69 * side, 177, 0.049, 0.093)
      b.box(0x12141d, 0, 0.019, 0.576 * side, 177, 0.041, 0.09)
      b.box(steel, x, 2.46, z, 0.161, 4.93, 0.164)
      b.box(0x707578, x, 0.692, z, 0.66, 1.39, 0.695)
      for (const j of [-1, 1]) {
        b.pole(0xf8ebd3, [x - 0.75, 3.82 + j * 0.439, z], [x + 0.75, 3.82 - j * 0.439, z], 0.126, 0.126, 4)
        b.pole(rubber, [x + 0.254 * j, 2.79, z], [x + 0.254 * j, 2.79, z + 0.33], 0.211, 0.211, 12)
      }
      b.use(f.roadSign).panel(panel(22), x, 4.958, z + 0.094, 3.15, 0.84)
      for (let j = 0; j < 10; j++) {
        const sx = side * (14.3 + j * 3.47)
        for (const dir of [-1, 1]) {
          b.use(f.metal).box(steel, sx, 0.616, dir * 3.55, 0.093, 1.308, 0.094)
          b.box(steel, sx, 1.206, dir * 3.55, 3.61, 0.09, 0.082)
        }
      }
      const gate = instance(station, 'Folding barrier', boom, city.surface)
      gate.setLocalPosition(x, 1.251, z)
      if (side > 0) gate.setLocalScale(-1, 1, 1)
      const light = instance(station, 'Rail warning', redLight, city.surface)
      light.setLocalPosition(x, 2.79, z + 0.351)
      parts.push({ gate, light, side })
    }
    instance(station, 'Crossbucks and tracks', b.bake(city.app), city.surface)
    const cars = new Entity('Commuter train')
    station.addChild(cars)
    const coaches: { near: Entity; far: Entity }[] = []
    for (let j = 0; j < trainLength / coachLength; j++) {
      const car = new Entity('Stainless coach')
      cars.addChild(car)
      const near = instance(car, 'Stainless coach', train.body.near, city.surface, city.detail)
      const far = instance(car, 'Stainless coach · distant', train.body.far, city.surface, city.detail)
      instance(car, 'Stainless coach · reflection', train.body.far, city.surface, city.reflected)
      instance(car, 'Carriage glass', train.panes, train.windows)
      car.setLocalPosition(-j * coachLength, 0, 0)
      coaches.push({ near, far })
    }
    instance(cars, 'Commuter train · shadow', trainShadow, city.surface, light.beam.layer)
    cars.setLocalEulerAngles(0, t.direction < 0 ? 180 : 0, 0)
    return { station, parts, cars, coaches, reach: train.body.reach }
  })
  return (run: RideView) => {
    for (let i = 0; i < gates.length; i++) {
      const span = gates[i],
        t = run.crossings[i]
      if (!t || !span) continue
      const gap = Math.abs(t.s - run.s)
      span.station.enabled = gap < 396
      if (!span.station.enabled) continue
      const close = gap < span.reach
      for (const coach of span.coaches) {
        coach.near.enabled = close
        coach.far.enabled = !close
      }
      span.cars.setLocalPosition(t.nose, 0, 0)
      for (const part of span.parts) {
        part.gate.setLocalEulerAngles(0, 0, -part.side * 82 * (1 - t.boom))
        part.light.enabled = t.lights && run.ticks % 66 < 43
      }
    }
  }
}

export function skytrains(city: Streetscape) {
  const mesh = carriage().bake(city.app)
  const crossTown = transverse.map((route) => {
    const train = new Entity('Crosstown express')
    city.root.addChild(train)
    train.setLocalEulerAngles(0, route.dir === 1 ? 0 : 180, 0)
    for (let i = 0; i < 4; i++) {
      const cab = instance(train, 'Rapid transit', mesh, city.surface)
      cab.setLocalPosition(-20.1 * i, 0, 0)
    }
    return { train, route }
  })
  const fleet = elevated.flatMap((line, index) =>
    [-1, 1].map((dir) => {
      const root = new Entity('Skytrain')
      city.root.addChild(root)
      const cars = Array.from({ length: 4 }, () => instance(root, 'Metro coach', mesh, city.surface))
      return { line, dir, cars, root, index }
    }),
  )
  return (s: number, time: number) => {
    for (const { train, route } of crossTown) {
      const offset = metroOffset(time, route.pass)
      train.enabled = Math.abs(s - route.s) < 410 && Math.abs(offset) < 7
      if (train.enabled)
        train.setLocalPosition(route.dir * (40 + offset * 19), 12.087, -route.s + route.dir * 2.08)
    }
    for (const train of fleet) {
      const { line, dir, root } = train
      const nose = approach(line, train.index, dir, time)
      root.enabled = Math.abs(nose - s) < 457
      if (!root.enabled) continue
      for (let i = 0; i < train.cars.length; i++) {
        const car = train.cars[i]
        if (!car) continue
        const a = nose - dir * i * 20.17
        car.enabled = a > line.start + 12 && a < line.end - 12
        if (!car.enabled) continue
        const x = alignment(line, a)
        const slope = (x - alignment(line, a - dir * 20)) / 20
        car.setLocalPosition(x - dir * 2.08, 13.07, -a)
        car.setLocalEulerAngles(0, (Math.atan2(dir, slope) * 180) / Math.PI, 0)
      }
    }
  }
}
