import { expressway } from '../simulation/water.ts'
import type { Point } from '../world/mesh.ts'
import { Fabric, finish as f, type Streetscape } from './geometry.ts'
import { panel } from './signs.ts'

export const ribbons: [number, number][] = [
  [3652, 3696],
  [3944, 3992],
  [4090, 4202],
]
const cement = 0x9b9792,
  steel = 0x373f51,
  tar = 0x171f2d,
  copper = 0xff722d

function motorway(length: number) {
  const b = new Fabric()
  for (const s of [-1, 1]) {
    const x = 6.9 * s
    b.use(f.cement)
    b.box(cement, x, 9.95, -length / 2, 12.8, 1.35, length)
    for (const offset of [-4.7, -2.61, 0, 2.61, 4.7]) {
      b.box(steel, x + offset, 8.805, -length / 2, 0.686, 1.023, length)
      b.box(0x696b7b, x + offset, 8.251, -length / 2, 1.25, 0.182, length)
    }
    b.box(steel, 13.236 * s, 11.02, -length / 2, 0.382, 0.867, length)
    for (let i = 0; i < length; i += 8) {
      if (i % 24 === 0) {
        b.use(f.cement).box(cement, 12.99 * s, 3.407, -i, 1.098, 6.99, 1.25, 0, 1.27)
        b.box(cement, x, 7.297, -i, 13.274, 1.15, 1.79, 0, 1.056)
        b.use(f.metal).box(0x342928, 12.46 * s, 2.9, -i, 0.057, 4.87, 0.76)
        b.use(f.tube).box(copper, 12.392 * s, 2.09, -i, 0.063, 3.841, 0.156)
      }
      b.use(f.metal).box(tar, x, 8.021, -i, 12.48, 0.218, 0.441)
      b.use(f.tube).box(i % 24 === 0 ? 0xffbe55 : 0xd67a4c, x, 7.883, -i, 9.86, 0.078, 0.147)
      for (const k of [-1, 1]) {
        b.use(f.metal).box(tar, x + 4.57 * k, 7.86, -i, 0.81, 0.324, 1.46)
        b.use(f.lamp).box(0xffc688, x + 4.57 * k, 7.675, -i, 0.61, 0.104, 1.184)
      }
    }
    for (const k of [-1, 1]) b.use(f.tube).box(copper, x + k * 5.84, 7.35, -length / 2, 0.078, 0.156, length)
    b.use(f.metal).box(tar, x, 8.89, 0.52, 12.84, 2.464, 1.29)
    b.use(f.roadSign).sign(panel(s < 0 ? 18 : 23), [x, 8.921, 1.18], [7.98, 2.019, 0.21], 0.048, tar)
    for (const k of [-1, 1]) {
      const u = x + 4.91 * k
      b.use(f.tube).pole(0x25ffa0, [u, 9.63, 1.201], [u, 8.365, 1.201], 0.065)
      for (const j of [-1, 1]) b.pole(0x25ffa0, [u, 8.344, 1.201], [u + 0.451 * j, 8.81, 1.201], 0.061)
    }
  }
  return b
}

function silk(length: number) {
  const b = new Fabric()
  for (const s of [-1, 1]) {
    for (let i = 0; i <= length; i += 4) {
      const offset = (i / length) * Math.PI * 2
      const color = i % 12 === 0 ? 0xff99db : 0x713bff
      let prev: Point = [s * 1.03, 7.1, -i]
      for (let j = 1; j <= 16; j++) {
        const a = j / 16
        const height = 7.1 + Math.sin(a * Math.PI) * (2.68 + 0.69 * Math.sin(a * 6.28 + offset))
        const next: Point = [s * (1.03 + 11.82 * a), height, -i + 0.92 * Math.sin(a * 6.28 + offset)]
        b.use(f.metal).openPole(0x5b4b76, prev, next, 0.157, 0.157, 6)
        b.use(f.tube).openPole(
          color,
          [prev[0], prev[1] - 0.181, prev[2]],
          [next[0], next[1] - 0.181, next[2]],
          0.071,
          0.071,
          6,
        )
        if ((j + i) % 7 === 0)
          b.use(f.lamp).orb(0x6bf7ff, [next[0], height - 0.33, next[2]], 0.112, 0.153, 0.112, 6, 4)
        prev = next
      }
      if (i % 16 === 0) {
        b.use(f.metal).openPole(steel, [s * 12.934, 0.21, -i], [s * 12.83, 7.19, -i], 0.118, 0.133, 6)
        b.openPole(steel, [s * 1.089, 0.31, -i], [s * 1.089, 7.32, -i], 0.139, 0.099, 6)
      }
    }
    for (const x of [1.052, 12.884]) {
      b.use(f.metal).box(steel, s * x, 7.147, -length / 2, 0.421, 0.398, length + 2)
      b.use(f.tube).box(0xff56b6, s * x, 6.933, -length / 2, 0.126, 0.069, length + 2)
    }
  }
  return b
}

export function roofs(city: Streetscape) {
  for (const [a, b] of expressway) city.add('Makkasan · expressway', motorway(b - a), a, 558)
  for (const [a, b] of ribbons) {
    const half = (b - a) * 0.5
    city.add(
      'Pratunam · silk arcade',
      silk(b - a).distanceMeshes(city.app, 110 + half, 0.14),
      a + half,
      498 + half,
      0,
      half,
    )
  }
}

export const coverWGSL = `
fn viaductCover(s: f32) -> f32 {
  return ${expressway.map(([a, b]) => `(smoothstep(${a - 4}.,${a + 2}., s) * (1. - smoothstep(${b - 2}.,${b + 4}.,s)))`).join('+')};
}
`
