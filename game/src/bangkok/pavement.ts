import { campaignSeed, stream } from '../simulation/random.ts'
import type { Point } from '../world/mesh.ts'
import { type Fabric, finish as f } from './geometry.ts'
import { palm } from './planting.ts'

const rubber = 0x1b1e2c,
  alloy = 0x9ca5b1,
  canvas = 0x233d66
const coats = [0x28726b, 0x263e65, 0xa45149, 0xeb7741, 0x6064a1, 0x2d3454, 0xd18c7b, 0x322c3c]
const parasols = [0xde3569, 0x167a84, 0xb64446, 0x2e4572, 0xf29936]

export function shopper(b: Fabric, x: number, z: number, rand: () => number, shelter = true) {
  const k = 0.88 + 0.16 * rand()
  const color = coats[Math.floor(rand() * coats.length)] ?? canvas
  const skin = rand() > 0.42 ? 0xc58868 : 0x9e664b
  const h = 0.18
  const dir = rand() > 0.5 ? 1 : -1
  const step = (rand() - 0.5) * 0.394
  const p = (u: number, y: number, v: number): Point => [x + u * k * dir, h + y * k, z + v * k * dir]
  b.use(f.matte)
  for (const s of [-1, 1]) {
    const hip = p(s * 0.102, 0.849, 0),
      knee = p(s * 0.113, 0.474, s * step * 0.55 - 0.05)
    b.pole(0x283041, hip, knee, 0.091, 0.068, 7)
    b.pole(0x252b39, knee, p(0.133 * s, 0.085, s * step), 0.073, 0.043, 7)
    b.orb(0x35384a, p(0.13 * s, 0.071, s * step - 0.048), 0.071, 0.058, 0.13, 6)
    const shoulder = p(s * 0.174, 1.385, -0.011)
    const elbow = p(s * 0.225, 1.105, s * -0.068)
    b.pole(color, shoulder, elbow, 0.077, 0.055, 7)
    const hand = s > 0 && shelter ? p(0.175, 1.239, -0.176) : p(s * 0.196, 0.878, -0.126)
    b.pole(skin, elbow, hand, 0.051, 0.041, 6)
    b.orb(skin, hand, 0.042, 0.062, 0.047, 6)
    if (s < 0 && rand() < 0.55) {
      b.pole(0xbab08c, hand, p(-0.192, 0.735, -0.155), 0.014)
      b.box(0xd28049, x - dir * 0.219, h + 0.642 * k, z - 0.128, 0.203, 0.27, 0.273)
    }
  }
  b.pole(color, p(0, 0.808, 0.01), p(0, 1.404, -0.008), 0.171, 0.201, 10)
  b.orb(color, p(0, 1.369, 0), 0.225, 0.111, 0.169, 8)
  b.pole(skin, p(0, 1.379, 0), p(0, 1.524, -0.021), 0.068, 0.064)
  b.orb(skin, p(0, 1.596, -0.032), 0.106, 0.151, 0.117)
  b.orb(rubber, p(0, 1.654, -0.012), 0.119, 0.116, 0.127)
  if (!shelter) return
  b.use(f.metal).pole(alloy, p(0.18, 1.047, -0.176), p(0.18, 2.104, -0.176), 0.013, 0.009, 5)
  const tint = parasols[Math.floor(rand() * parasols.length)] ?? canvas
  const crown = p(0.18, 2.129, -0.176)
  const rim = (a: number, r: number, y: number) => p(0.18 + Math.cos(a) * r, y, -0.176 + Math.sin(a) * r)
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      next = ((i + 1) * Math.PI) / 5,
      c = i % 2 ? tint : 0xd9cea2
    b.use(f.matte).face(c, crown, rim(a, 0.447, 2.034), rim(next, 0.447, 2.034))
    b.face(c, rim(a, 0.447, 2.034), rim(next, 0.447, 2.034), rim(next, 0.765, 1.822), rim(a, 0.765, 1.822))
    b.face(c, rim(a, 0.765, 1.822), rim(next, 0.765, 1.822), rim((a + next) * 0.5, 0.722, 1.77))
  }
}

function tukTuk(b: Fabric, x: number, z: number) {
  const blue = 0x235285,
    red = 0x9c2021,
    cream = 0xe7d5b6,
    gold = 0xf4af37
  const p = (u: number, y: number, v: number): Point => [x + u, y, z + v]
  const chrome = (a: Point, c: Point, r: number, n = 6) => b.use(f.metal).pole(alloy, a, c, r, r, n)
  function wheel(u: number, v: number, side: number) {
    const y = 0.433
    b.use(f.matte).pole(0x15141a, p(u - 0.09, y, v), p(u + 0.09, y, v), 0.249, 0.249, 18)
    for (const s of [-1, 1]) {
      if (side && s !== side) continue
      chrome(p(u + s * 0.089, y, v), p(u + s * 0.113, y, v), 0.162, 14)
      b.use(f.metal).pole(0x28303a, p(u + s * 0.112, y, v), p(u + s * 0.117, y, v), 0.122, 0.113, 12)
      chrome(p(u + s * 0.115, y, v), p(u + s * 0.139, y, v), 0.074, 12)
      for (let j = 0; j < 5; j++) {
        const a = (tau * j) / 5
        b.use(f.metal).box(
          0x957a5a,
          x + u + s * 0.139,
          y + 0.051 * Math.sin(a),
          z + v + 0.051 * Math.cos(a),
          0.018,
          0.017,
          0.017,
        )
      }
      for (let j = 0; j < 10; j++) {
        const a = 0.31 + j * 0.25,
          ap = a + 0.25
        const reach = side ? 0.137 : 0.118
        const lip = (a: number, l: number) => p(u + s * l, y + 0.288 * Math.sin(a), v + 0.29 * Math.cos(a))
        b.use(f.metal).face(blue, lip(a, reach), lip(ap, reach), lip(ap, -reach), lip(a, -reach))
        chrome(lip(a, reach), lip(ap, reach), 0.012, 4)
      }
    }
  }
  const tau = Math.PI * 2
  wheel(0, -1.132, 0)
  for (const s of [-1, 1]) {
    wheel(s * 0.552, 0.756, s)
    chrome(p(s * 0.12, 0.413, -1.132), p(s * 0.111, 1.08, -0.953), 0.028, 9)
    b.use(f.metal).box(blue, x + s * 0.544, 0.755, z + 0.566, 0.098, 0.254, 1.318)
    b.box(gold, x + s * 0.594, 0.833, z + 0.567, 0.01, 0.025, 1.307)
    b.box(red, x + s * 0.595, 0.8, z + 0.562, 0.012, 0.017, 1.293)
    b.box(0x4f5355, x + s * 0.529, 0.362, z - 0.329, 0.243, 0.097, 0.625)
    chrome(p(s * 0.618, 0.366, -0.709), p(s * 0.618, 0.366, 0.022), 0.023)
    for (const v of [-0.034, 1.174]) {
      chrome(p(s * 0.57, 0.568, v), p(s * 0.57, 1.834, v), 0.021)
      b.use(f.metal).box(0x2a292c, x + s * 0.573, 0.804, z + v, 0.07, 0.057, 0.086)
    }
    for (let j = 0; j < 3; j++)
      chrome(p(s * 0.581, 0.929 + j * 0.099, -0.022), p(s * 0.581, 0.929 + j * 0.099, 1.156), 0.013)
    chrome(p(s * 0.57, 1.133, -0.864), p(s * 0.596, 1.803, -0.718), 0.029)
    chrome(p(s * 0.535, 1.046, -0.032), p(s * 0.535, 1.046, -0.293), 0.022)
    b.use(f.metal).box(blue, x + s * 0.423, 0.795, z - 0.898, 0.135, 0.589, 0.248, 0, 1.21)
    b.use(f.metal).box(gold, x + s * 0.432, 1.117, z - 0.93, 0.132, 0.066, 0.176)
    b.use(f.matte).box(red, x + s * 0.432, 0.711, z - 0.756, 0.095, 0.33, 0.041)
    b.use(f.metal).pole(alloy, p(s * 0.415, 1.047, -0.859), p(s * 0.415, 1.047, -1.118), 0.076, 0.069, 10)
    b.use(f.glass).pole(0xd0c3a1, p(s * 0.415, 1.047, -1.117), p(s * 0.415, 1.047, -1.13), 0.056, 0.054, 10)
    chrome(p(s * 0.334, 1.114, -0.944), p(s * 0.595, 1.383, -0.977), 0.013)
    b.use(f.metal).orb(0x272d35, p(s * 0.612, 1.386, -0.985), 0.068, 0.068, 0.024)
    b.use(f.canvas).box(0x342f31, x + s * 0.099, 0.563, z - 0.217, 0.297, 0.261, 0.437)
    chrome(p(s * 0.37, 0.613, 1.165), p(s * 0.37, 0.613, 1.285), 0.087, 11)
    b.use(f.tube).pole(0x9e130e, p(s * 0.37, 0.613, 1.292), p(s * 0.37, 0.613, 1.307), 0.059, 0.061, 10)
    b.use(f.metal).box(0xa6a7ab, x + s * 0.533, 0.521, z + 0.356, 0.046, 0.069, 1.726)
  }
  b.use(f.metal).box(0x3c4653, x, 0.48, z + 0.127, 1.124, 0.071, 2.139)
  b.box(blue, x, 0.844, z - 0.962, 0.849, 0.542, 0.147)
  b.box(0xffaf3c, x, 1.155, z - 0.944, 1.01, 0.167, 0.119)
  b.use(f.glass).face(
    0x6a8c94,
    p(-0.49, 1.201, -0.972),
    p(0.49, 1.201, -0.972),
    p(0.583, 1.769, -0.802),
    p(-0.583, 1.769, -0.802),
  )
  chrome(p(0, 1.019, -0.929), p(0, 1.019, -1.166), 0.136, 12)
  b.use(f.lamp).pole(0xfaa75b, p(0, 1.02, -1.166), p(0, 1.02, -1.176), 0.104, 0.092, 14)
  b.use(f.metal).box(blue, x, 0.669, z + 1.191, 1.132, 0.255, 0.098)
  b.box(0xffae33, x, 0.657, z + 1.245, 0.315, 0.14, 0.012)
  chrome(p(-0.635, 0.469, 1.252), p(0.635, 0.469, 1.252), 0.049, 8)
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) * 0.146
    b.use(f.canvas).box(i % 2 ? red : cream, x + u, 0.854, z + 0.811, 0.147, 0.106, 0.551)
    b.box(i % 2 ? red : cream, x + u, 1.035, z + 1.059, 0.148, 0.36, 0.158, 0, 0.92)
  }
  b.use(f.matte).box(0x291e20, x, 0.781, z - 0.2, 0.636, 0.127, 0.438)
  b.box(0x383949, x, 1.035, z + 0.013, 0.623, 0.454, 0.131)
  b.use(f.metal).box(0x273340, x, 0.971, z + 1.144, 1.064, 0.348, 0.039)
  for (let i = 0; i < 4; i++)
    chrome(p(-0.56, 0.874 + i * 0.084, 1.174), p(0.56, 0.874 + i * 0.084, 1.174), 0.009)
  chrome(p(-0.328, 1.083, -0.629), p(0.328, 1.083, -0.629), 0.016)
  chrome(p(0, 0.761, -0.928), p(0, 1.083, -0.629), 0.026)
  function top(j: number, v: number): Point {
    const t = j / 12 - 0.5
    return p(t * 1.381, 1.808 + 0.232 * Math.sqrt(Math.max(0, 1 - 4 * t * t)) - 0.043 * v * v, v)
  }
  for (let j = 0; j < 12; j++) {
    const shade = j % 5 === 1 ? 0x303443 : 0x252731
    for (const v of [-1, -0.421, 0.163, 0.747]) {
      b.use(f.canvas).face(shade, top(j, v), top(j + 1, v), top(j + 1, v + 0.584), top(j, v + 0.584))
      if (v < -0.96 || v > 0.64) chrome(top(j, v < 0 ? -1 : 1.33), top(j + 1, v < 0 ? -1 : 1.33), 0.012, 4)
    }
  }
  b.use(f.tube).box(0xffd76d, x, 2.031, z - 0.825, 0.312, 0.104, 0.11, 0, 0.88)
  for (const s of [-1, 1]) b.use(f.tube).box(0x59d6ea, x + s * 0.576, 1.809, z + 0.047, 0.028, 0.029, 2.117)
}

export function pavement(b: Fabric, index: number) {
  const rand = stream(campaignSeed, `kerb ${index}`)
  if (index % 3 === 0) tukTuk(b, -13.65, 19)
  if (index % 4 !== 2) {
    palm(b, -14.141, -25.5 + rand() * 2, `palm A${index}`)
    if (index % 2 === 1) palm(b, -14.32, 12.328, `palm B${index}`, true)
  }
  for (const j of [-3, -1, 0, 1, 3, 4]) {
    if (rand() > 0.74) continue
    const z = j * 6 + 2.2
    shopper(b, -14.48 + rand() * 0.45, z, rand)
    if (rand() < 0.4) shopper(b, -15.31, z - 1.36, rand, false)
  }
}
