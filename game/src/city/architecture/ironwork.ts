import { type Batch, type Point, shade } from '../../world/mesh.ts'
import { panel, wash } from './stone.ts'

const iron = 0x203b40
const enamel = 0x426263
const arris = 0x6a8580
const oxide = 0x965e3b
const copper = 0xc79a61
const ivory = 0xfff0cc

// Coordinates are relative to the rail head, with the oncoming driver on the negative Z side.
export const bearing = 11.64
export const girder = 3.92
export const joint = 12.32
export const seat = -2.265
export const slab = -0.69
const soffit = -1.82
const crown = 1.065

function rivet(b: Batch, tint: number, x: number, y: number, z: number, radius = 0.041) {
  const d = radius * 0.62,
    tip = z + Math.sign(z) * radius * 0.57
  const a: Point = [x - d, y, tip],
    c: Point = [x + d, y, tip]
  b.face(shade(tint, 0.7), a, [x - d, y - radius, z], [x + d, y - radius, z], c)
  b.face(tint, a, c, [x + d, y + radius, z], [x - d, y + radius, z])
}

function bearingShoe(b: Batch, x: number, z: number) {
  b.box(iron, x, seat + 0.046, z, 1.078, 0.092, 0.97)
  b.box(0x513f36, x, seat + 0.129, z, 0.818, 0.074, 0.759)
  b.pole(0x253134, [x, seat + 0.166, z], [x, seat + 0.295, z], 0.363, 0.363, 12)
  b.box(0x8c8672, x, seat + 0.324, z, 0.776, 0.058, 0.818)
  b.box(iron, x, soffit - 0.046, z, 0.965, 0.092, 0.843)
  for (const dir of [-1, 1])
    for (const side of [-1, 1]) {
      const u = x + dir * 0.452,
        v = z + side * 0.397
      b.pole(0x827565, [u, seat + 0.092, v], [u, seat + 0.171, v], 0.058, 0.058, 6)
    }
}

function crossBeam(b: Batch, x: number, end: boolean) {
  const height = end ? 0.985 : 0.78
  const bottom = slab - height
  const breadth = girder * 2 - 0.104
  b.box(0x2a4245, x, slab - height / 2, 0, 0.091, height, breadth)
  b.box(0x365353, x, slab - 0.053, 0, 0.418, 0.106, breadth)
  b.box(0x52706a, x, bottom + 0.056, 0, 0.407, 0.112, breadth)
  for (const side of [-1, 1]) {
    b.box(enamel, x, slab - height / 2, side * (girder - 0.099), 0.542, height + 0.12, 0.094)
    const inner = side * (girder - 0.145)
    b.face(
      0x324846,
      [x, bottom + 0.045, inner],
      [x, bottom + 0.045, inner - side * 0.68],
      [x, bottom - 0.229, inner],
    )
    b.box(0x384e4b, x, -0.27, side * (girder - 0.18), 0.107, 2.427, 0.258)
  }
}

function web(b: Batch, close: Batch, side: number) {
  const z = side * girder
  const length = 2 * (joint - 0.04)
  const low = soffit + 0.13,
    high = crown - 0.126
  const face = z + side * 0.052
  b.box(iron, 0, (high + low) / 2, z, length, high - low, 0.104)
  b.box(enamel, 0, soffit + 0.065, z, length, 0.13, 0.76)
  b.box(enamel, 0, crown - 0.063, z, length, 0.126, 0.698)
  b.box(arris, 0, crown - 0.012, z + side * 0.344, length, 0.032, 0.052)
  b.box(0x263e40, 0, low + 0.055, face + side * 0.079, length, 0.11, 0.169)
  b.box(iron, 0, high - 0.058, face + side * 0.07, length, 0.116, 0.158)
  for (let i = -6; i < 6; i++) {
    const x = (i * bearing) / 6
    const u = x + bearing / 6,
      v = face + 0.008 * side
    const green = shade(enamel, 0.92 + 0.063 * Math.cos(i * 2.31))
    wash(b, 0x304949, green, [x, low, v], [u, low, v], [u, 0.61, v], [x, 0.61, v])
    wash(b, green, 0x243b3d, [x, 0.61, v], [u, 0.61, v], [u, high, v], [x, high, v])
    if (Math.abs(i) < 3 || side > 0) continue
    const drip = x + 0.14
    close.face(
      0x735740,
      [drip, high - 0.74, v - 0.013],
      [drip + 0.07, high, v - 0.013],
      [drip - 0.046, high, v - 0.013],
    )
  }
  for (let i = -6; i <= 6; i++) {
    const x = (i * bearing) / 6
    const end = Math.abs(i) === 6
    const center = (low + high) / 2
    b.box(0x355254, x, center, face + side * 0.035, end ? 0.72 : 0.268, high - low, 0.072)
    for (const offset of end ? [-0.198, 0.198] : [0]) {
      const u = x + offset
      b.box(enamel, u, center, face + side * 0.177, 0.067, high - low, 0.277)
      b.box(arris, u, center, face + side * 0.309, 0.122, high - low, 0.039)
      if (side > 0) continue
      for (let bolt = 0; bolt < 8; bolt++) {
        const h = low + 0.172 + bolt * 0.324
        rivet(close, bolt % 5 ? arris : 0xb49063, u, h, face - 0.331)
      }
    }
    if (Math.abs(i) === 4) {
      const u = x + Math.sign(x) * 0.483
      b.box(0x3e595a, u, center, face + side * 0.027, 0.397, high - low, 0.052)
      for (const s of [-1, 1])
        for (let j = 0; j < 11; j++)
          rivet(close, j === 9 ? oxide : 0x79928a, u + s * 0.119, low + 0.14 + 0.235 * j, face + side * 0.059)
    }
  }
}

function nameplate(b: Batch, close: Batch) {
  const z = -girder - 0.614
  for (let i = -2; i <= 2; i++) {
    b.box(iron, (i * bearing) / 6, -0.32, z + 0.154, 0.105, 1.618, 0.267)
    for (const dy of [-1, 1])
      b.box(0x776b56, (i * bearing) / 6, -0.32 + dy * 0.728, z + 0.091, 0.183, 0.113, 0.189)
  }
  b.box(iron, 0, -0.32, z, 8.44, 1.54, 0.176)
  for (const s of [-1, 1]) {
    b.box(copper, 0, -0.32 + 0.709 * s, z - 0.105, 8.316, 0.053, 0.061)
    b.box(copper, s * 4.133, -0.32, z - 0.105, 0.052, 1.39, 0.061)
    for (const dir of [-1, 1]) rivet(close, ivory, s * 3.974, -0.32 + dir * 0.529, z - 0.095, 0.049)
  }
  panel(b, 0x163537, 0, -0.32, z - 0.092, 8.21, 1.353)
  const front = z - 0.118
  for (const [i, letter] of [...'BON VOYAGE'].entries()) {
    const x = (4.5 - i) * 0.799
    const point = (u: number, v: number): Point => [x - u, v - 0.32, front]
    const strip = (a: number, c: number, from: number, to: number, w = 0.116) =>
      b.face(
        ivory,
        point(a - w / 2, from),
        point(a + w / 2, from),
        point(c + w / 2, to),
        point(c - w / 2, to),
      )
    const bar = (height: number, left: number, right: number) =>
      panel(b, ivory, x - (left + right) / 2, height - 0.32, front, right - left, 0.111)
    const curve = (u: number, v: number, w: number, h: number, start: number, end: number) => {
      const arc = (k: number, inset: number) => {
        const a = (k * Math.PI) / 12
        return point(u + (w - inset) * Math.cos(a), v + (h - inset) * Math.sin(a))
      }
      for (let k = start; k < end; k++)
        b.face(ivory, arc(k, 0), arc(k + 1, 0), arc(k + 1, 0.114), arc(k, 0.114))
    }
    if (letter === 'B' || letter === 'N' || letter === 'E') strip(-0.219, -0.219, -0.45, 0.45)
    if (letter === 'B') {
      bar(0.395, -0.219, 0.021)
      bar(0.013, -0.219, 0.021)
      bar(-0.395, -0.219, 0.021)
      curve(0.021, 0.204, 0.235, 0.246, -6, 6)
      curve(0.021, -0.191, 0.266, 0.259, -6, 6)
    } else if (letter === 'O' || letter === 'G') {
      curve(0, 0, 0.314, 0.46, letter === 'G' ? 2 : 0, 24)
      if (letter === 'G') bar(-0.045, 0.018, 0.314)
    } else if (letter === 'N') {
      strip(-0.215, 0.215, 0.45, -0.45, 0.125)
      strip(0.219, 0.219, 0.45, -0.45)
    } else if (letter === 'V' || letter === 'A') {
      const h = letter === 'V' ? 0.45 : -0.45
      for (const side of [-1, 1]) strip(side * 0.246, side * 0.016, h, -h, 0.127)
      if (letter === 'A') bar(-0.132, -0.16, 0.16)
    } else if (letter === 'Y') {
      for (const side of [-1, 1]) strip(side * 0.237, 0, 0.45, -0.041, 0.132)
      strip(0, 0, -0.041, -0.45)
    } else if (letter === 'E') {
      bar(0.395, -0.219, 0.262)
      bar(0.013, -0.219, 0.183)
      bar(-0.395, -0.219, 0.262)
    }
  }
}

export function girders(b: Batch, close: Batch, supports: Batch) {
  b.box(0x534f49, 0, slab + 0.115, 0, 2 * (joint - 0.04), 0.23, 2 * girder - 0.103)
  for (let i = -6; i <= 6; i++) {
    const x = (i * bearing) / 6
    crossBeam(b, x, Math.abs(i) === 6)
    for (const side of [-1, 1]) b.box(iron, x, 1.206, side * girder, 0.071, 0.288, 0.064)
    if (i < 6) {
      for (const s of [-1, 1]) {
        b.box(0x3a4e4b, x + bearing / 12, slab - 0.205, s * 0.75, bearing / 6 - 0.09, 0.41, 0.138)
        b.box(enamel, x + bearing / 12, slab - 0.417, s * 0.75, bearing / 6 - 0.09, 0.064, 0.332)
      }
    }
  }
  for (const s of [-1, 1]) {
    for (const dir of [-1, 1]) bearingShoe(supports, dir * bearing, s * girder)
    b.box(iron, 0, 1.346, s * girder, 2 * joint, 0.068, 0.076)
    web(b, close, s)
  }
  nameplate(b, close)
}
