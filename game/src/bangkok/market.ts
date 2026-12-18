import { finishLine } from '../simulation/avenue.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import type { Point } from '../world/mesh.ts'
import { vapour } from '../world/vapour.ts'
import type { ShopLight } from './emitters.ts'
import { Fabric, finish as f, type Streetscape } from './geometry.ts'
import { shopper } from './pavement.ts'
import { panel } from './signs.ts'

const vermilion = 0xbe171d,
  brass = 0xc6802a,
  lacquer = 0x77212c,
  gold = 0xffac2d,
  pearl = 0xffd57f
const jade = 0x12675b,
  steel = 0x344354
function lantern(b: Fabric, x: number, y: number, z: number, r: number) {
  b.use(f.lantern).orb(0xff2914, [x, y, z], r, r * 1.14, r, 8, 5)
  b.use(f.metal).openPole(lacquer, [x, y + r, z], [x, y + r * 1.2, z], r * 0.49, r * 0.48, 5)
  b.openPole(0x6f2825, [x, y - r, z], [x, y - r * 1.27, z], r * 0.39, r * 0.42, 5)
  b.use(f.tube).openPole(gold, [x, y - r * 1.23, z], [x, y - r * 1.89, z], r * 0.056, r * 0.077, 4)
}

function eaves(b: Fabric, x: number, y: number, z: number, w: number, h: number) {
  const half = w * 0.5,
    depth = h * 1.27
  const rows = 18
  function arch(t: number) {
    return y + 0.17 * h * t * t + 0.48 * h * t ** 8
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const a = (i / rows) * 2 - 1,
        c = a + 2 / rows
      const u = x + a * half,
        v = x + c * half
      const p: Point = [u, arch(a), z + s * depth],
        q: Point = [v, arch(c), z + s * depth]
      b.use(f.metal)
      b.face(0x363141, p, q, [x + c * half * 0.91, arch(c) + h, z], [x + a * half * 0.91, arch(a) + h, z])
      b.openPole(0xa85923, p, [x + a * half * 0.91, arch(a) + h, z], 0.081, 0.054, 5)
      b.use(f.tube).openPole(gold, p, q, 0.073, 0.073, 4)
      b.use(f.metal).box(lacquer, u, arch(a) - 0.31, z + s * depth * 0.81, 0.264, 0.51, depth * 0.42)
      b.use(f.train).box(brass, u, arch(a) - 0.397, z + s * depth * 0.99, 0.213, 0.201, 0.154)
    }
    const tip = x + half * s
    for (const k of [-1, 1]) {
      const high = arch(1)
      b.use(f.tube).pole(
        gold,
        [tip, high, z + depth * k],
        [tip + s * 0.58, high + 0.527, z + depth * k],
        0.129,
        0.071,
      )
      b.pole(
        gold,
        [tip + s * 0.58, high + 0.527, z + depth * k],
        [tip + s * 0.657, high + 1.062, z + depth * k],
        0.071,
        0.022,
      )
    }
  }
  b.use(f.cement).box(vermilion, x, y - 0.41, z, w * 0.94, 0.851, depth * 1.67)
  b.use(f.train).box(brass, x, y - 0.87, z, w * 0.93, 0.14, depth * 1.72)
  b.use(f.tube).box(gold, x, y + h + 0.102, z, w * 0.95, 0.143, 0.252)
  for (const s of [-1, 1]) {
    b.use(f.train).pole(brass, [x + 0.41 * w * s, y + h, z], [x + 0.48 * w * s, y + h + 1.14, z], 0.2, 0.063)
  }
}

function gate(finish: boolean) {
  const b = new Fabric()
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      const x = 13.77 * s,
        z = k * 1.758
      b.use(f.cement).box(0xa3a196, x, 0.742, z, 1.92, 1.481, 1.92, 0, 0.854)
      b.use(f.train).pole(vermilion, [x, 1.43, z], [x, 11.06, z], 0.587, 0.459, 14)
      for (const y of [1.73, 2.082, 6.99, 10.51])
        b.use(f.tube).pole(brass, [x, y, z], [x, y + 0.161, z], 0.636, 0.636, 14)
      for (let j = 0; j < 4; j++)
        b.use(f.train).box(
          j % 2 ? jade : gold,
          x,
          8.71 + j * 0.44,
          z,
          2.69 + j * 0.46,
          0.387,
          1.29 + j * 0.19,
        )
    }
    lantern(b, s * 11.196, 7.61, 1.868, 0.59)
    for (let i = 0; i < 9; i++) {
      b.use(f.train).box(lacquer, s * (5 + i), 9.617, 0, 0.513, 1.19, 3.8)
      b.use(f.tube).orb(gold, [s * (5 + i), 9.73, 1.936], 0.13, 0.13, 0.11, 6)
    }
  }
  b.use(f.train)
  b.box(lacquer, 0, 9.026, 0, 28.71, 1.12, 3.339)
  b.box(jade, 0, 10.812, 0, 29.24, 1.34, 4.27)
  for (const y of [8.52, 10.45, 11.16]) b.use(f.tube).box(gold, 0, y, 2.171, 29.11, 0.092, 0.218)
  b.use(f.train).box(lacquer, 0, 12.41, 0, 13.2, 3.13, 3.72)
  for (const k of [-1, 1]) {
    b.use(f.train).pole(vermilion, [k * 5.59, 8.83, 1.61], [k * 5.59, 13.76, 1.61], 0.483, 0.499, 12)
    b.use(f.tube).box(0x21d39d, k * 5.58, 11.25, 2.154, 0.187, 4.85, 0.126)
    lantern(b, k * 5.573, 8.427, 2.01, 0.39)
  }
  b.use(f.placard).panel(panel(finish ? 14 : 20), 0, 11.26, 2.34, 9.93, 2.98)
  eaves(b, 0, 12.15, 0, 31.72, 1.87)
  eaves(b, 0, 15.46, 0, 15.68, 1.59)
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 1.522
    b.use(f.metal).orb(brass, [x, 17.237, 0], 0.549, 0.685, 0.47)
  }
  b.use(f.lantern).orb(0xff9a27, [0, 18.05, 0], 0.775, 0.775, 0.775, 16)
  return b
}

function spires(b: Fabric, x: number, z: number, k: number) {
  const cream = 0xffdb82
  const n = 8
  for (let i = 0; i < 4; i++) {
    const base = k * (7.5 - i * 0.89)
    b.use(f.train).pole(cream, [x, k * i * 2.7, z], [x, k * (i * 2.7 + 2.67), z], base, base * 0.731, n)
    for (let j = 0; j < 3; j++) {
      const y = k * (i * 2.7 + 0.26 * j)
      b.use(f.tube).pole(brass, [x, y, z], [x, y + k * 0.17, z], base * 0.985, base, n)
    }
  }
  b.use(f.train).pole(brass, [x, 10.8 * k, z], [x, 17 * k, z], 3.64 * k, 1.49 * k, 14)
  for (let j = 0; j < 13; j++) {
    const h = (16.88 + j * 0.673) * k,
      r = 1.745 * (1 - j / 14) * k
    b.use(f.tube).pole(j % 2 ? gold : cream, [x, h, z], [x, h + 0.69 * k, z], r, r * 0.71, 12)
  }
  b.use(f.lamp).pole(gold, [x, 25 * k, z], [x, 31 * k, z], k * 0.23, 0.013, 8)
}

function pavilion() {
  const b = new Fabric()
  b.use(f.train).box(0xb9602a, 0, 5.4, 0, 28, 10.8, 19)
  b.use(f.tube).box(gold, 0, 2.4, 0, 30, 0.323, 20)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      b.use(f.train).pole(
        pearl,
        [sign * 14, 2.4, -9 + i * 2.6],
        [sign * 14, 11.5, -9 + i * 2.6],
        0.44,
        0.38,
        10,
      )
    }
    for (let i = 0; i < 7; i++) b.use(f.train).box(0xffecb6, i * 4.38 - 13, 6.56, sign * 10, 0.69, 9.44, 0.74)
    spires(b, sign * 15, 12, 0.76)
  }
  eaves(b, 0, 12.54, 0, 34, 4.74)
  eaves(b, 0, 16.29, 0, 27, 3.8)
  spires(b, 0, -1, 1.83)
  return b
}

const counterLight = 0xffd697
function stall(b: Fabric, x: number, z: number, id: number, side: number) {
  const roof = id % 2 ? 0xa82d31 : 0x326983
  const face = -side
  b.use(f.metal)
  for (const k of [-1, 1]) {
    for (const h of [-1, 1])
      b.openPole(steel, [x + k * 1.73, 0.14, z + h * 2.3], [x + k * 1.73, 3.43, z + h * 2.3], 0.049, 0.049, 4)
    b.use(f.matte).face(
      roof,
      [x + k * 2, 3.19, z - 2.42],
      [x + k * 2, 3.19, z + 2.42],
      [x, 4.2, z + 2.42],
      [x, 4.2, z - 2.42],
    )
    b.face(roof, [x + k * 2, 3.19, z - 2.42], [x, 4.2, z - 2.42], [x, 3.19, z - 2.42])
    b.box(roof, x + k * 1.96, 3.11, z, 0.11, 0.34, 4.84)
  }
  b.use(f.shop).panel(
    [(id % 4) * 0.25 + 0.003, Math.floor(id / 4) * 0.5 + 0.007, 0.244, 0.486],
    x + side * 1.52,
    1.71,
    z,
    4.6,
    3.28,
    (side * Math.PI) / 2,
  )
  b.use(f.metal).box(steel, x + face, 0.71, z, 1, 1.07, 4.11)
  b.use(f.train).box(0xd09559, x + face, 1.29, z, 1.138, 0.102, 4.25)
  b.use(f.lamp).box(counterLight, x + face, 2.81, z, 0.17, 0.071, 3.53)
  for (let j = 0; j < 8; j++) {
    const p = z - 1.83 + 0.519 * j
    b.use(f.train).openPole(
      j % 2 ? 0xc44014 : 0xcd9631,
      [x + face, 1.32, p],
      [x + face, 1.48, p],
      0.222,
      0.158,
      6,
    )
    b.use(f.matte).orb(0xffab3d, [x + face, 1.476, p], 0.148, 0.074, 0.142, 5, 2)
  }
  lantern(b, x + face * 1.61, 2.639, z - 1.75, 0.294)
}

export async function nightMarket(city: Streetscape, sources: ShopLight[], next: () => Promise<void>) {
  const steam: Point[] = []
  const thai = pavilion().bake(city.app)
  for (const [x, s] of [
    [-36, 4890],
    [59, 5890],
    [58, 6758],
    [48, 7120],
    [-46, 7281],
  ] as const)
    city.add('Wat at night', thai, s, 520, x)
  city.add('Yaowarat · gate', gate(false), 4843, 476)
  city.add('Talat Noi · gate', gate(true), finishLine, 498)
  const random = stream(speedrunSeed, 'paper lamps')
  const districts = Array.from({ length: 8 }, () => new Fabric())
  for (const s of [-1, 1]) {
    for (let j = 0; j < 40; j++) {
      const section = districts[(s < 0 ? 0 : 4) + Math.floor(j / 10)]
      if (section) stall(section, s * 16.76, -j * 4.92, Math.floor(random() * 8), s)
      const x = s * 15.76,
        z = -7089 - j * 4.92
      sources.push({
        x,
        y: 2.81,
        z,
        width: 3.53,
        height: 0.91,
        color: counterLight,
        range: 56,
        reach: 1,
        hem: 3.11,
        halfSpan: 2.42,
      })
      if (j % 2 === 1) steam.push([x, 1.51, z - 0.27])
      if (j % 10 === 9) await next()
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 35; i++) {
      const section = districts[(s < 0 ? 0 : 4) + Math.floor((i * 5.45) / 49.2)]
      if (!section) continue
      shopper(section, s * (13.72 + random() * 0.87), -i * 5.45, random, i % 4 !== 0)
      if (i % 3 === 0) shopper(section, s * 16.43, -i * 5.45 + 0.32, random, false)
    }
    await next()
  }
  for (const [i, section] of districts.entries()) {
    const offset = ((i % 4) + 0.5) * 49.2
    city.add('The night market', section.distanceMeshes(city.app, 87, 0.045), 7089 + offset, 318, 0, offset)
    if (i % 2 === 1) await next()
  }
  const strand = new Fabric()
  for (let j = 0; j < 5; j++) {
    const z = -j * 10
    strand.use(f.matte).cable(0x202235, [-14, 9.2, z], [14, 9.2, z], 0.035, 2.245, 14)
    for (let n = 0; n < 11; n++) {
      const x = (n - 5) * 2.56
      lantern(strand, x, 6.58 + 2.245 * (x / 14) ** 2, z, 0.24 + random() * 0.135)
    }
    for (const s of [-1, 1])
      strand.use(f.metal).pole(steel, [s * 14, 0.2, z], [s * 14, 9.33, z], 0.064, 0.068, 5)
  }
  const lamps = strand.distanceMeshes(city.app, 95, 0.08)
  for (const s of [4756, 4890, 5869, 5982, 7091, 7141, 7214, 7264]) {
    city.add('Festival lanterns', lamps, s, 329, 0, 0)
    for (let j = 0; j < 5; j++)
      sources.push({ x: 0, y: 6.58, z: -s - j * 10, width: 25.6, height: 0.65, color: 0xff5124, range: 56 })
  }
  const sign = new Fabric()
  sign.use(f.print).panel(panel(15), 0, 4.29, 0, 9.87, 2.4, -Math.PI / 2)
  sign.use(f.tube).box(gold, 0, 5.54, 0, 0.18, 0.18, 10)
  city.add('Fried chicken', sign, finishLine + 2, 266, -14.5)
  return vapour(city.app, city.root, city.detail, steam, [0, 1.96, 0.28], [1.09, 0.87, 0.68], true)
}
