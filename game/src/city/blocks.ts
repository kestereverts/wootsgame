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
import { frontage } from './architecture/frontage.ts'
import { ashlar, longQuoin, panel, shortQuoin } from './architecture/stone.ts'
import { dormer, sideWall, windowBay } from './architecture/windows.ts'
import { bakery as fournil } from './bakery.ts'
import { type Lettering, shops } from './lettering.ts'

const facades = [0xf1d6ac, 0xecc89d, 0xcba985, 0xe5ddd0, 0xffe6bc, 0xc49270, 0xd3c2a4, 0xe3aa83, 0xc2b0a1]
const awnings = [0xa03823, 0x315556, 0xc07d26, 0x274551, 0x604e40]
const pitch = 3.36
const roofTile = 0x424757
const charcoal = 0x282e34
const plaster = 0xffe1b5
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
  const footing = bakery ? 4.04 : -4
  b.box(wall, 0, (floors + footing) / 2, -(depth + 1.424) / 2, width, floors - footing, depth - 1.424)
  for (const dir of [-1, 1]) {
    const u = w * dir
    b.face(wall, [u, footing, 0], [u, footing, -1.424], [u, floors, -1.424], [u, floors, 0])
  }
  if (bakery) fournil(signs, b, d, w, face.x, ground, face.z, h)
  panel(b, wall, 0, 4.239, 0, width, 0.356)
  b.box(wall, 0, floors - 0.052, -0.7, width, 0.104, 1.448)
  b.box(cornice, 0, 4.186, 0.152, width + 0.09, 0.236, 0.34)
  b.box(shade(cornice, 0.72), 0, 4.345, 0.162, width + 0.1, 0.061, 0.41)
  b.box(cornice, 0, floors - 0.239, 0.177, width + 0.242, 0.202, 0.43)
  b.box(trim, 0, floors - 0.078, 0.17, width + 0.449, 0.146, 0.535)
  b.box(0x403633, 0, floors + 0.032, 0.422, width + 0.536, 0.118, 0.123)
  for (const sign of [-1, 1]) {
    const u = (w - 0.215) * sign
    b.box(shade(trim, 0.81), u, floors / 2, 0.072, 0.417, floors, 0.162)
    const n = Math.round(floors / 0.459)
    for (let j = 0; j < n; j++) {
      const length = j % 2 ? shortQuoin : longQuoin
      const x = (w - length / 2) * sign
      const step = floors / n
      const depth = 0.205 + (j % 2) * 0.018
      panel(
        d,
        shade(trim, 0.968 + 0.026 * Math.cos(j * 9.11)),
        x,
        (j + 0.5) * step,
        depth,
        length - 0.019,
        step - 0.024,
      )
      d.face(
        cornice,
        [sign * (w - 0.012), j * step, depth],
        [sign * (w - 0.012), (j + 1) * step, depth],
        [sign * (w + 0.024), (j + 1) * step, -length],
        [sign * (w + 0.024), j * step, -length],
      )
    }
  }
  for (let i = 0; i < levels; i++)
    for (let j = 0; j < bays; j++) {
      const x = ((j + 0.5) * width) / bays - w
      windowBay(b, d, x, 6.097 + i * pitch, width / bays, wall, trim, kind, j, bays, i, rng)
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
    if (i % 2 === 0 || kind % 2 === 0) dormer(b, d, x, floors, trim, slate)
  }
  for (let i = 0; i < 2; i++) {
    const x = (i ? 1 : -1) * w * 0.73
    b.box(0xa87251, x, floors + 2.74, -4.65, 0.891, 3.32, 1.042)
    b.box(0x574c49, x, floors + 4.41, -4.65, 1.038, 0.204, 1.168)
    for (const s of [-1, 1]) d.box(0xa97758, x + s * 0.234, floors + 4.683, -4.65, 0.229, 0.475, 0.234)
  }
  if (kind % 5 === 3) {
    for (let j = 0; j < levels; j++) {
      const y = 4.433 + j * pitch
      b.box(cornice, 0, y + 0.191, 0.067, width - 0.82, 0.203, 0.155)
      ashlar(d, trim, -w + 0.42, w - 0.42, y + 0.091, y + 0.292, 0.145, 1, 1.147)
    }
  }
  const pipe = w - 0.183
  d.pole(0x534742, [pipe, 0.042, 0.38], [pipe, floors, 0.38], 0.057, 0.069, 8)
  for (let i = 0; i < levels + 1; i++) d.box(charcoal, pipe, 1 + i * 3.48, 0.296, 0.166, 0.076, 0.25)
  const shopColor = pick(awnings, rng)
  if (!bakery) frontage(b, d, width, bays, shop, trim, kind, shopColor)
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
        !i && shop ? 0xa9774e : 0x273945,
        [x - u, y - v, 0.07],
        [x + u, y - v, 0.07],
        [x + u, y + v, 0.07],
        [x - u, y + v, 0.07],
      )
    }
  }
  return {
    face,
    ground,
    h,
    width,
    depth,
    floors,
    levels,
    wall,
    trim,
    kind,
    bakery,
    main: b,
    detail: d,
    reflection,
  }
}

type House = ReturnType<typeof row>

function end(house: House, side: number, neighbor?: House) {
  const exposed =
    !neighbor ||
    house.bakery ||
    neighbor.bakery ||
    Math.abs(house.face.s - neighbor.face.s) > (house.width + neighbor.width) / 2 + 0.6 ||
    Math.abs(Math.sin(house.h - neighbor.h)) > 0.068
  const from = exposed ? 0 : neighbor.levels + 1
  if (from <= house.levels)
    sideWall(
      house.main,
      house.detail,
      side,
      house.width,
      house.depth,
      house.levels,
      house.trim,
      house.kind,
      house.bakery ? 1 : from,
    )
}

function finish(house: House, place: (building: House) => void) {
  // Masonry alpha carries height in metres from -4 to 26 through world-space batching.
  for (const mesh of [house.main, house.detail]) {
    for (let i = 1, j = 3; i < mesh.p.length; i += 3, j += 4) {
      const y = mesh.p[i] ?? 0
      mesh.colors[j] = Math.max(0, Math.round((Math.min(y, house.floors) + 4) * 8.5))
    }
  }
  place(house)
  return (house.main.p.length + house.detail.p.length + house.reflection.p.length) / 3
}

export async function blocks(
  signs: Pick<Lettering, 'sign'>,
  path: RoadPoint[],
  index: number,
  yieldFrame: () => Promise<void>,
  place: (building: House) => void,
  background = false,
) {
  let count = 0,
    vertices = 0
  const rng = stream(speedrunSeed, `Quartier ${index}`)
  for (const side of [-1, 1]) {
    let s = 0
    let previous: House | undefined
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
      const house = row(signs, p, side, w, Math.floor(rng() * 113), rng, bakery)
      end(house, side, previous)
      if (previous) {
        end(previous, -side, house)
        vertices += finish(previous, place)
      }
      previous = house
      if (++count === 8 || (background && vertices >= 16000)) {
        await yieldFrame()
        vertices = count = 0
      }
    }
    if (previous) {
      end(previous, -side)
      vertices += finish(previous, place)
    }
  }
}
