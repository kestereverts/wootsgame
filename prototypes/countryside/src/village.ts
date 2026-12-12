import type { Application } from 'playcanvas'
import { woodlandKit } from '../../atmosphere/trees.ts'
import { elevation, lane, random } from './land.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, type Point, type Site, shade } from './mesh.ts'

function crown(
  b: Batch,
  rng: () => number,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  color: number,
  n: number,
) {
  const base = b.p.length / 3
  for (let j = 0; j <= 4; j++) {
    const t = (j / 4 - 0.5) * Math.PI
    for (let i = 0; i < n; i++) {
      const angle = (i * Math.PI * 2) / n + j * 0.39
      const radius = r * Math.cos(t) * (0.79 + rng() * 0.37)
      b.point(
        [x + radius * Math.cos(angle), y + h * Math.sin(t), z + radius * Math.sin(angle)],
        shade(color, 0.67 + 0.095 * j + 0.23 * rng()),
      )
      if (j) {
        const a = base + (j - 1) * n + i,
          c = base + (j - 1) * n + ((i + 1) % n)
        b.indices.push(a, a + n, c, c, a + n, c + n)
      }
    }
  }
}
function tree(app: Application, kind: number) {
  const b = new Batch(),
    rng = random(kind * 14 + 88)
  const poplar = kind === 1,
    far = kind >= 2
  b.pole(0x513b2a, [0, -0.55, 0], [0.12, 5, 0], 0.27, 0.12, 6)
  const c = poplar ? 0x73902e : 0x52762c
  crown(b, rng, 0, poplar ? 6 : 5, 0, poplar ? 1.55 : 3.2, poplar ? 5.8 : 3.35, c, far ? 5 : 9)
  if (kind === 3)
    for (let i = 0; i < 4; i++) {
      crown(
        b,
        rng,
        Math.sin(i * 2.4) * 1.76,
        4 + i * 0.86,
        Math.cos(i * 2.4) * 1.76,
        2,
        2.1,
        shade(c, 1 + i * 0.06),
        5,
      )
    }
  if (!far)
    for (let i = 0; i < 14; i++) {
      const angle = i * 2.4,
        t = i / 14,
        r = (poplar ? 1.05 : 2.55) * Math.sqrt(1 - t * t)
      const x = r * Math.cos(angle),
        z = r * Math.sin(angle),
        y = poplar ? 3 + t * 7.7 : 3.8 + t * 4
      if (i % 3 === 0) b.pole(0x5b4632, [0, 1.9, 0], [x, y, z], 0.13, 0.052, 4)
      const size = (0.78 + rng() * 0.53) * (poplar ? 0.73 : 1.55)
      const leaf = shade(i % 4 === 0 ? 0x829c31 : c, 0.8 + 0.5 * rng())
      crown(b, rng, x, y, z, size, size * 1.14, leaf, 7)
      for (let j = 0; j < 13; j++) {
        const a = j * 2.4,
          u = x + Math.sin(a) * size * 0.9,
          v = z + Math.cos(a) * size * 0.9,
          w = y + (rng() - 0.48) * size * 1.25
        const d = 0.29 + rng() * 0.27
        b.face(
          shade(leaf, 0.87 + 0.38 * rng()),
          [u - d, w, v],
          [u, w + d, v + d],
          [u + d, w + 0.08, v],
          [u, w - 0.28, v - d * 0.5],
        )
      }
    }
  return b.mesh(app)
}

export function woodland(app: Application, m: Surfaces) {
  const rng = random(249)
  const avenues: Site[] = [],
    oaks: Site[] = [],
    distant: Site[] = [],
    middle: Site[] = []
  function plant(sites: Site[], x: number, z: number, scale: number) {
    sites.push([x, elevation(x, z) - 0.06, z, scale, scale * (0.89 + 0.23 * rng()), rng() * 6.28])
  }
  for (const [z, s] of [
    [81, 1],
    [38, 1],
    [28, 1],
    [15, 1],
    [4, 1],
    [-24, -1],
    [-29, -1],
    [-37, 1],
    [-51, 1],
    [-58, 1],
    [-76, -1],
  ] as const) {
    plant(avenues, lane(z) + s * 5.8, z, 0.8 + 0.34 * rng())
  }
  for (const [x, z] of [
    [-36, 21],
    [-50, -29],
    [-26, -61],
    [38, -14],
    [33, -51],
    [58, -62],
    [-47, -82],
    [38, 56],
    [8, -90],
    [-68, -24],
  ] as const) {
    plant(oaks, x, z, 1.35 + 0.44 * rng())
  }
  for (let i = 0; i < 360; i++) {
    const z = rng() * 240 - 167
    const x = (rng() < 0.5 ? -1 : 1) * (88 + rng() * 68)
    if (x < -100 || x > 85) plant(middle, x, z, 0.59 + 0.67 * rng())
  }
  for (let i = 0; i < 86; i++) {
    const x = rng() * 165 - 78,
      z = -61 - rng() * 40
    if (Math.abs(x - lane(z)) > 7 && Math.abs(x + 17) > 20 && Math.abs(x - 40) > 12)
      plant(oaks, x, z, 0.54 + 0.73 * rng())
  }
  for (let i = 0; i < 6800; i++) {
    const x = rng() * 900 - 450,
      z = rng() * 900 - 450
    if (
      Math.abs(x - lane(z)) < 6 ||
      x * x + z * z > 410 ** 2 ||
      x * x + z * z < 155 ** 2 ||
      Math.sin(x * 0.035 + z * 0.051) + Math.cos(z * 0.095 - x * 0.007) < -0.42
    )
      continue
    plant(distant, x, z, 0.7 + rng() * 1.04)
  }
  // Only the foreground trees need individual leaf sprays in the shadow pass.
  const closeOaks = oaks.filter(([x, , z]) => Math.abs(x) < 60 && z > -70)
  for (const site of oaks) if (!closeOaks.includes(site)) middle.push(site)
  const orchard = draw(app, 'Orchards', tree(app, 0), m.foliage, true, closeOaks)
  const rows = draw(app, 'Poplars', tree(app, 1), m.foliage, true, avenues)
  const plantDream = woodlandKit(app)
  const oaksDetail = plantDream('Oak leaves', closeOaks)
  const poplarDetail = plantDream('Poplar leaves', avenues, true)
  // Give the renderer tight bounds so a hillside behind the viewer costs nothing.
  for (const [kind, sites, size] of [
    [2, distant, 125],
    [3, middle, 82],
  ] as const) {
    const chunks = new Map<string, Site[]>()
    for (const site of sites) {
      const key = `${Math.floor(site[0] / size)},${Math.floor(site[2] / size)}`
      const chunk = chunks.get(key) ?? []
      if (!chunks.has(key)) chunks.set(key, chunk)
      chunk.push(site)
    }
    const shape = tree(app, kind)
    for (const [key, chunk] of chunks)
      draw(app, `Woodland ${kind} ${key}`, shape, m.foliage, kind === 3, chunk)
  }
  return (on: boolean) => {
    orchard.enabled = rows.enabled = !on
    oaksDetail.enabled = poplarDetail.enabled = on
  }
}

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

export function village(app: Application, m: Surfaces) {
  const b = new Batch(),
    rng = random(727)
  house(b, -19, -68, 12, 22, 6.6, 0xe6c79a, 0x96432b, true)
  house(b, -36, -61, 10, 14, 7, 0xf5dfb6, 0x4c535d)
  house(b, 36, -44, 8, 12, 6.5, 0xf4d8ac, 0x974429)
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 10; i++) {
      const x = -85 + i * 19 + rng() * 4,
        z = -104 - j * 20 + rng() * 6
      if (Math.abs(x - lane(z)) < 9 || Math.hypot(x - 35, z + 130) < 22) continue
      house(
        b,
        x,
        z,
        7 + rng() * 4,
        9 + rng() * 4,
        5.5 + rng() * 3,
        [0xe8c3a3, 0xe7d9bb, 0xf0cd91, 0xf2e5cf][i % 4] ?? 0xeddece,
        rng() < 0.54 ? 0x535363 : 0xa94e32,
      )
    }
  const paths = new Batch()
  // Cross lanes link the rows of houses and the farmyard to the winding road.
  for (const dz of [-90, -112, -132, -152, -174, -52]) {
    const start = dz === -52 ? -44 : -87
    const stop = dz === -52 ? 0 : 86
    for (let px = start; px <= stop; px++) {
      const v = dz + Math.sin(px * 0.08) * 0.55
      if ((dz === -132 && Math.abs(px - 35) < 6) || Math.abs(px - lane(v)) < 2.8) continue
      const road = (a: number, s: number): Point => [a, elevation(a, v + s) + 0.11, v + s]
      paths.face(0xb6a180, road(px, -1.7), road(px, 1.7), road(px + 1, 1.7), road(px + 1, -1.7))
    }
  }
  draw(app, 'Village lanes', paths.mesh(app), m.ground, false)
  const x = 35,
    z = -121,
    y = elevation(x, z)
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
  draw(app, 'Village and church', b.mesh(app), m.solid)
  const bale = new Batch()
  bale.pole(0xd99739, [-0.82, 0, 0], [0.82, 0, 0], 0.92, 0.92, 20)
  for (const s of [-1, 1]) {
    bale.pole(0xb57b2f, [s * 0.49, 0, 0], [s * 0.55, 0, 0], 0.94, 0.94, 20)
    for (let i = 0; i < 6; i++)
      bale.pole(
        i % 2 ? 0xe1ad4c : 0xd19b40,
        [s * (0.82 + i * 0.007), 0, 0],
        [s * (0.827 + i * 0.007), 0, 0],
        0.89 - 0.147 * i,
        0.89 - 0.147 * i,
        20,
      )
  }
  const sites: Site[] = []
  for (let i = 0; i < 52; i++) {
    const a = 24 + rng() * 57,
      v = 44 - rng() * 78
    if (sites.some(([x, , z]) => Math.hypot(a - x, v - z) < 2.65) || Math.hypot(a - 38, v + 14) < 5) continue
    sites.push([a, elevation(a, v) + 0.85, v, 1, 1, rng() * Math.PI])
  }
  draw(app, 'Round bales', bale.mesh(app), m.solid, true, sites)
}
