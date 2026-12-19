import { Batch, type Point, shade } from '../../world/mesh.ts'
import type { District } from '../district.ts'
import { bearing, girder, joint, seat, slab } from './ironwork.ts'
import { ashlar, panel, surround } from './stone.ts'

const wall = 0xb59a79
const cap = 0xe7d2ab
const sandstone = 0xd9c19c
const iron = 0x384645
export const railHeight = 10.048
const bed = -railHeight
const spring = -6.79
const radius = 6.8
const spacing = 16.8
const first = 15.48
export const workshopAxis = first + radius
const half = 4.31
const count = 9
const last = first + (count - 1) * spacing + 2 * radius

function vault(b: Batch, x: number, near: boolean) {
  const steps = near ? 23 : 13
  const edge = (i: number, d: number, z: number): Point => {
    const theta = (Math.PI * i) / steps
    return [x + (radius + d) * Math.cos(theta), spring + (5.16 + d) * Math.sin(theta), z]
  }
  for (let j = 0; j < steps; j++) {
    const tint = shade(sandstone, 0.96 + 0.055 * Math.sin(17.2 * j + x))
    b.face(
      shade(wall, 0.79),
      edge(j, 0, half),
      edge(j + 1, 0, half),
      edge(j + 1, 0, -half),
      edge(j, 0, -half),
    )
    for (const dir of [-1, 1]) {
      const z = dir * half
      const a = edge(j, 0.716, z),
        c = edge(j + 1, 0.716, z)
      b.face(wall, a, c, [c[0], slab, z], [a[0], slab, z])
      b.face(near ? 0x816b56 : tint, edge(j, 0, z), edge(j + 1, 0, z), c, a)
      if (!near) continue
      const key = j * 2 + 1 === steps
      const face = z + dir * (key ? 0.136 : 0.065)
      const depth = key ? 0.831 : 0.702
      const p = edge(j + 0.015, 0, face),
        q = edge(j + 0.985, 0, face)
      b.face(key ? cap : tint, p, q, edge(j + 0.985, depth, face), edge(j + 0.015, depth, face))
      b.face(shade(tint, 0.76), p, q, edge(j + 1, 0, z), edge(j, 0, z))
    }
  }
}

function pier(b: Batch, x: number) {
  const width = spacing - 2 * radius
  b.box(wall, x, spring - 3.2, 0, width + 0.87, 6.4, half * 2 + 0.86, 0, 0.91)
  b.box(0x937759, x, spring - 0.277, 0, width + 0.818, 0.182, 9.229)
  b.box(cap, x, spring - 0.098, 0, width + 1.014, 0.196, 9.492)
  b.box(wall, x, (slab + spring) / 2, 0, width - 2 * 0.716, slab - spring, 2 * half)
}

function abutment(city: District, b: Batch, detail: Batch, s: number) {
  const foot = 10.77
  const face = (s * (foot + first)) / 2
  const length = first - foot
  const back = first - 0.716
  const base = seat - 0.39
  b.box(0x89765f, face, (spring - 12) / 2, 0, length, spring + 12, 9.28)
  b.box(0x9a8167, (s * (foot + back)) / 2, (spring + base) / 2, 0, back - foot, base - spring, 9.28)
  b.box(0x89715c, face, bed + 0.076, 0, length + 0.304, 0.718, 9.56)
  b.box(cap, face, bed + 0.477, 0, length + 0.376, 0.148, 9.64)
  b.box(cap, face, spring - 0.132, 0, length + 0.325, 0.264, 9.636)
  b.box(0x907860, (s * (foot + back)) / 2, base - 0.063, 0, back - foot + 0.16, 0.126, 9.433)
  b.box(sandstone, (s * (foot + back)) / 2, seat - 0.195, 0, back - foot + 0.26, 0.39, 9.58)
  b.box(wall, (s * (joint + back)) / 2, (slab + seat) / 2, 0, back - joint, slab - seat, half * 2)
  for (const side of [-1, 1]) {
    const u = s * (foot + 0.41),
      v = side * 4.78
    b.box(sandstone, u, (spring + base) / 2, v, 0.94, base - spring, 0.326)
    b.box(cap, u, base - 0.117, v, 1.16, 0.23, 0.49)
    b.box(0x957957, u, spring + 0.129, v, 1.047, 0.258, 0.451)
    b.box(0xb49571, s * (joint + 0.79), -0.193, side * 4.02, 1.497, 1.868, 0.728)
    b.box(cap, s * (joint + 0.79), 0.844, side * 4.02, 1.667, 0.205, 0.94)
    const down = s * (back - 0.561)
    detail.pole(iron, [down, bed, v], [down, -0.38, v], 0.112, 0.112, 8)
    detail.pole(0x3a3933, [down, bed, v], [down, bed + 0.96, v], 0.164, 0.146, 8)
    for (let k = 0; k < 5; k++) {
      const h = bed + 0.92 + k * 2.084
      detail.box(iron, down, h, v - 0.108 * side, 0.093, 0.078, 0.492)
      detail.pole(0x896a46, [down, h - 0.052, v], [down, h + 0.052, v], 0.133, 0.133, 8)
    }
    detail.pole(iron, [down, -0.474, v], [down, -0.474, side * girder], 0.124)
  }
  const left = Math.min(s * foot, s * first),
    right = Math.max(s * foot, s * first)
  ashlar(detail, 0xcbb591, left, right, bed + 0.55, spring - 0.264, -4.64, 6, 0.838, 0, -1)
  ashlar(
    detail,
    sandstone,
    Math.min(s * foot, s * back),
    Math.max(s * foot, s * back),
    spring,
    base - 0.126,
    -4.64,
    10,
    0.888,
    1,
    -1,
  )
  const reveals = new Batch()
  ashlar(reveals, 0xcab08d, -4.64, 4.64, bed + 0.55, spring - 0.264, 0, 6, 0.838, 1)
  ashlar(reveals, sandstone, -4.64, 4.64, spring, base - 0.126, 0, 10, 0.881)
  panel(reveals, 0x1d292b, 0, bed + 1.346, 0.042, 1.722, 1.986)
  surround(reveals, cap, 0, bed + 1.346, 0.204, 1.722, 1.986, 0.158, 0.162)
  for (let j = 0; j < 11; j++) {
    panel(reveals, 0x455353, 0, bed + 0.636 + j * 0.148, 0.092, 1.506, 0.068)
  }
  for (const i of [-1, 1]) {
    reveals.box(0x333e3e, i * 2.8, -4.932, 0.123, 1.22, 0.221, 0.252)
    panel(reveals, 0xffc971, i * 2.8, -4.94, 0.258, 1.067, 0.094)
    reveals.box(iron, i * 3.349, -3.621, 0.038, 0.034, 2.604, 0.081)
  }
  city.place(reveals, s * foot, 0, 0, (s * Math.PI) / 2, true, detail)
}

export function approaches(city: District, b: Batch, close: Batch) {
  for (const s of [-1, 1]) {
    abutment(city, b, close, s)
    for (let i = 0; i < count; i++) {
      const x = first + i * spacing + radius
      vault(b, s * x, i < 2)
      if (i + 1 < count) pier(b, s * (x + spacing / 2))
    }
    b.box(wall, s * (last + 2.12), (spring - 12) / 2, 0, 4.24, spring + 12, 9.02)
    b.box(wall, s * (last + 2.478), (spring + slab) / 2, 0, 3.524, slab - spring, 8.62)
    b.box(0xa18668, s * (last + 4.24 + 58), (slab + 0.23 - 13) / 2, 0, 116, 13 + slab + 0.23, 9.11)
    const reach = last + 4.24 - joint
    const x = s * (joint + reach / 2)
    b.box(0x877566, x, slab + 0.115, 0, reach, 0.23, 8.96)
    for (const side of [-1, 1]) {
      b.box(cap, x, slab - 0.122, side * 4.315, reach, 0.244, 0.502)
      b.box(0x877159, x, slab - 0.269, side * 4.324, reach, 0.065, 0.362)
      b.box(0xb8a282, x, -0.243, side * 4.147, reach, 0.436, 0.662)
      b.box(sandstone, x, 0.048, side * 4.147, reach, 0.148, 0.75)
    }
  }
}

export function railings(b: Batch, close: Batch) {
  for (const dir of [-1, 1]) {
    const z = dir * 4.132
    for (const side of [-1, 1]) {
      const start = joint + 1.365
      const length = last + 4.24 - start
      for (const h of [0.363, 0.842, 1.247])
        b.box(iron, side * (start + length / 2), h, z, length, 0.067, 0.062)
      const n = Math.ceil(length / 2.824)
      for (let i = 0; i <= n; i++) {
        const x = side * (start + (i * length) / n)
        b.box(iron, x, 0.661, z, 0.079, 1.176, 0.082)
        if (i > 12) continue
        close.box(0x6a5945, x, 0.178, z, 0.22, 0.126, 0.22)
        if (i < n)
          for (let j = 1; j <= 10; j++) {
            const u = x + (side * j * length) / (11 * n)
            panel(close, iron, u, 0.801, z, 0.034, 0.896)
          }
      }
    }
  }
  for (let i = -12; i <= 12; i += 2) {
    const x = (bearing * i) / 12
    for (const side of [-1, 1]) b.box(iron, x, 1.206, side * girder, 0.071, 0.288, 0.064)
  }
  for (const side of [-1, 1]) b.box(iron, 0, 1.346, side * girder, 2 * joint, 0.068, 0.076)
}
