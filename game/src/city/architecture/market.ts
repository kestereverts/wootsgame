import { elevation } from '../../simulation/streets.ts'
import { Batch, type Point, shade } from '../../world/mesh.ts'
import { signCase } from '../../world/signs.ts'
import type { District } from '../district.ts'
import type { Lettering } from '../lettering.ts'
import { hall } from './sites.ts'
import { ashlar, panel, wash } from './stone.ts'

const iron = 0x29403e,
  zinc = 0x4c5d64,
  wood = 0x986039
const cap = 0xefd4a8,
  stone = 0xcda77e

function stall(b: Batch, d: Batch, x: number, z: number, cloth: number, row: number) {
  const left = x - 2.16,
    right = x + 2.16
  const ridge = 2.814 + 0.029 * row
  for (const dir of [-1, 1]) {
    const end = z + dir * 1.746
    const color = shade(cloth, dir === 1 ? 1 : 0.861)
    b.face(color, [left, 2.411, end], [right, 2.411, end], [x + 0.823, ridge, z], [x - 0.823, ridge, z])
    b.face(
      color,
      [x + dir * 2.16, 2.411, z - 1.746],
      [x + dir * 2.16, 2.411, z + 1.746],
      [x + dir * 0.823, ridge, z],
    )
    b.box(shade(color, 0.908), x, 2.334, end, 4.323, 0.162, 0.034)
    b.box(shade(color, 0.824), x + dir * 2.16, 2.334, z, 0.032, 0.162, 3.49)
    for (const side of [-1, 1]) {
      const u = x + dir * 1.974,
        v = z + side * 1.512
      b.box(iron, u, 1.244, v, 0.052, 2.508, 0.054)
      b.box(0x877b68, u, 0.086, v, 0.31, 0.201, 0.294)
      d.pole(iron, [u, 1.961, v], [u - dir * 0.549, 2.429, v], 0.021, 0.021, 4)
      d.pole(iron, [u, 2.365, v], [x + dir * 0.823, ridge - 0.017, z], 0.025, 0.025, 4)
    }
    b.box(iron, x, 2.432, z + dir * 1.512, 3.998, 0.062, 0.065)
    const u = x + dir * 1.016
    d.box(iron, u, 2.263, z + 1.522, 0.022, 0.339, 0.023)
    d.pole(0x776445, [u, 2.002, z + 1.522], [u, 2.149, z + 1.522], 0.187, 0.062, 8)
    d.pole(0xffbf6c, [u, 1.939, z + 1.522], [u, 2.011, z + 1.522], 0.098, 0.141, 8)
  }
  d.box(iron, x, ridge - 0.025, z, 1.689, 0.043, 0.046)
  b.box(0x654932, x, 0.432, z - 1.067, 3.849, 0.866, 0.731)
  for (let j = 0; j < 5; j++) {
    const u = x + 0.711 * (j - 2)
    const height = 1 + ((row + j) % 3)
    for (let k = 0; k < height; k++) {
      d.box(0x966340, u, 1.011 + k * 0.307, z - 1.068, 0.684, 0.286, 0.631)
      panel(d, 0x372b23, u, 1.073 + k * 0.307, z - 0.743, 0.241, 0.049)
    }
  }
  const bin = [0x9c4929, 0xd89534, 0x718341, 0x904537, 0x899244, 0xcd864b]
  for (let j = -2; j <= 2; j++) {
    const x0 = x + 0.719 * j,
      u = z + 1.176
    const h = 0.819 + ((j + row) % 2) * 0.076
    b.box(0x603e2b, x0, h / 2, u, 0.697, h, 0.854)
    b.box(wood, x0, h, u, 0.704, 0.173, 0.886)
    for (let k = 0; k < 4; k++) panel(d, 0xae7849, x0, 0.131 + k * 0.194, u + 0.435, 0.678, 0.134)
    const tint = bin[(j + 2 + row * 2) % bin.length] ?? wood
    for (let k = 0; k < 8; k++) {
      const a = x0 - 0.241 + 0.157 * (k % 4),
        c = u + (k < 4 ? 0.12 : 0.286)
      const v = h + 0.083 + 0.041 * Math.cos(k * 1.68 + row)
      d.pole(
        shade(tint, 0.939 + 0.115 * Math.sin(k * 7.67)),
        [a, v - 0.05, c],
        [a + 0.021, v + 0.144, c],
        0.115,
        0.071,
        5,
      )
    }
    if (j % 2) {
      d.box(iron, x0, h + 0.26, u - 0.071, 0.027, 0.442, 0.027)
      d.box(0x322e29, x0, h + 0.466, u - 0.071, 0.333, 0.186, 0.042)
      panel(d, cap, x0, h + 0.474, u - 0.043, 0.174, 0.038)
    }
  }
}

function arcade(b: Batch, d: Batch, j: number) {
  const x = j * 4
  const l = x - 1.873,
    r = x + 1.873
  if (j === 0) {
    b.box(stone, 0, 0.038, 0.031, 3.667, 0.076, 0.829)
    for (const dir of [-1, 1]) {
      b.box(iron, dir * 0.897, 1.53, 0.014, 1.768, 2.98, 0.108)
      panel(b, 0x324a52, dir * 0.897, 1.669, 0.074, 1.438, 2.297)
      d.box(0x986642, dir * 0.242, 1.345, 0.141, 0.057, 0.821, 0.125)
    }
    b.box(iron, 0, 3.038, 0.163, 3.698, 0.168, 0.548)
  } else {
    b.box(stone, x, 0.023, -0.123, 4, 1.29, 0.607)
    ashlar(d, 0xd8bc94, x - 2, x + 2, 0.014, 0.66, 0.181, 2, 0.847)
  }
  wash(
    b,
    0x222e30,
    j % 3 ? 0x435860 : 0xf6b05d,
    [l, 0.572, -0.151],
    [r, 0.572, -0.151],
    [r, 4.641, -0.151],
    [l, 4.641, -0.151],
  )
  b.box(iron, x + 2, 2.484, 0.019, 0.389, 5.292, 0.512)
  b.box(0x5d5a48, x + 2, 0.444, 0.037, 0.543, 1.012, 0.607, 0, 0.864)
  b.box(0x68736b, x + 2, 4.675, 0.031, 0.437, 0.441, 0.673, 0, 1.62)
  for (let k = -2; k <= 2; k++) panel(b, iron, x + k * 0.62, 2.673, -0.081, k ? 0.064 : 0.135, 4.011)
  for (const k of [1.476, 2.275, 3.074, 3.873]) panel(b, iron, x, k, -0.052, 3.682, 0.074)
  for (const dir of [-1, 1])
    d.pole(iron, [x + dir * 1.853, 3.803, 0.147], [x + dir * 0.847, 4.716, 0.147], 0.061, 0.061, 4)
}

export function market(city: District, signs: Lettering) {
  const { x, z, h, width, depth } = hall
  const y = elevation(x, z) + 0.134
  const b = new Batch(),
    d = new Batch()
  b.box(0xb79770, 0, 1.861, -depth / 2 - 0.329, width, 6.034, depth - 0.249)
  b.box(iron, -14, 2.484, 0.018, 0.391, 5.292, 0.516)
  for (let j = -3; j <= 3; j++) arcade(b, d, j)
  b.box(iron, 0, 4.777, -0.238, width + 0.288, 0.312, 1.295)
  b.box(0x98805c, 0, 4.964, 0.275, width + 0.511, 0.105, 0.364)
  for (const s of [-1, 1]) {
    const u = s * (width / 2 + 0.305)
    b.face(zinc, [u, 4.985, 0.592], [u, 4.985, -depth], [s * 5.628, 6.627, -depth], [s * 5.628, 6.627, 0.592])
    b.face(0x324140, [u, 4.985, 0.578], [s * 5.63, 6.627, 0.578], [s * 5.63, 4.985, 0.578])
    for (let j = 0; j < 8; j++) {
      const a = s * (6.218 + j * 1.047)
      const height = 1.468 - 0.199 * j
      panel(b, 0x44606a, a, 4.987 + height / 2, 0.59, 0.887, height)
    }
    for (let i = 0; i < 5; i++) {
      const a = -1.379 - i * 2.331
      b.box(0x263e48, s * 14.049, 2.534, a, 0.137, 3.951, 1.868)
      for (let j = 0; j < 4; j++) d.box(iron, s * 14.14, 1.21 + j * 0.885, a, 0.069, 0.051, 1.91)
      d.box(iron, s * 14.139, 2.531, a, 0.066, 3.952, 0.064)
    }
    b.box(stone, s * 5.739, 4.292, 0.382, 0.86, 8.641, 1.236)
    b.box(cap, s * 5.739, 8.593, 0.447, 1.182, 0.259, 1.373)
    b.box(0x98846f, s * 5.739, 0.344, 0.439, 1.133, 0.808, 1.342)
    ashlar(d, cap, s * 5.739 - 0.422, s * 5.739 + 0.422, 0.771, 8.465, 1, 16, 1.197)
    b.face(
      zinc,
      [0, 11.737, 1.197],
      [s * 6.276, 8.637, 1.197],
      [s * 6.276, 8.637, -depth],
      [0, 11.737, -depth],
    )
    b.pole(iron, [s * 6.289, 8.637, 1.197], [0, 11.737, 1.197], 0.151, 0.148, 4)
  }
  b.box(iron, 0, 6.579, -5.616, 11.258, 3.501, 12.41)
  b.face(iron, [-6.19, 8.336, 0.588], [6.19, 8.336, 0.588], [0, 11.685, 0.588])
  for (let j = -6; j <= 6; j++) {
    const u = j * 0.784
    const roof = 11.274 - Math.abs(u) * 0.492
    panel(b, j % 3 === 0 ? 0x4d5650 : 0x28424a, u, (roof + 5.113) / 2, 0.621, 0.696, roof - 5.113)
  }
  for (let j = 0; j < 4; j++) b.box(iron, 0, 5.532 + j * 0.842, 0.678, 10.891, 0.075, 0.134)
  signCase(b, iron, [0, 5.596, 0.859], [6.31, 0.85, 0.329], [0.163, 0.094])
  signs.sign(
    'M A A R T',
    x - 1.0235 * Math.sin(h),
    y + 5.596,
    z + 1.0235 * Math.cos(h),
    h,
    6.31,
    0.85,
    '#23413b',
  )
  const center: Point = [0, 8.698, 0.884]
  b.pole(iron, center, [0, 8.698, 1.197], 1.645, 1.645, 28)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    d.pole(
      0x907c59,
      [0, 8.698, 1.227],
      [1.57 * Math.cos(a), 8.698 + 1.57 * Math.sin(a), 1.227],
      0.041,
      0.047,
      4,
    )
  }
  b.pole(0xcca257, [0, 8.698, 1.225], [0, 8.698, 1.339], 0.282, 0.238, 12)
  for (let i = 0; i < 4; i++)
    stall(
      b,
      d,
      -10.414 + i * 6.71,
      6.77 + 0.794 * (i % 2),
      [0x375146, 0xddc69f, 0x924e39, 0x64705c][i] ?? cap,
      i,
    )
  city.place(b, x, y, z, h)
  city.place(d, x, y, z, h, true)
}
