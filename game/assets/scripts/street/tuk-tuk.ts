import { Fabric, finish as f } from '../../../src/bangkok/geometry.ts'
import type { Point } from '../../../src/world/mesh.ts'

const alloy = 0x9ca5b1
export function tukTuk() {
  const b = new Fabric()
  const x = 0,
    z = 0
  const blue = 0x235285,
    red = 0x9c2021,
    cream = 0xe7d5b6,
    gold = 0xf4af37
  const p = (u: number, y: number, v: number): Point => [x + u, y, z + v]
  const chrome = (a: Point, c: Point, r: number, n = 4) => b.use(f.metal).openPole(alloy, a, c, r, r, n)
  function wheel(u: number, v: number, side: number) {
    const y = 0.433
    b.use(f.matte).pole(0x15141a, p(u - 0.09, y, v), p(u + 0.09, y, v), 0.249, 0.249, 10)
    for (const s of [-1, 1]) {
      if (side && s !== side) continue
      b.use(f.metal).pole(alloy, p(u + s * 0.089, y, v), p(u + s * 0.113, y, v), 0.162, 0.162, 8)
      b.use(f.metal).pole(0x28303a, p(u + s * 0.112, y, v), p(u + s * 0.135, y, v), 0.095, 0.08, 6)
      for (let j = 0; j < 6; j++) {
        const a = 0.31 + j * 0.417,
          ap = a + 0.417
        const reach = side ? 0.137 : 0.118
        const lip = (a: number, l: number) => p(u + s * l, y + 0.288 * Math.sin(a), v + 0.29 * Math.cos(a))
        b.use(f.metal).face(blue, lip(a, reach), lip(ap, reach), lip(ap, -reach), lip(a, -reach))
      }
    }
  }
  wheel(0, -1.132, 0)
  for (const s of [-1, 1]) {
    wheel(s * 0.552, 0.756, s)
    chrome(p(s * 0.12, 0.413, -1.132), p(s * 0.111, 1.08, -0.953), 0.028, 5)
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
    b.use(f.metal).pole(alloy, p(s * 0.415, 1.047, -0.859), p(s * 0.415, 1.047, -1.118), 0.076, 0.069, 7)
    b.use(f.glass).pole(0xd0c3a1, p(s * 0.415, 1.047, -1.117), p(s * 0.415, 1.047, -1.13), 0.056, 0.054, 7)
    chrome(p(s * 0.334, 1.114, -0.944), p(s * 0.595, 1.383, -0.977), 0.013)
    b.use(f.metal).box(0x272d35, x + s * 0.612, 1.386, z - 0.985, 0.12, 0.12, 0.04)
    b.use(f.canvas).box(0x342f31, x + s * 0.099, 0.563, z - 0.217, 0.297, 0.261, 0.437)
    b.use(f.metal).pole(alloy, p(s * 0.37, 0.613, 1.165), p(s * 0.37, 0.613, 1.285), 0.087, 0.087, 7)
    b.use(f.tube).pole(0x9e130e, p(s * 0.37, 0.613, 1.292), p(s * 0.37, 0.613, 1.307), 0.059, 0.061, 7)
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
  b.use(f.metal).pole(alloy, p(0, 1.019, -0.929), p(0, 1.019, -1.166), 0.136, 0.136, 8)
  b.use(f.lamp).pole(0xfaa75b, p(0, 1.02, -1.166), p(0, 1.02, -1.176), 0.104, 0.092, 8)
  b.use(f.metal).box(blue, x, 0.669, z + 1.191, 1.132, 0.255, 0.098)
  b.box(0xffae33, x, 0.657, z + 1.245, 0.315, 0.14, 0.012)
  chrome(p(-0.635, 0.469, 1.252), p(0.635, 0.469, 1.252), 0.049, 6)
  for (let i = 0; i < 5; i++) {
    const u = (i - 2) * 0.205
    b.use(f.canvas).box(i % 2 ? red : cream, x + u, 0.854, z + 0.811, 0.206, 0.106, 0.551)
    b.box(i % 2 ? red : cream, x + u, 1.035, z + 1.059, 0.207, 0.36, 0.158, 0, 0.92)
  }
  b.use(f.matte).box(0x291e20, x, 0.781, z - 0.2, 0.636, 0.127, 0.438)
  b.box(0x383949, x, 1.035, z + 0.013, 0.623, 0.454, 0.131)
  b.use(f.metal).box(0x273340, x, 0.971, z + 1.144, 1.064, 0.348, 0.039)
  for (let i = 0; i < 3; i++)
    chrome(p(-0.56, 0.874 + i * 0.126, 1.174), p(0.56, 0.874 + i * 0.126, 1.174), 0.009)
  chrome(p(-0.328, 1.083, -0.629), p(0.328, 1.083, -0.629), 0.016)
  chrome(p(0, 0.761, -0.928), p(0, 1.083, -0.629), 0.026)
  function top(j: number, v: number): Point {
    const t = j / 8 - 0.5
    return p(t * 1.381, 1.808 + 0.232 * Math.sqrt(Math.max(0, 1 - 4 * t * t)) - 0.043 * v * v, v)
  }
  for (let j = 0; j < 8; j++) {
    const shade = j % 4 === 1 ? 0x303443 : 0x252731
    for (const v of [-1, 0.165]) {
      b.use(f.canvas).face(shade, top(j, v), top(j + 1, v), top(j + 1, v + 1.165), top(j, v + 1.165))
    }
  }
  b.use(f.tube).box(0xffd76d, x, 2.031, z - 0.825, 0.312, 0.104, 0.11, 0, 0.88)
  for (const s of [-1, 1]) b.use(f.tube).box(0x59d6ea, x + s * 0.576, 1.809, z + 0.047, 0.028, 0.029, 2.117)
  return b
}
