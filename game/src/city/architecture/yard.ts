import { elevation } from '../../simulation/streets.ts'
import { Batch, type Point, shade } from '../../world/mesh.ts'
import { signCase } from '../../world/signs.ts'
import type { District } from '../district.ts'
import type { Lettering } from '../lettering.ts'
import { railX, railZ } from '../timetable.ts'
import { bedOffset, beds } from './sites.ts'
import { panel, wash } from './stone.ts'
import { workshopAxis } from './viaduct.ts'

const iron = 0x293d41
const brass = 0xa5815c

function cycle(b: Batch, tint: number) {
  const wheel = (x: number) => {
    const edge = (i: number, r: number): Point => {
      const a = (i * Math.PI) / 10
      return [x + Math.cos(a) * r, 0.348 + Math.sin(a) * r, 0]
    }
    for (let i = 0; i < 20; i++) {
      b.face(0x28272a, edge(i, 0.35), edge(i + 1, 0.35), edge(i + 1, 0.307), edge(i, 0.307))
      if (i % 2) b.face(0x88867a, [x, 0.348, 0], edge(i + 0.113, 0.312), edge(i, 0.312))
    }
  }
  wheel(-0.541)
  wheel(0.541)
  const rear: Point = [-0.541, 0.348, 0],
    crank: Point = [-0.102, 0.307, 0]
  const seat: Point = [-0.209, 0.869, 0],
    bars: Point = [0.399, 0.934, 0]
  for (const [a, c] of [
    [rear, seat],
    [seat, crank],
    [crank, rear],
    [seat, bars],
    [crank, bars],
  ] as const)
    b.pole(tint, a, c, 0.018, 0.018, 4)
  b.pole(iron, [0.541, 0.348, 0], [0.343, 1.074, 0], 0.023, 0.017, 4)
  b.pole(0x726454, [0.343, 1.078, -0.273], [0.343, 1.078, 0.273], 0.022, 0.022, 5)
  b.pole(iron, [-0.102, 0.307, -0.052], [-0.102, 0.307, 0.052], 0.106, 0.106, 9)
  b.box(0x453531, -0.228, 0.906, 0, 0.264, 0.086, 0.143)
}

function racks(city: District, x: number, z: number, y: number, h: number) {
  const b = new Batch()
  for (let i = -2; i <= 2; i++) {
    const u = i * 0.983
    for (const dir of [-1, 1]) {
      b.pole(0x78766b, [u, 0, 0.419 * dir], [u, 0.772, 0.419 * dir], 0.026, 0.026, 6)
      b.pole(0x78766b, [u, 0.772, 0.419 * dir], [u, 0.867, 0.315 * dir], 0.026, 0.026, 6)
    }
    b.pole(0x78766b, [u, 0.867, 0.315], [u, 0.867, -0.315], 0.026, 0.026, 6)
    if (i === 0 || i === -1) continue
    const frame = new Batch()
    cycle(frame, i === 1 ? 0x803627 : 0x455b53)
    city.place(frame, u + 0.101, 0, i * 0.062, Math.PI / 2 + i * 0.054, true, b)
  }
  city.place(b, x, y, z, h, true)
}

export function railwayYard(city: District, signs: Lettering) {
  const y = elevation(railX, railZ) + 0.134
  for (const side of [-1, 1]) {
    const x = railX + side * workshopAxis,
      z = railZ - 3.283
    const b = new Batch(),
      d = new Batch()
    b.box(0x344647, 0, 4.062, -1.392, 13.62, 8.682, 1.774)
    for (let j = -6; j <= 6; j++) {
      const u = j * 0.998
      const height = 3.145 + 5.18 * Math.sqrt(1 - (u / 6.85) ** 2)
      wash(
        b,
        0x233640,
        j % 4 ? 0x43595b : 0xab7847,
        [u - 0.461, 3.065, -0.371],
        [u + 0.461, 3.065, -0.371],
        [u + 0.461, height, -0.371],
        [u - 0.461, height, -0.371],
      )
      d.box(iron, u - 0.492, height / 2, -0.319, 0.071, height, 0.221)
    }
    b.box(iron, 0, 3.051, -0.181, 13.624, 0.242, 0.522)
    for (let k = -1; k <= 1; k++) {
      const tint = k === 0 ? 0x4b625c : 0x62544b
      const u = k * 4.16
      b.box(tint, u, 1.423, -0.218, 3.947, 3.064, 0.262)
      for (let j = 0; j < 11; j++) panel(d, shade(tint, 0.631), u, 0.163 + j * 0.232, -0.074, 3.923, 0.022)
      for (const dir of [-1, 1]) {
        b.box(iron, u + dir * 1.999, 1.421, -0.103, 0.169, 3.124, 0.396)
        b.box(brass, u + dir * 1.999, 0.246, -0.096, 0.241, 0.559, 0.436)
      }
      d.box(0xc28b47, u, 2.735, 0.107, 1.282, 0.083, 0.204)
    }
    for (let j = 0; j < 5; j++) b.box(iron, 0, 4.019 + j * 0.956, -0.243, 13.47, 0.062, 0.116)
    signCase(b, iron, [0, 3.654, 0], [5.51, 0.751, 0.264], [0.079, 0.103])
    signs.sign(side > 0 ? 'ATELIERS' : 'VÉLOS', x, y + 3.654, z - 0.132, Math.PI, 5.51, 0.751, '#2d4140')
    city.place(b, x, y, z, Math.PI)
    city.place(d, x, y, z, Math.PI, true)
    for (const dz of beds) {
      const u = railX + side * bedOffset
      const bed = city.lot(u, railZ + dz)
      bed.box(0x937759, u, y + 0.169, railZ + dz, 4.582, 0.435, 1.444)
      bed.box(0xdac29b, u, y + 0.39, railZ + dz, 4.664, 0.098, 1.578)
      bed.box(0x4a3929, u, y + 0.445, railZ + dz, 4.397, 0.038, 1.347)
    }
  }
  racks(city, 642.384, 183.315, y, Math.PI / 2)
  racks(city, 667.192, 213.56, y, Math.PI / 2)
  racks(city, 658.68, 244.279, y, 0.821)
}
