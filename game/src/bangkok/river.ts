import { bridgeEnd, bridgeStart, halfMedian, kerb } from '../simulation/avenue.ts'
import type { Point } from '../world/mesh.ts'
import { Fabric, finish as f, type Streetscape } from './geometry.ts'

const gold = 0xffac37,
  cyan = 0x44e7ff,
  cream = 0xffe6a8,
  ruby = 0xff2472,
  steel = 0x5c6780
const middle = (bridgeStart + bridgeEnd) / 2
const radius = (bridgeEnd - bridgeStart) / 2

function suspension(b: Fabric, z: number, accent: number, forward: number) {
  b.use(f.cement).box(0xb7af9b, 0, 66.1, z, 3.8, 53, 4.1, 0, 0.78)
  b.use(f.tube).box(accent, 0, 67.1, z + 2.13, 0.77, 50.2, 0.106)
  b.use(f.metal).box(steel, 0, 92.88, z, 4.5, 1.26, 4.73)
  b.use(f.tube).pole(gold, [0, 93.5, z], [0, 97, z], 1.86, 0.94, 12)
  b.use(f.lamp).pole(cream, [0, 97, z], [0, 101, z], 0.966, 0.067, 12)
  for (const side of [-1, 1]) {
    const x = side * 14.15
    const base: Point = [x, 0.05, z],
      tip: Point = [0, 43.72, z]
    b.use(f.cement).pole(0xf6daba, base, tip, 2.1, 1.96, 8)
    b.use(f.tube).pole(accent, [x, 0.4, z + 1.995], [0, 43.72, z + 1.97], 0.205, 0.161, 7)
    b.pole(cream, [x - side * 1.67, 0.4, z], [0, 42, z], 0.103, 0.157, 6)
    b.use(f.metal).box(steel, x, 1.81, z, 3.83, 3.82, 5.19)
    for (const dir of [-1, 1]) {
      const bank = dir === forward
      for (let j = 0; j < 20; j++) {
        const d = dir * (21 + j * (bank ? 5.86 : 3.34))
        const foot: Point = [side * 13.85, 1.24, z + d]
        const anchor: Point = [side * 1.49, 48.2 + 2.12 * j, z + dir * 1.707]
        b.use(f.tube).pole(j % 4 === 0 ? cream : accent, foot, anchor, 0.084, 0.093, 5)
        b.use(f.metal).pole(steel, foot, [side * 13.3, 3.3, z + d * 0.967], 0.232, 0.211)
        b.use(f.lamp).box(accent, side * 13.85, 1.23, z + d, 0.39, 0.33, 0.31)
      }
    }
  }
}

function edge(b: Fabric, side: number) {
  const x = side * 13.43
  b.use(f.cement).box(0x989d9a, x, 0.518, 0, 1.23, 1.01, 2 * radius)
  b.use(f.metal).box(steel, x, 1.39, 0, 0.141, 0.129, 2 * radius)
  b.use(f.tube).box(side > 0 ? cyan : gold, side * 12.784, 0.94, 0, 0.058, 0.081, 2 * radius)
  for (let i = -radius; i < radius; i += 4) {
    b.use(f.metal).box(steel, x, 1.1, i, 0.11, 0.668, 0.136)
    if (i % 20) continue
    b.box(steel, x, 3.71, i, 0.17, 7.36, 0.182)
    b.pole(steel, [x, 6.51, i], [side * 10.79, 7.82, i], 0.085, 0.06)
    b.use(f.lamp).box(cream, side * 10.87, 7.87, i, 0.917, 0.175, 0.369)
    for (let n = 0; n < 3; n++) b.use(f.tube).box(cyan, x, 4.1 + n * 0.35, i, 0.251, 0.105, 0.244)
  }
}

function boats(b: Fabric) {
  for (const sign of [-1, 1])
    for (let n = 0; n < 6; n++) {
      const x = sign * (34 + 21 * (n % 4)),
        z = n * 74 - 181
      const color = n % 2 ? gold : 0x9efdff
      b.use(f.matte).box(0x77533c, x, 0.344, z, 22, 0.804, 5.32, 0, 1.08)
      b.use(f.metal).box(0xffefd0, x, 2.31, z, 17.4, 0.136, 4.32)
      b.use(f.lamp).box(color, x, 1.47, z, 16.9, 0.928, 3.95)
      for (let j = 0; j < 10; j++) b.use(f.metal).box(steel, x - 8 + j * 1.82, 1.43, z, 0.157, 1.76, 4.13)
      b.use(f.tube).box(ruby, x, 2.518, z, 17.56, 0.116, 4.41)
    }
}

function wheel(city: Streetscape) {
  const frame = new Fabric(),
    rim = new Fabric()
  const x = -68,
    y = 48
  for (const side of [-1, 1]) {
    frame.use(f.metal).pole(steel, [x + side * 22, -1, 0], [x, y, 0], 1.16, 0.83, 8)
    frame.use(f.tube).pole(gold, [x + side * 20, 0, 0.89], [x, y, 0.89], 0.21, 0.17, 6)
  }
  city.add('Observation wheel · trestles', frame, 6621, 650)
  function point(i: number, r: number, z = 0): Point {
    const a = (2 * Math.PI * i) / 64
    return [r * Math.cos(a), r * Math.sin(a), z]
  }
  for (let i = 0; i < 64; i++) {
    const color = i % 4 < 2 ? cyan : ruby
    for (const depth of [-1.6, 1.6]) {
      rim.use(f.tube).pole(color, point(i, 42, depth), point(i + 1, 42, depth), 0.318, 0.318, 5)
      rim.pole(cream, point(i, 40, depth), point(i + 1, 40, depth), 0.149, 0.152, 5)
      rim.use(f.metal).pole(steel, point(i, 40, depth), point(i + 1, 42, -depth), 0.126, 0.122, 4)
    }
    rim.use(f.tube).pole(i % 5 ? 0x355d90 : cyan, point(0, 0), point(i, 40), 0.136, 0.067, 4)
    if (!(i % 2)) {
      const p = point(i, 43)
      rim.use(f.metal).orb(steel, p, 1.87, 1.87, 2.51)
      rim.use(f.lamp).orb(0xffca91, [p[0], p[1], 1.19], 1.66, 1.37, 1.49)
    }
  }
  rim.use(f.tube).pole(ruby, [0, 0, -1.7], [0, 0, 1.7], 4, 4, 26)
  rim.use(f.lamp).pole(gold, [0, 0, 1.7], [0, 0, 1.81], 2, 2, 26)
  const hub = city.add('Observation wheel · gondolas', rim, 6621, 650, x)
  hub.setLocalPosition(x, y, -6621)
  return (time: number) => hub.setLocalEulerAngles(0, -29, -time * 2.7)
}

export function river(city: Streetscape) {
  const b = new Fabric()
  suspension(b, 96, gold, 1)
  suspension(b, -96, cyan, -1)
  for (const side of [-1, 1]) {
    edge(b, side)
    b.use(f.cement).box(0x847361, side * (halfMedian - 0.2), 0.331, -30, 0.396, 0.681, 538)
    b.use(f.tube).box(
      side < 0 ? 0xffba39 : 0xff3272,
      side * (halfMedian + 0.01),
      0.537,
      -30,
      0.041,
      0.087,
      538,
    )
  }
  b.use(f.metal).box(0x29354a, 0, 0.735, -30, 0.13, 0.142, 538)
  for (let z = radius; z >= -298; z -= 3.9) {
    b.box(steel, 0, 0.422, z, 0.138, 0.84, 0.114)
    b.use(f.train).box(gold, 0, 0.859, z, 0.213, 0.222, 0.236)
    b.use(f.metal)
  }
  b.use(f.cement).box(steel, 0, 0.192, -30, 2 * halfMedian, 0.384, 538)
  for (const s of [-1, 1]) b.use(f.metal).box(steel, s * (kerb + 1.1), 0.124, -30, 2.24, 0.249, 538)
  boats(b)
  city.add('Chao Phraya · illuminated stays', b, middle, 827)
  return wheel(city)
}
