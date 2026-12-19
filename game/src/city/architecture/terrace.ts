import { speedrunSeed, stream } from '../../simulation/random.ts'
import { avenue, elevation, pointAt } from '../../simulation/streets.ts'
import { Batch, type Point, shade } from '../../world/mesh.ts'
import { signCase } from '../../world/signs.ts'
import { roof } from '../blocks.ts'
import { type District, spire } from '../district.ts'
import type { Lettering } from '../lettering.ts'
import { frontage } from './frontage.ts'
import { hotel, lindens } from './sites.ts'
import { panel, wash } from './stone.ts'
import { dormer, sideWall, windowBay } from './windows.ts'

const wall = 0xe6c79e,
  frame = 0xf0dbb7,
  shadow = 0xab896b
const brass = 0xb48a54,
  iron = 0x384343,
  slate = 0x4c5362
const top = 14.54

function bayWindow(city: District, b: Batch) {
  const facets = 11
  const r = 4.65,
    angle = Math.PI / facets
  const half = r * Math.tan(angle / 2)
  for (let i = 0; i < facets; i++) {
    const h = (i - 5) * angle
    const q = new Batch()
    q.box(wall, 0, top / 2 - 0.653, -0.371, half * 2, top + 1.306, 0.195)
    for (let j = 0; j < 4; j++) {
      const y = j ? 4.762 + (j - 1) * 3.36 : 0.273
      const head = j ? y + 2.43 : 3.132
      const color = j === 2 && i === 6 ? 0xf2bb6c : 0x2a434e
      wash(
        q,
        shade(color, 0.76),
        color,
        [-half, y, -0.158],
        [half, y, -0.158],
        [half, head, -0.158],
        [-half, head, -0.158],
      )
      q.box(j ? frame : iron, half, (head + y) / 2, -0.024, j ? 0.213 : 0.125, head - y, 0.343)
      q.box(j ? wall : iron, 0, head - 0.641, -0.091, 2 * half, 0.063, 0.108)
      q.box(j ? frame : iron, 0, y - 0.061, 0, half * 2 + 0.063, 0.137, 0.411)
      q.box(j ? shadow : brass, 0, head + 0.056, 0, half * 2 + 0.049, 0.12, 0.307)
      if (j === 0) continue
      q.box(wall, 0, head + 0.453, -0.04, half * 2 + 0.023, 0.697, 0.288)
      panel(q, shadow, 0, head + 0.438, 0.114, 1.074, 0.406)
      panel(q, frame, 0, head + 0.438, 0.125, 1.013, 0.334)
    }
    q.box(iron, 0, 3.601, 0, half * 2 + 0.04, 0.794, 0.335)
    q.box(frame, 0, 4.289, 0.147, half * 2 + 0.16, 0.557, 0.667)
    q.box(brass, 0, 3.205, 0.159, half * 2 + 0.171, 0.046, 0.364)
    q.box(frame, 0, top, 0.083, half * 2 + 0.158, 0.391, 0.647)
    city.place(q, -r * Math.sin(h), 0, r * Math.cos(h), h, false, b)
  }
  spire(b, slate, 0, top + 0.164, 0, 5.056, 1.84, 3.594, 22)
  spire(b, 0x383c45, 0, top + 2.004, 0, 3.63, 0.22, 3.656, 22)
  spire(b, 0x537a70, 0, top + 2.223, 0, 3.64, 1.04, 2.835, 22)
  spire(b, 0x648579, 0, top + 3.263, 0, 2.835, 0.874, 0.507, 22)
  spire(b, brass, 0, top + 4.112, 0, 0.179, 1.683, 0.071, 8)
  for (const dir of [-1, 1]) {
    b.box(iron, dir * 0.602, 1.59, 4.739, 1.192, 3.159, 0.193)
    panel(b, 0x263e48, dir * 0.602, 1.784, 4.841, 1.019, 2.298)
    b.box(brass, dir * 0.154, 1.353, 4.913, 0.068, 0.718, 0.129)
  }
  b.box(iron, 0, 3.126, 4.641, 5.376, 0.184, 3.652)
  b.box(brass, 0, 3.023, 6.401, 5.331, 0.052, 0.122)
  signCase(b, iron, [0, 3.607, 6.257], [4.862, 0.614, 0.195], [0.163, 0.081])
  for (const side of [-1, 1])
    b.pole(iron, [side * 2.47, 3.99, 3.96], [side * 2.47, 3.197, 6.31], 0.046, 0.046, 5)
}

function terraceTable(b: Batch, x: number, z: number) {
  spire(b, iron, x, 0.026, z, 0.281, 0.086, 0.092, 9)
  spire(b, iron, x, 0.111, z, 0.063, 0.654, 0.058, 6)
  spire(b, 0xbfa882, x, 0.745, z, 0.49, 0.061, 0.491, 12)
  for (const s of [-1, 1]) {
    const c = z + 0.856 * s
    for (const k of [-1, 1]) {
      const u = x + k * 0.216
      b.pole(iron, [u, 0.01, c - s * 0.246], [u, 0.843, c + s * 0.302], 0.022, 0.016, 4)
      b.pole(iron, [u, 0.01, c + s * 0.237], [u, 0.462, c - s * 0.119], 0.022, 0.022, 4)
    }
    b.box(0x865036, x, 0.467, c, 0.488, 0.052, 0.498)
    for (const h of [0.723, 0.821]) b.box(0x9b6946, x, h, c + s * (h - 0.541), 0.49, 0.071, 0.051)
  }
}

export function corner(city: District, signs: Lettering) {
  const { x, z, h, width, depth } = hotel
  const y = elevation(x, z) + 0.136
  const rng = stream(speedrunSeed, 'Café · Bonnevoie')
  const b = new Batch(),
    d = new Batch()
  b.box(wall, 0, top / 2 - 1.36, -(depth + 1.411) / 2, width, top + 2.72, depth - 1.411)
  b.box(frame, 0, top - 0.121, -depth / 2, width + 0.473, 0.328, depth + 0.837)
  b.box(shadow, 0, 4.233, -depth / 2, width + 0.288, 0.386, depth + 0.694)
  roof(b, width, top, depth, 3.885, slate)
  for (const dir of [-1, 1]) {
    const wing = new Batch(),
      fine = new Batch()
    frontage(wing, fine, 11.57, 4, true, frame, 9, 0x394843)
    wing.box(iron, 0, 3.728, 0.116, 11.57, 0.633, 0.288)
    for (let j = 0; j < 4; j++) {
      const u = ((j - 1.5) * 11.57) / 4
      for (let i = 0; i < 3; i++)
        windowBay(wing, fine, u, 6.097 + i * 3.36, 11.57 / 4, wall, frame, 4, j, 4, i, rng)
      if (j % 2 === 0) dormer(wing, fine, u, top, frame, slate)
    }
    city.place(wing, dir * 10.214, 0, 0, 0, false, b)
    city.place(fine, dir * 10.214, 0, 0, 0, true, d)
    b.box(0xc3a17b, dir * 15.814, 7.156, -0.649, 0.628, 14.418, 1.914)
    sideWall(b, d, dir, width, depth, 3, frame, 2)
    for (let i = 0; i < 4; i++) {
      const u = dir * (4.013 + 2.627 * i)
      terraceTable(d, u, 4.961 + 2.086 * ((i + 1) % 2))
    }
  }
  bayWindow(city, b)
  city.place(b, x, y, z, h)
  city.place(d, x, y, z, h, true)
  const mirror = new Batch()
  mirror.box(wall, 0, top / 2, -depth / 2, width, top, depth)
  spire(mirror, frame, 0, 0, 0, 4.65, top, 4.65, 12)
  roof(mirror, width, top, depth, 3.885, slate)
  city.reflect(mirror, x, y, z, h)
  signs.sign(
    'Café de la Ville',
    x - Math.sin(h) * 6.3545,
    y + 3.607,
    z + Math.cos(h) * 6.3545,
    h,
    4.862,
    0.614,
    '#183338',
  )
}

export function treeWells(city: District) {
  for (const [s, offset] of lindens) {
    const p = pointAt(avenue, s, offset)
    const y = elevation(p.x, p.z) + 0.134
    const b = city.lot(p.x, p.z)
    const radius = 1.693
    spire(b, 0x907660, p.x, y - 0.886, p.z, radius - 0.065, 1.282, radius - 0.125, 16)
    spire(b, 0x483a2d, p.x, y + 0.396, p.z, radius - 0.19, 0.033, radius - 0.19, 16)
    for (let j = 0; j < 16; j++) {
      const a = (Math.PI * j) / 8
      const u = (i: number, r: number, h: number): Point => [
        p.x + r * Math.sin(a + i),
        y + h,
        p.z + r * Math.cos(a + i),
      ]
      b.face(
        shade(frame, 0.946 + 0.052 * Math.sin(17 * j)),
        u(0, radius, 0.461),
        u(0.39, radius, 0.461),
        u(0.39, 1.262, 0.461),
        u(0, 1.262, 0.461),
      )
      b.face(
        0xc5ac86,
        u(0, radius, 0.348),
        u(0.39, radius, 0.348),
        u(0.39, radius, 0.461),
        u(0, radius, 0.461),
      )
    }
  }
}
