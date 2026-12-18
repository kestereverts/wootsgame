import { speedrunSeed, stream } from '../simulation/random.ts'
import {
  avenue,
  elevation,
  halfRoad,
  offset,
  pointAt,
  roadDistance,
  roadLength,
  stops,
  streets,
} from '../simulation/streets.ts'
import { Batch, type Point, type Site, shade } from '../world/mesh.ts'
import { depot, terminusDetails } from './depot.ts'
import { type District, spire } from './district.ts'
import type { Lettering } from './lettering.ts'
import { motorcar, van } from './traffic.ts'

const cap = 0xefd4a7,
  iron = 0x282f36

function townhouse(
  city: District,
  x: number,
  z: number,
  base: number,
  w: number,
  h: number,
  tint: number,
  rng: () => number,
) {
  const b = new Batch()
  b.box(tint, 0, h * 0.5 - 2, -6, w, h + 4, 12)
  const slate = shade(0x484656, 0.72 + rng() * 0.55)
  b.box(slate, 0, h + 1.86, -6, w + 0.25, 3.8, 12.41, 0, 0.49)
  b.box(cap, 0, h - 0.23, -6, w + 0.32, 0.284, 12.39)
  for (const sign of [-1, 1]) {
    b.box(0x957457, w * 0.31 * sign, h + 2.81, -5, 0.93, 3.82, 1.34)
    b.box(0x453e43, w * 0.31 * sign, h + 4.619, -5, 1.102, 0.182, 1.498)
    b.box(slate, w * 0.263 * sign, h + 0.813, -0.33, 1.758, 2.01, 2.277)
    b.box(0x1e2b3c, w * 0.263 * sign, h + 0.922, 0.845, 1.127, 1.314, 0.097)
    b.box(cap, w * 0.263 * sign, h + 1.827, 0.668, 1.97, 0.172, 0.603)
    for (let j = 0; j < 4; j++)
      for (let level = 0; level < Math.floor(h / 3); level++) {
        const a = ((j - 1.5) * w) / 4,
          height = h - 1.904 - level * 3.06
        const c = rng() < 0.041 ? 0xffbe68 : 0x263346
        b.face(
          c,
          [a - 0.64, height - 0.932, 0.046],
          [a + 0.64, height - 0.932, 0.046],
          [a + 0.64, height + 0.932, 0.046],
          [a - 0.64, height + 0.932, 0.046],
        )
        b.face(
          c,
          [sign * (w * 0.5 + 0.039), height - 0.932, -6 + a - 0.64],
          [sign * (w * 0.5 + 0.039), height - 0.932, -6 + a + 0.64],
          [sign * (w * 0.5 + 0.039), height + 0.932, -6 + a + 0.64],
          [sign * (w * 0.5 + 0.039), height + 0.932, -6 + a - 0.64],
        )
        if (sign === 1) b.box(cap, a, height - 1.049, 0.06, 1.554, 0.184, 0.333)
      }
  }
  city.place(b, x, base, z, 0.02 + (0.5 - rng()) * 0.12)
}

function ramparts(city: District) {
  const rng = stream(speedrunSeed, 'Casemates')
  const b = new Batch()
  const xs = [-32, -27, -20, -14, -7, 0, 8, 14, 22, 28, 34, 41, 50, 59, 65, 68]
  const zs = [-113, -121, -121, -128, -135, -135, -143, -152, -156, -165, -176, -181, -191, -207, -213, -237]
  for (let i = 1; i < xs.length; i++) {
    const x = xs[i] ?? 0,
      z = zs[i] ?? 0,
      u = xs[i - 1] ?? 0,
      v = zs[i - 1] ?? 0
    const w = Math.hypot(u - x, v - z)
    const h = Math.atan2(z - v, x - u),
      cx = (u + x) * 0.5,
      cz = (v + z) * 0.5
    const height = Math.min(elevation(cx, cz) + 0.78, 11.44)
    b.box(shade(0xb69b77, 0.83 + rng() * 0.28), cx, height - 35, cz, w + 0.69, 70, 2.95, h)
    b.box(cap, cx, height + 0.24, cz, w + 0.804, 0.53, 3.47, h)
    b.box(0x977559, cx, height - 4.1, cz, w + 0.648, 0.46, 3.195, h)
    for (const f of [-0.26, 0.26]) {
      const x0 = cx + w * f * Math.cos(h) - 1.51 * Math.sin(h),
        z0 = cz + w * f * Math.sin(h) + 1.51 * Math.cos(h)
      b.box(0x211e21, x0, height - 2.134, z0, 0.613, 1.107, 0.12, h)
      b.box(0xcaae88, x0, height - 1.518, z0, 0.993, 0.178, 0.166, h)
    }
    if (i % 4 === 0) {
      spire(b, 0x897157, x, -45, z, 5.3, height + 46.1, 4.2, 14)
      spire(b, cap, x, height + 1.1, z, 4.42, 0.528, 4.42, 14)
      spire(b, 0x474554, x, height + 1.628, z, 4.56, 6.83, 0.412, 14)
      spire(b, 0x554331, x, height + 8.45, z, 0.083, 1.663, 0.033)
    } else b.box(0xb99c74, x, height - 22, z, 2.715, 45, 2.85, h)
  }
  city.add('Wenzel · gallery walls', b, city.light.masonry, 680, false, city.detail)
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 6; i++) {
      const x = -20 + i * 13.85,
        z = -141 - i * 12.98 - row * 13.67
      if (roadDistance(x, z) < 25 || roadDistance(x, z - 10) < 18) continue
      townhouse(
        city,
        x,
        z,
        elevation(x, z),
        13 + 2 * rng(),
        8 + Math.floor(rng() * 3.2) * 3,
        pickStone(rng),
        rng,
      )
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = 95 + i * 21,
      z = -294 + rng() * 6
    townhouse(city, x, z, 10.72, 17, 9.34 + rng() * 6.6, pickStone(rng), rng)
  }
  // The far bank drops almost vertically. Carry the promenade and terraces right down into the gorge.
  const cliff = new Batch()
  cliff.box(0x937961, 209, -21.5, -282.9, 258, 64.29, 11.6)
  cliff.box(0xe5c399, 209, 10.77, -282.9, 258, 0.524, 12.25)
  for (let i = 0; i < 25; i++) {
    const x = 85 + 10.19 * i
    cliff.box(0xbb9c77, x, -21.9, -277.16, 1.58, 64.8, 2.07, 0, 0.7)
    cliff.box(0xbfa273, x, 11.32, -277.09, 0.592, 0.97, 0.56)
    cliff.box(cap, x, 11.9, -277.09, 0.744, 0.216, 0.714)
    cliff.box(0x242f3a, x + 5.1, 11.726, -277.09, 10.176, 0.068, 0.106)
    cliff.box(0x232836, x + 5.1, 6.687, -277.04, 1.3, 1.82, 0.15)
    if (i % 3 === 0) cliff.box(0xb99469, x, 9.82, -277.13, 3.8, 0.377, 2.82)
  }
  for (let i = 0; i < 16; i++) {
    const z = -210 + 19.5 * i,
      y = elevation(343, z)
    cliff.box(shade(0x937354, 1 + rng() * 0.139), 335.5, -34 + y, z, 8, 68, 20.1)
    cliff.box(0xe8cda3, 334.91, y + 0.33, z, 7.63, 0.66, 20.07)
    for (const s of [-1, 1]) cliff.box(0xb8a285, 330.994, y - 18, z + s * 6.86, 1.93, 36, 2.12)
  }
  city.add('Promenade · fortified terraces', cliff, city.light.masonry, 680, false)
  for (let i = 0; i < 15; i++) {
    const x = 345 + 13 * rng(),
      z = -205 + i * 18
    townhouse(city, x, z, elevation(x, z), 15.43, 10 + rng() * 11, pickStone(rng), rng)
  }
  for (let i = 0; i < 7; i++)
    townhouse(city, 22 + i * 14, 110 + (i % 2) * 3, 14, 13, 9.3 + 3 * rng(), pickStone(rng), rng)
}
function pickStone(rng: () => number) {
  return [0xe8c69b, 0xd1936a, 0xd5ccab, 0xc0ad8e, 0xefe1bd][Math.floor(rng() * 5)] ?? cap
}

export function stationApron(b: Batch, y: number) {
  // Tuck the slab 20 cm beneath the 3.85 m pavement along the last bend.
  const top = y + 0.1155
  const rim: Point[] = []
  for (const p of avenue) {
    if (p.z < 386 || p.x > 528) continue
    const edge = offset(p, -halfRoad - 3.65)
    if (edge.x >= 511) rim.push([edge.x, top, edge.z])
  }
  const first = rim[0],
    last = rim.at(-1)
  if (!first || !last) throw new Error('Missing station approach')
  const west: Point = [first[0], top, 390.27]
  const east: Point = [701, top, 390.27]
  const end: Point = [701, top, last[2]]
  const stone = 0xb9a894
  b.face(stone, west, ...rim, end, east)
  const base = (p: Point): Point => [p[0], y - 0.47, p[2]]
  b.face(stone, west, base(west), base(first), first)
  b.face(stone, end, base(end), base(east), east)
  b.face(stone, east, base(east), base(west), west)
}

export function stationSquare(city: District, signs: Lettering) {
  const b = new Batch(),
    y = elevation(609, 416)
  b.box(0xc5ac91, 627.46, y - 0.197, 432.12, 137, 0.679, 12.41)
  for (let i = 0; i < 36; i++) {
    const x = 561.27 + 3.791 * i
    b.box(0xa18562, x, y + 0.146, 431.71, 0.077, 0.018, 11.44)
    if (i < 11 || i > 21) {
      b.box(0x736359, x, y + 0.51, 427.43, 0.281, 0.874, 0.281, 0, 0.812)
      b.box(0xe4c6a9, x, y + 0.997, 427.43, 0.344, 0.098, 0.344)
    }
  }
  stationApron(b, y)
  for (let i = 0; i <= 31; i++) {
    const x = 522 + 5.74 * i
    b.box(0x735f4e, x, y + 0.132, 401.38, 0.136, 0.013, 8.925)
    b.box(0x403e39, x, y + 0.573, 404.518, 0.148, 0.966, 0.148)
    b.box(0xe4c979, x, y + 1.062, 404.518, 0.178, 0.055, 0.178)
  }
  for (let j = 0; j < 4; j++) b.box(0x685e52, 610, y + 0.119, 399.1 + j * 1.73, 173, 0.011, 0.094)
  for (const x of [560, 626, 650]) {
    b.box(iron, x, y + 2.036, 400, 3.09, 2.54, 0.314)
    b.box(0xa18659, x, y + 3.379, 400, 3.321, 0.174, 0.67)
    b.box(iron, x, y + 0.602, 400, 0.32, 1.16, 0.313)
    signs.sign('DÉPARTS', x, y + 2.866, 400.174, 0, 2.75, 0.48)
    for (let i = 0; i < 3; i++)
      signs.sign(
        `05:${String(5 + i * 15).padStart(2, '0')}   15   OLD SAWMILL`,
        x,
        y + 2.36 - i * 0.48,
        400.179,
        0,
        2.75,
        0.395,
        '#142028',
        '#ffbc56',
      )
  }
  parking(city, y + 0.15)
  depot(city, signs)
  terminusDetails(city)
  city.add('Gare · forecourt', b, city.light.masonry, 380, true)
}

function furniture(city: District, signs: Lettering) {
  const rng = stream(speedrunSeed, 'Street details')
  const seats: Site[] = [],
    planters: Site[] = [],
    bins: Site[] = []
  for (const path of streets)
    for (let s = 20; s < roadLength(path) - 11; s += 10 + rng() * 4) {
      const k = rng() > 0.5 ? 1 : -1
      const p = pointAt(path, s)
      if ((p.x < 338 && p.x > 87 && p.z < -231) || (p.x < 40 && p.z > -130 && p.z < 74 && k === 1)) continue
      if (stops.some((stop) => Math.hypot(stop.x - p.x, stop.z - p.z) < 20)) continue
      const pos = offset(p, k * (7.367 + rng() * 0.14))
      if (roadDistance(pos.x, pos.z) < 7.04) continue
      const r = rng()
      const dest = r < 0.26 ? seats : r < 0.66 ? planters : bins
      dest.push([pos.x, elevation(pos.x, pos.z) + 0.156, pos.z, 1, 1, -p.h - (k * Math.PI) / 2])
    }
  const seat = new Batch()
  for (const sign of [-1, 1]) {
    seat.box(iron, sign * 0.721, 0.26, 0, 0.083, 0.517, 0.457)
    seat.box(iron, sign * 0.721, 0.711, -0.241, 0.062, 0.64, 0.071)
    seat.box(iron, sign * 0.721, 0.647, 0.025, 0.065, 0.065, 0.534)
  }
  for (let i = 0; i < 5; i++) {
    seat.box(0x92512c, 0, 0.466, i * 0.104 - 0.214, 1.91, 0.068, 0.094)
    seat.box(0xae6a3d, 0, 0.612 + 0.095 * i, -0.232, 1.91, 0.078, 0.057)
  }
  city.instance('Public benches', seat, city.light.masonry, seats, true, city.detail)
  const bin = new Batch()
  spire(bin, 0x354845, 0, 0, 0, 0.267, 0.904, 0.277, 10)
  spire(bin, 0x202929, 0, 0.895, 0, 0.28, 0.112, 0.28, 10)
  spire(bin, 0xd29642, 0, 0.916, 0, 0.284, 0.052, 0.281, 10)
  city.instance('Recycling', bin, city.light.masonry, bins, true, city.detail)
  const garden = new Batch()
  garden.box(0x947963, 0, 0.325, 0, 0.97, 0.65, 0.853, 0, 1.14)
  garden.box(0xc6b494, 0, 0.657, 0, 1.143, 0.085, 1.01)
  for (let i = 0; i < 21; i++) {
    const x = (rng() - 0.5) * 0.913,
      z = (rng() - 0.5) * 0.836
    garden.box(shade(0x426320, 0.9 + rng() * 0.42), x, 0.738, z, 0.23, 0.14 + rng() * 0.38, 0.253, i, 0.66)
    garden.box(i % 2 ? 0xb43b32 : 0xffae80, x, 0.925 + rng() * 0.131, z, 0.13, 0.115, 0.119, i, 0.7)
  }
  city.instance('Rose planters', garden, city.light.masonry, planters, true, city.detail)
  const cafe = city.lot(-16, -32, true)
  for (let i = 0; i < 4; i++) {
    const x = -18.241,
      z = -32 - i * 3.365,
      y = elevation(x, z) + 0.16
    cafe.pole(iron, [x, y, z], [x, y + 0.82, z], 0.05)
    cafe.pole(0xf7dbb2, [x, y + 0.82, z], [x, y + 0.886, z], 0.58, 0.59, 12)
    for (const u of [-1, 1]) {
      cafe.box(0x6b3930, x, y + 0.492, z + u * 0.932, 0.496, 0.065, 0.45)
      cafe.box(0x6b3930, x, y + 0.788, z + u * 1.171, 0.496, 0.573, 0.052)
      for (const v of [-1, 1]) cafe.box(iron, x + v * 0.204, y + 0.229, z + u * 0.943, 0.04, 0.497, 0.381)
      cafe.pole(0xefe1c0, [x, y + 0.886, z + u * 0.273], [x, y + 1.023, z + u * 0.273], 0.054, 0.08, 9)
    }
  }
  cafe.box(0x152e33, -17.1, elevation(-17.1, -43) + 1, -43, 0.9, 1.28, 0.083, 0.333)
  signs.sign('05:00   CAFÉ', -17.127, elevation(-17.1, -43) + 1.17, -42.922, 0.333, 0.85, 0.294, '#183338')
}

export function quarters(city: District, signs: Lettering) {
  ramparts(city)
  stationSquare(city, signs)
  furniture(city, signs)
}

function parking(city: District, y: number) {
  const rows = city.lot(577, 432)
  for (const x of [560.5, 573.5, 586.5, 654.5, 667.5, 680.5]) {
    rows.box(0x736a5e, x, y - 0.107, 431.188, 12.76, 0.231, 5.5)
    for (let j = -2; j < 3; j++) rows.box(0xffefca, x + j * 3.153, y + 0.017, 431.182, 0.087, 0.014, 5.21)
    rows.box(0xffe6bf, x, y + 0.019, 433.749, 12.7, 0.014, 0.079)
  }
  for (const [x, color, kind] of [
    [562.04, 0xcba751, 0],
    [569.164, 0x337389, 1],
    [575.031, 0x7d3937, 0],
    [585.07, 0xe5d6c3, 0],
    [652.962, 0x2d4239, 0],
    [666.11, 0xf8ece1, 1],
    [679.067, 0x31343c, 0],
  ] as const) {
    const car = kind ? van(color) : motorcar(color, false)
    city.place(car, x, y + 0.023, 431.37, Math.sin(x) * 0.082 + (kind ? Math.PI : 0), true)
    rows.box(0x362b26, x, y + 0.027, 431.37, 1.727, 0.015, 3.792)
  }
  const b = new Batch()
  let start = -1
  for (const [height, r, colour] of [
    [0.031, 0.15, 0x684735],
    [0.24, 0.47, 0x987559],
    [0.588, 0.87, 0xefd8ae],
    [1.09, 1.188, 0xf7dfbf],
    [1.447, 1.21, 0xe6a290],
    [1.746, 1.076, 0xa04d6a],
    [1.984, 0.735, 0x872e54],
    [2.109, 0.25, 0x815365],
  ] as const) {
    const base = b.p.length / 3
    for (let i = 0; i < 29; i++) {
      const a = (i / 29) * Math.PI * 2,
        irregular = 1 + 0.016 * Math.cos(a * 7)
      b.point(
        [
          r * Math.cos(a) * irregular,
          height + 0.044 * Math.sin(a * 3) * r,
          r * Math.sin(a) * irregular * 1.25,
        ],
        shade(colour, 0.969 + 0.069 * Math.sin(a * 5)),
      )
      if (start >= 0) {
        const j = (i + 1) % 29
        b.indices.push(start + i, base + i, start + j, base + i, base + j, start + j)
      }
    }
    start = base
  }
  for (let k = 0; k < 9; k++) {
    const a = k * 2.39,
      c = Math.cos(a),
      s = Math.sin(a)
    b.pole(0x658237, [0, 1.978, 0], [c * 0.428, 2.801, s * 0.426], 0.087, 0.047, 6)
    for (let side = -1; side <= 1; side += 2)
      for (let i = 0; i < 6; i++) {
        const leaf = (j: number, w: number): [number, number, number] => {
          const f = j / 6,
            u = 0.374 + f * (0.67 + 0.207 * Math.sin(a)),
            v = w * 0.334 * Math.sin(f * Math.PI)
          return [
            c * u - s * v,
            2.528 + 0.931 * f - 0.418 * f * f + 0.426 * Math.cos(2 * a) * f - 0.233 * Math.abs(v),
            s * u + c * v,
          ]
        }
        b.face(side === 1 ? 0x536d2e : 0x708d3e, leaf(i, 0), leaf(i + 1, 0), leaf(i + 1, side), leaf(i, side))
      }
  }
  city.place(b, 578.179, y + 0.03, 431.227, 0.24)
}
