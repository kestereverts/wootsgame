import { type Batch, type Point, shade } from '../../world/mesh.ts'
import { ashlar, longQuoin, panel, shortQuoin, surround, wash } from './stone.ts'

const iron = 0x273337
const brass = 0xa2845c
const shutters = [0x3e5553, 0x293d45, 0x454239, 0x583524, 0x3b4147, 0x798376]
const panes = [0x293742, 0x233440, 0x30414d, 0x172b37]
const geraniums = [0xcc7053, 0xa9413e, 0xe7c895]
const foliage = [0x59712b, 0x405e31, 0x52572c]

function boxGarden(b: Batch, x: number, y: number, rng: () => number) {
  b.box(0x86513b, x, y - 0.991, 0.204, 1.214, 0.187, 0.28, 0, 1.067)
  b.box(0xad6748, x, y - 0.897, 0.204, 1.333, 0.051, 0.322)
  b.box(iron, x, y - 0.973, 0.375, 1.341, 0.032, 0.034)
  for (let i = 0; i < 5; i++) {
    const u = x - 0.492 + i * 0.247
    const leaf = foliage[Math.floor(rng() * foliage.length)] ?? 0x485936
    const h = 0.119 + rng() * 0.179
    const petal = geraniums[Math.floor(rng() * geraniums.length)] ?? 0xf0af6f
    const v = y - 0.88
    for (let j = 0; j < 5; j++) {
      const angle = j * 2.4 + i
      const dx = Math.cos(angle) * 0.191,
        dz = Math.sin(angle) * 0.116
      const tip: Point = [u + dx, v + h * Math.sin(angle + 0.9), 0.37 + dz]
      b.face(
        shade(leaf, 0.96 + 0.18 * Math.sin(j * 7)),
        [u, v, 0.197],
        [u + dx * 0.5 - 0.077, v + h * 0.65, 0.329],
        tip,
        [u + dx * 0.5 + 0.066, v + h * 0.74, 0.346],
      )
      if (j < 2) {
        const top = v + h + 0.053 * j
        b.face(
          shade(petal, 1 - 0.19 * j),
          [u + dx, top, 0.357],
          [u + dx - 0.063, top - 0.061, 0.418],
          [u + dx, top - 0.117, 0.431],
          [u + dx + 0.058, top - 0.048, 0.393],
        )
      }
    }
  }
}

function louvres(b: Batch, x: number, y: number, tint: number, margin: number, corner: number) {
  for (const dir of [-1, 1]) {
    const width = dir === corner ? Math.min(0.438, margin - longQuoin - 0.185) : 0.438
    if (width < 0.207) continue
    const u = x + dir * (0.856 + width / 2)
    const half = width / 2 - 0.064
    b.box(tint, u, y, 0.073, width, 2.162, 0.065)
    for (const dz of [-1, 1]) panel(b, shade(tint, 1.19), u + dz * (half + 0.028), y, 0.118, 0.047, 2.106)
    for (let j = 0; j < 14; j++) {
      const h = y - 0.987 + 0.146 * j
      b.face(
        shade(tint, 1.11),
        [u - half, h, 0.153],
        [u + half, h, 0.153],
        [u + half, h + 0.096, 0.107],
        [u - half, h + 0.096, 0.107],
      )
    }
    for (const dy of [-0.808, 0.803])
      panel(b, iron, u - dir * width * 0.166, y + dy, 0.157, width * 0.702, 0.039)
  }
}

function balcony(b: Batch, x: number, tint: number, projecting: boolean) {
  const width = projecting ? 2.214 : 1.71
  const z = projecting ? 1.031 : 0.395
  const count = projecting ? 14 : 10
  if (projecting) {
    b.box(tint, x, 4.879, 0.458, width + 0.188, 0.173, 1.273)
    b.box(shade(tint, 0.76), x, 4.766, 0.516, width + 0.036, 0.057, 1.026)
  }
  b.box(iron, x, 5.904, z, width + 0.047, 0.046, 0.068)
  for (const dy of [5.068, 5.704]) panel(b, iron, x, dy, z, width, 0.041)
  for (let j = 0; j <= count; j++) {
    const u = x + (j / count - 0.5) * width
    panel(b, iron, u, 5.467, z, 0.029, 0.839)
    if (j % 2 === 1) {
      b.face(
        brass,
        [u, 5.407, z + 0.014],
        [u + 0.057, 5.581, z + 0.014],
        [u, 5.679, z + 0.014],
        [u - 0.057, 5.581, z + 0.014],
      )
    }
  }
  for (const dir of [-1, 1]) {
    const u = x + (dir * width) / 2
    b.box(iron, u, 5.432, z, 0.064, 0.966, 0.067)
    for (const y of [5.067, 5.899]) b.box(iron, u, y, (z - 0.058) / 2, 0.053, 0.055, z + 0.058)
    if (!projecting) continue
    for (let k = 1; k < 6; k++) {
      const v = (z * k) / 6
      b.face(iron, [u, 5.068, v], [u, 5.068, v + 0.039], [u, 5.895, v + 0.039], [u, 5.895, v])
    }
    const a = x + dir * 0.814
    b.box(tint, a, 4.643, 0.472, 0.283, 0.185, 0.915, 0, 1.27)
    b.box(shade(tint, 0.83), a, 4.429, 0.262, 0.194, 0.304, 0.535, 0, 1.43)
  }
}

export function windowBay(
  base: Batch,
  detail: Batch,
  x: number,
  y: number,
  width: number,
  wall: number,
  frame: number,
  kind: number,
  column: number,
  bays: number,
  floor: number,
  rng: () => number,
) {
  const lit = rng() < 0.105
  const glass = lit ? 0xf7ba76 : (panes[Math.floor(rng() * panes.length)] ?? 0x293742)
  const tall = !floor && !(kind % 2) && column % 2 === 1
  const dressed = kind % 5 <= 1 && floor === 0
  const margin = (width - 1.39) / 2
  const corner = column === 0 ? -1 : column === bays - 1 ? 1 : 0
  const masonry = dressed ? shade(wall, 0.78) : wall
  for (const dir of [-1, 1]) {
    const u = x + dir * (0.695 + margin / 2)
    panel(base, masonry, u, y, 0, margin, 3.36)
    panel(base, wall, x, y + dir * 1.38, 0, 1.39, 0.6)
  }
  if (dressed) {
    const left = column ? x - width + 0.695 : x - width / 2 + shortQuoin
    ashlar(detail, frame, left, x - 0.695, y - 1.68, y + 1.68, 0, 8, 0.735)
    if (corner === 1)
      ashlar(detail, frame, x + 0.695, x + width / 2 - shortQuoin, y - 1.68, y + 1.68, 0, 8, 0.735)
  }
  const depth = -0.212
  const sash = kind % 3 === 1 ? 0xe1d5bc : kind % 3 === 2 ? 0x5c5143 : 0xcbb590
  surround(base, frame, x, y, 0.109, 1.39, 2.16, 0.142, 0.109 - depth, true)
  wash(
    base,
    shade(glass, 0.74),
    glass,
    [x - 0.695, y - 1.08, depth],
    [x + 0.695, y - 1.08, depth],
    [x + 0.695, y + 1.08, depth],
    [x - 0.695, y + 1.08, depth],
  )
  panel(base, sash, x, y, -0.162, 0.066, 2.16)
  panel(base, sash, x, y + 0.445, -0.161, 1.39, 0.071)
  for (const dir of [-1, 1]) {
    panel(detail, sash, x + dir * 0.657, y, -0.152, 0.069, 2.16)
    panel(detail, sash, x, y + dir * 1.04, -0.151, 1.38, 0.078)
    panel(detail, shade(frame, 0.76), x + dir * 0.811, y, 0.128, 0.023, 2.135)
    for (let j = -1; j <= 1; j++)
      panel(detail, shade(frame, 0.68), x + dir * 0.761, y + j * 0.539, 0.117, 0.138, 0.018)
  }
  base.box(frame, x, y - 1.166, 0.035, 1.889, 0.172, 0.552)
  detail.box(shade(frame, 0.8), x, y - 1.256, 0.096, 1.716, 0.054, 0.334)
  base.box(frame, x, y + 1.185, (0.21 + depth) / 2, 1.886, 0.21, 0.21 - depth)
  if (kind % 3 !== 2) {
    detail.box(shade(frame, 0.84), x, y + 1.306, 0.134, 1.993, 0.087, 0.306)
    detail.box(frame, x, y + 1.217, 0.211, 0.202, 0.302, 0.136, 0, 1.36)
  }
  if (kind % 4 === 1) {
    const paint = shutters[Math.floor(rng() * shutters.length)] ?? iron
    louvres(detail, x, y, paint, margin, corner)
  } else if (kind % 4 === 2) {
    const drop = 0.474 + rng() * 0.87
    panel(detail, 0xb9a68b, x, y + 1.076 - drop / 2, -0.088, 1.381, drop)
    for (let j = 1; j < drop * 9; j++) panel(detail, 0x827663, x, y + 1.076 - j / 9, -0.083, 1.384, 0.018)
    detail.box(0x645645, x, y + 1.076 - drop, -0.081, 1.379, 0.053, 0.059)
  }
  if (rng() < 0.21) boxGarden(detail, x, y, rng)
  if (tall || (!floor && kind % 3 === 1)) balcony(detail, x, frame, tall)
}

export function sideWall(
  base: Batch,
  d: Batch,
  side: number,
  width: number,
  depth: number,
  levels: number,
  trim: number,
  kind: number,
  from = 0,
) {
  const first = base.p.length,
    fine = d.p.length
  const bay = depth / 3
  const stone = shade(trim, 0.91)
  const head = 4.46 + levels * 3.36
  const start = from ? 4.46 + (from - 1) * 3.36 : 0
  if (!from) {
    base.box(0x9b8165, 0, 0.072, 0.047, depth - 0.418, 0.718, 0.104)
    base.box(trim, 0, 0.462, 0.061, depth, 0.106, 0.203)
    base.box(shade(trim, 0.69), 0, 3.974, 0.052, depth, 0.129, 0.143)
    d.pole(0x544d46, [-depth / 2 + 0.292, 0, 0.266], [-depth / 2 + 0.292, head, 0.266], 0.085, 0.083, 7)
  }
  for (let j = -1; j <= 1; j++) {
    const x = j * bay
    for (let i = from; i <= levels; i++) {
      const door = i === 0 && !j && kind % 2 === 0
      const w = i ? 1.361 : 1.588
      const h = i ? 2.079 : door ? 3.073 : 2.244
      const y = i ? 6.097 + (i - 1) * 3.36 : 3.18 - h / 2
      const tint = door ? 0x684433 : i ? 0x263947 : 0x1e3541
      const casing = door ? 0x886344 : kind % 2 === 0 ? 0xb9a584 : 0x514b44
      const z = i ? 0.154 : 0.221
      panel(base, tint, x, y, 0.037, w, h)
      surround(base, trim, x, y, z, w, h, 0.153, z - 0.037, true)
      base.box(trim, x, y + h / 2 + 0.108, z / 2, w + 0.478, 0.216, z + 0.133)
      base.box(stone, x, y - h / 2 - 0.087, 0.14, w + 0.433, 0.178, 0.336)
      panel(base, casing, x, y, 0.086, 0.072, h)
      panel(base, casing, x, y + h / 2 - 0.602, 0.079, w, 0.071)
      for (const k of [-1, 1]) {
        panel(d, casing, x + k * (w / 2 - 0.048), y, 0.071, 0.082, h)
        if (door) {
          panel(d, 0x243b43, x + k * 0.398, 1.872, 0.072, 0.559, 1.192)
          d.box(brass, x + k * 0.103, 1.247, 0.131, 0.059, 0.268, 0.041)
        }
      }
      if (i) continue
      const l = x - w / 2,
        r = x + w / 2
      const a = j === -1 ? -depth / 2 + 0.402 : r - bay
      const pier = (left: number, right: number) => {
        panel(base, 0x907b66, (left + right) / 2, 2.221, 0.017, right - left, 3.408)
        ashlar(d, stone, left, right, 0.517, 3.925, 0.017, 8, 0.878)
      }
      pier(a, l)
      if (j === 1) pier(r, depth / 2 - 0.402)
      ashlar(d, stone, l, r, 3.399, 3.925, 0.005, 1, 0.812)
      if (!door) {
        ashlar(d, stone, l, r, 0.518, 0.817, 0.009, 1, 0.772)
        for (let k = -4; k <= 4; k++) panel(d, iron, x + k * 0.174, 1.17, 0.251, 0.039, 0.427)
        d.box(iron, x, 1.399, 0.247, 1.779, 0.053, 0.062)
      }
    }
  }
  for (const k of [-1, 1]) {
    const u = k * (depth / 2 - 0.209)
    base.box(stone, u, (head + start) / 2, 0.062, 0.403, head - start, 0.15)
    ashlar(d, trim, u - 0.194, u + 0.194, start, head, 0.137, Math.ceil((head - start) / 0.465), 0.778)
  }
  for (const batch of [base, d]) {
    for (let i = batch === base ? first : fine; i < batch.p.length; i += 3) {
      const u = batch.p[i] ?? 0
      batch.p[i] = side * (width / 2 + (batch.p[i + 2] ?? 0))
      batch.p[i + 2] = -depth / 2 - side * u
    }
  }
}

export function dormer(base: Batch, detail: Batch, x: number, y: number, trim: number, slate: number) {
  const peak: Point = [x, y + 2.161, 0.239]
  const ridge: Point = [x, y + 2.161, -3.27]
  base.box(slate, x, y + 0.763, -1.32, 1.537, 1.526, 2.409)
  surround(base, trim, x, y + 0.85, 0.095, 1.063, 1.167, 0.147, 0.194)
  panel(base, 0x203441, x, y + 0.85, -0.099, 1.063, 1.167)
  base.box(trim, x, y + 1.473, 0, 1.674, 0.158, 0.319)
  base.face(trim, [x - 0.859, y + 1.501, 0.111], [x + 0.859, y + 1.501, 0.111], [x, y + 2.159, 0.111])
  for (const d of [-1, 1]) {
    const u = x + d * 0.92
    const eave: Point = [u, y + 1.513, 0.239]
    base.face(slate, eave, peak, ridge, [u, y + 1.513, -3.27])
    detail.pole(0x7d776d, eave, peak, 0.084, 0.08, 4)
    detail.box(0x717270, x + d * 0.732, y + 0.837, -0.05, 0.126, 1.34, 0.237)
  }
  panel(detail, trim, x, y + 0.844, -0.061, 0.062, 1.166)
  panel(detail, trim, x, y + 1.077, -0.058, 1.065, 0.058)
  detail.box(0x686b66, x, y + 0.211, 0.034, 1.534, 0.088, 0.359)
}
