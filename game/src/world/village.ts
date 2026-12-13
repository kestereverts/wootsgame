import type { Application } from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { elevation, farmBuildings, lane } from './layout.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, type Point, type Site, shade } from './mesh.ts'

function house(
  b: Batch,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  c: number,
  roof: number,
  barn = false,
) {
  const y = elevation(x, z),
    eave = y + h,
    peak = eave + w * 0.36
  const stone = 0xb39c82,
    trim = 0xffebc3,
    door = roof === 0x535363 ? 0x764535 : 0x426466
  b.box(stone, x, y - 0.75, z, w + 0.14, 2.4, d + 0.13)
  b.box(trim, x, eave - 0.27, z, w + 0.15, 0.18, d + 0.15)
  b.box(0x513f36, x, peak + 0.26, z, 0.24, 0.21, d + 1.06)
  b.box(c, x, y + h / 2 - 2, z, w, h + 4, d)
  const left = x - w / 2,
    right = x + w / 2
  for (const s of [-1, 1]) {
    const end = z + (s * d) / 2
    const side = x + s * (w / 2 + 0.39)
    const span = d / 2 + 0.47
    const top: Point = [x, peak, end],
      a: Point = [left, eave, end],
      v: Point = [right, eave, end]
    if (s > 0) b.face(c, a, v, top)
    else b.face(c, v, a, top)
    const ridge: Point = [x, peak + 0.24, z + span * s],
      ridge2: Point = [x, peak + 0.24, z - span * s]
    b.face(roof, [side, eave, z + span * s], [side, eave, z - span * s], ridge2, ridge)
    b.box(0x554036, side, eave - 0.07, z, 0.17, 0.22, d + 1)
    b.pole(0x654332, [side, eave, z + span * s], ridge, 0.125, 0.125, 4)
    b.pole(0x654332, [x - s * (w / 2 + 0.39), eave, z + span * s], ridge, 0.125, 0.125, 4)
    if (barn) {
      for (const j of [-1, 1]) {
        const a = x + j * 1.16
        for (const k of [-1, 1])
          b.pole(
            0xe6be83,
            [a + k * 1.06, y + 0.06, end + s * 0.26],
            [a - k * 1.06, y + 3.81, end + s * 0.26],
            0.09,
            0.09,
            4,
          )
        for (const k of [-1, 0, 1])
          b.box(0x905837, x + j * (4.4 + k * 0.86), y + 3.16, end + 0.06 * s, 0.16, 6.42, 0.15)
      }
      b.box(0x76412a, x, eave, end + s * 0.07, w, 0.26, 0.23)
      b.box(0x714027, x, eave + 1.9, end + s * 0.07, 0.23, 3.8, 0.22)
      for (let j = 0; j < 21; j++)
        b.box(0x985434, side - 0.36 * s, y + h * 0.42, z + (j - 10) * 0.96, 0.14, h * 1.1, 0.12)

      b.box(0x48291e, x, y + 1.85, end + s * 0.04, 4.7, 4.18, 0.15)
      for (const j of [-1, 1]) b.box(0x925332, x + j * 1.18, y + 1.86, end + s * 0.15, 2.24, 4.03, 0.15)
      b.box(0x342b29, x, eave + 0.72, end + s * 0.035, 1.25, 1.19, 0.1)
    } else {
      for (let i = -1; i <= 1; i++)
        for (let j = 1; j <= 2; j++) {
          if (i === 0 && j === 1) {
            b.box(trim, x, y + 0.91, end + 0.12 * s, 1.9, 3.45, 0.3)
            b.box(door, x, y + 0.82, end + 0.28 * s, 1.52, 3.3, 0.16)
            b.box(0x332d29, x, y + 2.06, end + 0.38 * s, 1.11, 0.47, 0.09)
            continue
          }
          const fy = y + j * h * 0.4 - 0.48
          b.box(trim, x + i * w * 0.31, fy - 0.91, end + 0.13 * s, 1.64, 0.15, 0.4)
          b.box(trim, x + i * w * 0.31, fy + 0.14, end + 0.21 * s, 1.1, 0.08, 0.04)
          for (const k of [-1, 1])
            b.box(door, x + i * w * 0.31 + 0.88 * k, fy, end + 0.14 * s, 0.45, 1.7, 0.11)
          b.box(0xf4dfb9, x + i * w * 0.31, fy, end + 0.055 * s, 1.34, 1.85, 0.13)
          b.box(0x384554, x + i * w * 0.31, fy, end + 0.13 * s, 1.06, 1.61, 0.12)
          b.box(0xe4cba3, x + i * w * 0.31, fy, end + 0.2 * s, 0.062, 1.61, 0.05)
        }
    }
    for (let i = -2; i <= 2; i++) {
      const wz = z + i * d * 0.18
      b.box(trim, x + s * (w / 2 + 0.056), eave - 1.6, wz, 0.14, 1.68, 1.24)
      b.box(0x354151, x + s * (w / 2 + 0.145), eave - 1.6, wz, 0.08, 1.35, 0.96)
      if (!barn) b.box(door, x + s * (w / 2 + 0.05), y + 1.6, wz, 0.13, 1.74, 1.02)
    }
    if (!barn) {
      b.box(door, x, eave + 1.09, end + 0.065 * s, 1.04, 1.27, 0.14)
      b.box(trim, x, eave + 0.45, end + 0.08 * s, 1.28, 0.14, 0.27)
    }
  }
  b.box(0x9e5e44, x + w * 0.22, peak - 0.25, z - d * 0.29, 0.91, 2.95, 0.82)
  b.box(0xeacdac, x + w * 0.22, peak + 1.2, z - d * 0.29, 1.13, 0.26, 1.08)
}

export function village(app: Application, m: Surfaces, layer: number) {
  parkingBay(app, m)
  const pallets = new Batch()
  const boards = stream(speedrunSeed, 'loading bay')
  for (const [x, z, count] of [
    [-31, -67.6, 6],
    [-32.65, -67.4, 3],
    [-30.91, -68.69, 4],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const dx = x + boards() * 0.1,
        dz = z + boards() * 0.1,
        y = elevation(x, z) + i * 0.163
      const angle = (boards() - 0.5) * 0.117
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const board = (col: number, lx: number, ly: number, lz: number, w: number, h: number, d: number) =>
        pallets.box(col, dx + lx * c - lz * s, y + ly, dz + lz * c + lx * s, w, h, d, angle)
      for (const side of [-0.35, 0, 0.35]) {
        board(0x885735, 0, 0.079, side, 1.16, 0.116, 0.104)
        board(0xa77b49, side * 1.42, 0.015, 0, 0.125, 0.03, 0.87)
      }
      for (let j = -3; j <= 3; j++)
        board(shade(0xc39660, 0.69 + boards() * 0.38), j * 0.174, 0.15, 0, 0.13, 0.026, 0.87)
    }
  }
  draw(app, 'Empty pallets', pallets.mesh(app), m.solid)
  const b = new Batch(),
    farm = new Batch(),
    south = new Batch()
  const rng = stream(speedrunSeed, 'village')
  const x = -8,
    z = -117,
    y = elevation(x, z)
  for (const [x, z, w, d, h, c, roof, barn] of farmBuildings)
    house(z < 0 ? farm : south, x, z, w, d, h, c, roof, barn)
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 11; i++) {
      const a = -115 + i * 21 + 11 * rng(),
        v = -113 - j * 29 + rng() * 12
      if ((a > 36 && a < 82 && j < 2) || Math.hypot(a - x, v - z) < 24 || Math.abs(a - lane(v)) < 10) continue
      house(
        b,
        a,
        v,
        8 + rng() * 4,
        10 + rng() * 5,
        4.6 + rng() * 4.3,
        [0xf3d9ae, 0xe9be94, 0xecdaba, 0xdeaf88][i % 4] ?? 0xffe5b3,
        rng() < 0.6 ? 0x484958 : 0x9d482e,
      )
    }
  house(b, x, z - 13, 12, 20, 10, 0xead6ac, 0x474853)
  const tower = 0xefdcb8
  b.box(tower, x, y + 9.5, z, 6, 21, 6)
  b.box(0xffedc4, x, y + 20, z, 6.75, 0.46, 6.75)
  for (const h of [1, 9, 12.3, 15.95, 19.5]) b.box(0xba9e80, x, y + h, z, 6.35, 0.25, 6.35)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) b.box(0xcbb289, x + i * 2.92, y + 9.7, z + j * 2.92, 0.49, 20, 0.49)
  b.box(0xa58c6e, x, y + 2.1, z + 3.02, 3.26, 5.5, 0.44)
  b.box(0x53352b, x, y + 1.9, z + 3.3, 2.68, 5.1, 0.18)
  b.box(0x281e1b, x, y + 2.05, z + 3.42, 0.08, 4.7, 0.09)
  b.pole(0x806855, [x, y + 7, z + 3], [x, y + 7, z + 3.15], 1.13, 1.13, 12)
  b.pole(0x3b4147, [x, y + 7, z + 3.15], [x, y + 7, z + 3.25], 0.89, 0.89, 12)

  b.box(0x383c47, x, y + 22, z, 7, 4, 7, 0.0, 0.46)
  b.pole(0x303743, [x, y + 24, z], [x, y + 34.8, z], 2.42, 0.09, 8)
  b.box(0x373328, x, y + 35.5, z, 0.15, 2.9, 0.15)
  b.box(0x373328, x, y + 36, z, 1.6, 0.15, 0.15)
  for (const s of [-1, 1]) {
    b.pole(0x3c3830, [x, y + 14.2, z + s * 3], [x, y + 14.2, z + s * 3.08], 1.27, 1.27, 18)
    b.pole(0xfbeac8, [x, y + 14.2, z + s * 3.08], [x, y + 14.2, z + s * 3.16], 1.08, 1.08, 18)
    b.box(0x372f27, x, y + 14.57, z + s * 3.2, 0.11, 0.84, 0.09)
    b.box(0x372f27, x + 0.31, y + 14.2, z + s * 3.2, 0.7, 0.1, 0.09)
    for (const a of [-1, 0, 1]) {
      for (let j = -2; j < 3; j++)
        b.box(0x927c62, x + a * 1.36, y + 17.9 + j * 0.35, z + s * 3.1, 0.77, 0.08, 0.09)
      b.box(0x3b342a, x + a * 1.36, y + 17.9, z + s * 3, 0.74, 2.1, 0.1)
      b.box(0x3b342a, x + s * 3, y + 17.9, z + a * 1.36, 0.1, 2.1, 0.74)
    }
  }
  const town = draw(app, 'Village and church', b.mesh(app), m.stone, false)
  if (town.render) town.render.layers = [layer]
  draw(app, 'The farm', farm.mesh(app), m.stone)
  draw(app, 'Hill barns', south.mesh(app), m.stone)
  const bale = new Batch()
  const n = 28
  for (const [row, x] of [-0.838, -0.796, -0.74, 0.743, 0.79, 0.836].entries())
    for (let j = 0; j < n; j++) {
      const a = (2 * Math.PI * j) / n
      const radius =
        (Math.abs(x) > 0.83 ? 0.852 : 0.926) + 0.02 * Math.sin(5 * a + 2 * x) + 0.018 * Math.cos(8 * a + x)
      const v = bale.point(
        [x, radius * Math.cos(a), radius * Math.sin(a)],
        shade(0xf1c673, 0.9 + 0.14 * rng()),
      )
      if (row) {
        const k = row * n + ((j + 1) % n)
        bale.indices.push(v - n, k - n, v, k - n, k, v)
      }
    }
  for (const sign of [-1, 1]) {
    const cap = bale.point([sign * 0.831, 0, 0], 0xb58a4c)
    const base = sign < 0 ? 0 : 5 * n
    for (let i = 0; i < n; i++) {
      const a = base + i,
        b = base + ((i + 1) % n)
      if (sign < 0) bale.indices.push(cap, b, a)
      else bale.indices.push(cap, a, b)
    }
  }
  for (const delta of [-0.48, 0.46])
    bale.pole(0x9e8652, [delta - 0.014, 0, 0], [delta + 0.014, 0, 0], 0.952, 0.952, 24)
  const sites: Site[] = []
  for (let i = 0; i < 52; i++) {
    const a = 55 + rng() * 43,
      v = 44 - rng() * 78
    if (sites.some(([x, , z]) => Math.hypot(a - x, v - z) < 2.65) || Math.abs(a - lane(v)) < 5) continue
    sites.push([a, elevation(a, v) + 0.85, v, 1, 1, rng() * Math.PI])
  }
  const bales = draw(app, 'Round bales', bale.mesh(app), m.bales, true, sites)
  if (bales.render) bales.render.layers = [layer]
}

function parkingBay(app: Application, m: Surfaces) {
  const b = new Batch()
  const x = -35,
    z = -71
  const y = elevation(x, z) + 0.175
  b.box(0x877862, x, y - 0.22, z, 6, 0.45, 6.6)
  for (const s of [-1, 1]) {
    b.box(0xe4d8b8, x + 2.25 * s, y + 0.025, z, 0.115, 0.025, 5.78)
    b.box(0xe4d8b8, x, y + 0.025, z + 2.89 * s, 4.59, 0.025, 0.115)
  }
  const rings = [
    [0, 0.16, 0xe5bd8d],
    [0.39, 0.52, 0xffedde],
    [0.78, 1.14, 0xffefcb],
    [1.32, 1.57, 0xffefdd],
    [1.84, 1.59, 0xe6a8bb],
    [2.29, 1.29, 0xac416e],
    [2.54, 0.71, 0x972d63],
    [2.51, 0.13, 0x7d1a42],
  ] as const
  const base = b.p.length / 3
  for (const [j, [height, radius, c]] of rings.entries())
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      b.point(
        [x + radius * Math.sin(a), y + height, z + radius * Math.cos(a)],
        shade(c, 0.97 + 0.03 * Math.sin(a * 7)),
      )
      if (!j) continue
      const n = base + j * 24 + i,
        k = base + j * 24 + ((i + 1) % 24)
      b.indices.push(n - 24, k - 24, n, k - 24, k, n)
    }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      dx = Math.sin(a),
      dz = Math.cos(a)
    const start: Point = [x, y + 2.41, z]
    const tip: Point = [x + dx * 1.29, y + 2.96 + (i % 3) * 0.51, z + dz * 1.29]
    b.pole(0x708735, start, tip, 0.074, 0.022, 6)
    for (const s of [-1, 1]) {
      const mid: Point = [x + 0.74 * dx + 0.39 * s * dz, tip[1] - 0.12, z + 0.74 * dz - 0.39 * s * dx]
      b.face(0x658130, start, mid, tip)
      b.face(0x395d27, tip, mid, start)
    }
  }
  draw(app, 'Reserved parking', b.mesh(app), m.solid)
}
