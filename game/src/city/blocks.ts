import { speedrunSeed, stream } from '../simulation/random.ts'
import {
  approach,
  avenue,
  bay,
  bridgeEnd,
  bridgeStart,
  elevation,
  halfRoad,
  offset,
  pointAt,
  type RoadPoint,
  roadDistance,
  roadLength,
} from '../simulation/streets.ts'
import { Batch, type Point, shade } from '../world/mesh.ts'
import { signCase } from '../world/signs.ts'
import { bakery as fournil } from './bakery.ts'
import { type Lettering, shops } from './lettering.ts'

const facades = [0xf1d6ac, 0xecc89d, 0xcba985, 0xe5ddd0, 0xffe6bc, 0xc49270, 0xd3c2a4, 0xe3aa83, 0xc2b0a1]
const shutters = [0x3e5553, 0x293d45, 0x454239, 0x583524, 0x3b4147, 0x798376]
const awnings = [0xa03823, 0x315556, 0xc07d26, 0x274551, 0x604e40]
const pitch = 3.36
const roofTile = 0x424757
const charcoal = 0x282e34
const plaster = 0xffe1b5
const bronze = 0x996c44
function pick(values: number[], rand: () => number) {
  return values[Math.floor(rand() * values.length)] ?? plaster
}

export function roof(b: Batch, w: number, y: number, d: number, height: number, slate: number) {
  const x = w / 2 + 0.24
  const ridge = x - Math.min(d * 0.34, w * 0.18)
  const z = 0.29
  const a: Point = [-x, y, z],
    c: Point = [x, y, z],
    f: Point = [x, y, -d],
    g: Point = [-x, y, -d]
  const peak: Point = [-ridge, y + height, -d * 0.41],
    end: Point = [ridge, y + height, -d * 0.41]
  b.face(slate, a, c, end, peak)
  b.face(shade(slate, 0.79), c, f, end)
  b.face(shade(slate, 0.86), f, g, peak, end)
  b.face(slate, g, a, peak)
  b.pole(0x303641, peak, end, 0.073, 0.073, 5)
}

function ironwork(b: Batch, x: number, y: number, width: number, depth: number, count: number) {
  b.box(charcoal, x, y + 0.84, depth, width, 0.052, 0.059)
  b.box(0x303636, x, y + 0.116, depth, width, 0.041, 0.046)
  for (let j = 0; j <= count; j++) {
    const u = x - width / 2 + (j * width) / count
    b.box(charcoal, u, y + 0.432, depth, 0.028, 0.831, 0.027)
    if (j % 3 === 0) b.box(bronze, u, y + 0.58, depth, 0.057, 0.086, 0.055)
  }
}

function windowBay(
  base: Batch,
  detail: Batch,
  x: number,
  y: number,
  frame: number,
  kind: number,
  rng: () => number,
) {
  const window = rng() < 0.105 ? 0xffba70 : pick([0x293742, 0x233440, 0x30414d, 0x172b37], rng)
  const w = 1.39,
    h = 2.16
  base.face(
    window,
    [x - w / 2, y - h / 2, 0.063],
    [x + w / 2, y - h / 2, 0.063],
    [x + w / 2, y + h / 2, 0.063],
    [x - w / 2, y + h / 2, 0.063],
  )
  for (const sign of [-1, 1]) {
    base.box(frame, x + sign * 0.781, y, 0.133, 0.16, h + 0.045, 0.205)
    detail.box(0x423e36, x + sign * 0.674, y, 0.088, 0.052, h, 0.069)
  }
  base.box(frame, x, y + 1.182, 0.156, w + 0.486, 0.188, 0.31)
  base.box(shade(frame, 0.8), x, y - 1.159, 0.168, w + 0.52, 0.16, 0.374)
  detail.box(0xdac6a6, x, y, 0.113, 0.052, h, 0.083)
  detail.box(0xd8c5a9, x, y + 0.451, 0.113, w, 0.06, 0.077)
  detail.box(shade(frame, 0.73), x, y + 1.264, 0.232, w + 0.626, 0.065, 0.247)
  if (kind === 1) {
    const blind = pick(shutters, rng)
    for (const sign of [-1, 1]) {
      const u = x + sign * 1.084
      detail.box(blind, u, y, 0.112, 0.41, 2.1, 0.111)
      for (let j = 0; j < 5; j++)
        detail.box(shade(blind, 0.66), u, y - 0.81 + j * 0.39, 0.174, 0.36, 0.065, 0.041)
    }
  } else if (kind === 2) {
    const d = 0.474 + rng() * 0.87
    detail.box(0xb4a68f, x, y + 1.075 - d * 0.5, 0.162, 1.355, d, 0.045)
    for (let i = 1; i < d * 7; i++) detail.box(0x8e836f, x, y + 1.075 - i * 0.14, 0.187, 1.344, 0.009, 0.009)
  }
  if (rng() < 0.21) {
    detail.box(0x7d4830, x, y - 0.98, 0.331, 1.268, 0.228, 0.29)
    for (let i = 0; i < 5; i++) {
      const u = x - 0.492 + i * 0.247
      detail.box(
        pick([0x59712b, 0x44662b, 0x4d5423], rng),
        u,
        y - 0.834,
        0.39,
        0.244,
        0.09 + rng() * 0.248,
        0.313,
        0.39,
        0.69,
      )
      detail.box(pick([0xeb9969, 0xc94738, 0xcdb254], rng), u, y - 0.721, 0.5, 0.096, 0.117, 0.091, 0.33)
    }
  }
}

function dormer(base: Batch, detail: Batch, x: number, y: number) {
  base.box(0x555764, x, y + 0.761, -0.934, 1.61, 1.641, 1.652)
  base.box(0x203341, x, y + 0.843, -0.082, 1.039, 1.198, 0.091)
  for (const i of [-1, 1]) {
    base.box(plaster, x + i * 0.614, y + 0.834, -0.032, 0.18, 1.367, 0.203)
    detail.pole(0xcab58c, [x + i * 0.864, y + 1.514, 0.116], [x, y + 2.085, 0.116], 0.098, 0.089, 4)
  }
  base.face(plaster, [x - 0.794, y + 1.455, 0.01], [x + 0.794, y + 1.455, 0.01], [x, y + 2.101, 0.01])
  detail.box(plaster, x, y + 0.841, -0.02, 0.051, 1.225, 0.071)
  base.box(0xceb997, x, y + 1.46, 0, 1.682, 0.125, 0.24)
}

function row(
  signs: Pick<Lettering, 'sign'>,
  p: RoadPoint,
  side: number,
  width: number,
  kind: number,
  rng: () => number,
  bakery: boolean,
) {
  const h = p.h + (side * Math.PI) / 2
  const stationCourt = p.x > 558 && p.z > 413 && side === 1
  const face = offset(
    p,
    side * (halfRoad + (stationCourt ? 14.1 : bakery ? 8.26 : 3.46) + (side > 0 ? bay(p.x, p.z) : 0)),
  )
  const ground = elevation(face.x, face.z) + 0.126
  const b = new Batch(),
    d = new Batch()
  const wall = bakery ? 0xd9a06c : pick(facades, rng),
    trim = shade(wall, 1.17)
  const levels = bakery ? 3 : 2 + Math.floor(rng() * 3)
  const w = width * 0.5
  const bays = Math.max(2, Math.round(width / 3.15))
  const floors = 4.46 + pitch * levels,
    depth = 11 + 4 * rng()
  const shop = kind % 3 === 0 || bakery
  const cornice = shade(trim, 0.94)
  if (bakery) {
    b.box(wall, 0, (floors + 4.04) * 0.5, -depth * 0.5, width, floors - 4.04, depth)
    fournil(signs, b, d, w, face.x, ground, face.z, h)
  } else {
    b.box(wall, 0, (floors - 4) * 0.5, -depth * 0.5, width, floors + 4, depth)
    b.box(shade(wall, 0.72), 0, 0.265, 0.073, width, 0.53, 0.146)
  }
  b.box(cornice, 0, 4.186, 0.152, width + 0.09, 0.236, 0.34)
  b.box(shade(cornice, 0.72), 0, 4.345, 0.162, width + 0.1, 0.061, 0.41)
  b.box(cornice, 0, floors - 0.239, 0.177, width + 0.242, 0.202, 0.43)
  b.box(trim, 0, floors - 0.078, 0.17, width + 0.449, 0.146, 0.535)
  b.box(0x403633, 0, floors + 0.032, 0.422, width + 0.536, 0.118, 0.123)
  for (const sign of [-1, 1]) {
    b.box(trim, (w - 0.264) * sign, floors * 0.5, 0.082, 0.496, floors, 0.184)
    for (let j = 0; j < Math.ceil(floors / 0.515); j++) {
      d.box(shade(trim, 0.93), (w - 0.28) * sign, 0.244 + j * 0.515, 0.16, j % 2 ? 0.54 : 0.761, 0.484, 0.194)
    }
  }
  for (let i = 0; i < levels; i++)
    for (let j = 0; j < bays; j++) {
      const x = ((j + 0.5) * width) / bays - w
      windowBay(b, d, x, 6.097 + i * pitch, trim, kind % 4, rng)
      if (i === 0 && kind % 2 === 0 && j % 2 === 1) {
        d.box(cornice, x, 4.873, 0.502, 2.375, 0.192, 1.126)
        ironwork(d, x, 4.954, 2.24, 1.046, 11)
        for (const sign of [-1, 1]) {
          d.box(charcoal, x + sign * 1.092, 5.795, 0.576, 0.051, 0.056, 0.97)
          d.pole(
            0x4b4844,
            [x + sign * 0.882, 4.164, 0.194],
            [x + sign * 0.882, 4.796, 0.872],
            0.072,
            0.075,
            4,
          )
        }
      } else if (kind % 3 === 1 && i === 0) ironwork(d, x, 4.959, 1.721, 0.406, 9)
    }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < levels; i++)
      for (let j = 0; j < 3; j++) {
        const h = i * pitch + 6.097,
          v = -2.43 - j * 3.71
        b.box(0x293941, (w + 0.027) * sign, h, v, 0.062, 2.079, 1.363)
        b.box(trim, (w + 0.047) * sign, h - 1.144, v, 0.312, 0.192, 1.796)
        b.box(trim, (w + 0.047) * sign, h + 1.12, v, 0.192, 0.172, 1.769)
        d.box(plaster, (w + 0.082) * sign, h, v, 0.075, 2.08, 0.054)
        d.box(plaster, (w + 0.082) * sign, h + 0.419, v, 0.075, 0.054, 1.33)
      }
  }
  // The reverse sides face the river and are also visible from the bridge.
  for (let i = 0; i < levels + 1; i++)
    for (let j = 0; j < bays; j++) {
      const h = i * pitch + 2.42,
        x = ((j + 0.5) * width) / bays - w
      const c = kind % 5 === 1 ? 0x192f3e : 0x2d3e48
      const z = -depth - 0.046
      b.face(
        c,
        [x + 0.651, h - 0.952, z],
        [x - 0.651, h - 0.952, z],
        [x - 0.651, h + 0.952, z],
        [x + 0.651, h + 0.952, z],
      )
      b.face(
        trim,
        [x + 0.82, h - 1.11, z],
        [x - 0.82, h - 1.11, z],
        [x - 0.82, h - 0.952, z],
        [x + 0.82, h - 0.952, z],
      )
      b.face(
        plaster,
        [x + 0.049, h - 0.951, z - 0.014],
        [x - 0.049, h - 0.951, z - 0.014],
        [x - 0.049, h + 0.95, z - 0.014],
        [x + 0.049, h + 0.95, z - 0.014],
      )
    }
  b.box(cornice, 0, floors - 0.255, -depth * 0.5, width + 0.294, 0.182, depth + 0.359)
  b.box(shade(cornice, 0.74), 0, 4.114, -depth * 0.5, width + 0.258, 0.229, depth + 0.264)
  const slate = shade(roofTile, 0.74 + 0.58 * rng())
  roof(b, width, floors, depth, 3.98, slate)
  for (let i = 0; i < bays; i++) {
    const x = ((i + 0.5) * width) / bays - w
    if (i % 2 === 0 || kind % 2 === 0) dormer(b, d, x, floors)
  }
  for (let i = 0; i < 2; i++) {
    const x = (i ? 1 : -1) * w * 0.73
    b.box(0xa87251, x, floors + 2.74, -4.65, 0.891, 3.32, 1.042)
    b.box(0x574c49, x, floors + 4.41, -4.65, 1.038, 0.204, 1.168)
    for (const s of [-1, 1]) d.box(0xa97758, x + s * 0.234, floors + 4.683, -4.65, 0.229, 0.475, 0.234)
  }
  const pipe = w - 0.183
  d.pole(0x534742, [pipe, 0.042, 0.38], [pipe, floors, 0.38], 0.057, 0.069, 8)
  for (let i = 0; i < levels + 1; i++) d.box(charcoal, pipe, 1 + i * 3.48, 0.296, 0.166, 0.076, 0.25)
  const shopColor = pick(awnings, rng)
  if (!bakery)
    for (let i = 0; i < bays; i++) {
      const x = ((i + 0.5) * width) / bays - w
      const clear = width / bays - 0.44
      const door = i === Math.floor(bays * 0.5)
      b.box(door ? 0x48322a : shop ? 0x172d35 : 0x333d43, x, 1.66, 0.102, clear, 3.275, 0.21)
      if (shop) {
        d.box(door ? 0x20323a : 0xfdb259, x, 1.708, 0.219, clear - 0.28, 2.61, 0.045)
        d.box(0x684732, x, 1.318, 0.291, clear - 0.25, 0.126, 0.31)
        d.box(0x523c2c, x, 2.581, 0.247, clear, 0.071, 0.061)
        if (!door) {
          for (let k = 0; k < 6; k++) {
            d.box(0x6a4628, x + ((k - 2.5) * clear) / 6.81, 0.94, 0.331, clear * 0.12, 0.634, 0.109)
          }
        }
        for (let j = -1; j < 2; j++)
          d.box(charcoal, x + (j * (clear - 0.19)) / 2, 1.68, 0.37, 0.075, 3.13, 0.089)
        for (let k = 0; k < 6; k++) {
          const u = x + ((k - 2.5) * clear) / 6
          const l = clear / 12
          const paint = k % 2 ? 0xf9e3b2 : shopColor
          d.face(
            paint,
            [u - l, 3.33, 0.195],
            [u + l, 3.33, 0.195],
            [u + l, 2.847, 1.316],
            [u - l, 2.847, 1.316],
          )
          d.box(paint, u, 2.738, 1.316, l * 2, 0.235, 0.047)
        }
      } else {
        if (!door) {
          d.box(trim, x, 2.21, 0.254, clear, 0.091, 0.085)
          d.box(cornice, x, 0.466, 0.172, clear + 0.076, 0.228, 0.346)
          for (let k = -2; k <= 2; k++) d.box(trim, x + k * clear * 0.193, 1.842, 0.24, 0.051, 2.807, 0.062)
        } else {
          for (const s of [-1, 1]) {
            d.box(0x6c4a34, x + s * clear * 0.222, 1.4, 0.225, clear * 0.396, 2.496, 0.078)
            d.box(0x3c271c, x + s * clear * 0.222, 1.96, 0.28, clear * 0.317, 1.136, 0.064)
            d.box(0x897152, x + s * 0.08, 1.321, 0.35, 0.049, 0.356, 0.089)
          }
        }
      }
      if (door) {
        d.box(0x999284, x, 0.116, 0.403, clear + 0.144, 0.232, 0.736)
        d.box(0xcab695, x, 0.204, 0.283, clear, 0.16, 0.45)
      }
    }
  if (shop && !bakery) {
    const printWidth = Math.min(width - 0.89, 7.36)
    signCase(
      b,
      0x213437,
      [0, 3.759, 0.207],
      [printWidth, 0.711, 0.32],
      [(width - 0.76 - printWidth) / 2, 0.03],
    )
    const kebab = face.x < 0 && face.z > 55 && face.z < 75
    const name = kebab ? '5 past kebab' : shops[1 + (kind % (shops.length - 1))]
    signs.sign(
      name ?? 'Café',
      face.x - 0.367 * Math.sin(h),
      ground + 3.759,
      face.z + 0.367 * Math.cos(h),
      h,
      printWidth,
      0.711,
      kebab ? '#7a221a' : '#183338',
    )
  }
  // The wing mirrors see the silhouettes, glazing and shop fronts at 160 pixels across.
  const reflection = new Batch()
  reflection.box(wall, 0, (floors - 4) * 0.5, -depth * 0.5, width, floors + 4, depth)
  reflection.box(slate, 0, floors + 1.23, -depth * 0.5, width, 2.52, depth, 0, 0.72)
  reflection.box(cornice, 0, 4.14, 0.146, width, 0.28, 0.29)
  for (let j = 0; j < bays; j++) {
    const x = ((j + 0.5) * width) / bays - w
    for (let i = 0; i <= levels; i++) {
      const y = i ? 2.77 + i * pitch : 1.75,
        u = i ? 0.674 : 1.17,
        v = i ? 1 : 1.52
      reflection.face(
        !i && shop ? 0xf9aa5a : 0x273945,
        [x - u, y - v, 0.07],
        [x + u, y - v, 0.07],
        [x + u, y + v, 0.07],
        [x - u, y + v, 0.07],
      )
    }
  }
  // Masonry alpha carries height in metres from -4 to 26 through world-space batching.
  for (const mesh of [b, d]) {
    for (let i = 1, j = 3; i < mesh.p.length; i += 3, j += 4) {
      const y = mesh.p[i] ?? 0
      mesh.colors[j] = Math.max(0, Math.round((Math.min(y, floors) + 4) * 8.5))
    }
  }
  return { face, ground, h, width, depth, floors, wall, bakery, main: b, detail: d, reflection }
}

export async function blocks(
  signs: Pick<Lettering, 'sign'>,
  path: RoadPoint[],
  index: number,
  yieldFrame: () => Promise<void>,
  place: (building: ReturnType<typeof row>) => void,
) {
  let count = 0
  const rng = stream(speedrunSeed, `Quartier ${index}`)
  for (const side of [-1, 1]) {
    let s = 0
    while (s < roadLength(path) - 4) {
      const w = 10.6 + Math.floor(6 * rng()),
        center = s + w * 0.5
      s += w + 0.2
      const p = pointAt(path, center)
      const gap = offset(p, side * 14)
      if (path === approach && side === 1 && p.z < 84 && p.z > -126) continue
      if (path === avenue && p.x >= bridgeStart && p.x < bridgeEnd + 17) continue
      if (path === avenue && p.z > 340 && side === -1) continue
      if (path === avenue && p.x > 610 && Math.abs(p.z - 199) < 21) continue
      if (path === avenue && p.x > 490 && p.x < 540 && p.z > -202 && p.z < 54 && side === 1) continue
      if (path !== avenue && path !== approach && roadDistance(gap.x, gap.z, undefined, path) < 20) continue
      if (roadDistance(gap.x, gap.z) < 12.4) continue
      if (Math.cos(pointAt(path, center - w * 0.5).h - pointAt(path, center + w * 0.5).h) < 0.96) continue
      const bakery = path === approach && side === 1 && Math.abs(p.z - 108) < 7.5
      if (path === approach && p.z > 80 && p.z < 140 && side === 1 && Math.abs(p.z - 108) < 11 && !bakery)
        continue
      if (!bakery && rng() < 0.056 && path !== approach) continue
      place(row(signs, p, side, w, Math.floor(rng() * 113), rng, bakery))
      if (++count % 8 === 0) await yieldFrame()
    }
  }
}
