import { angle } from './articulation.ts'

export const halfRoad = 6.4
export const stopBox = { width: 3.39, start: -8, end: 14 }
export const bridgeZ = -254
export const bridgeStart = 90
export const bridgeEnd = 338
export const stopNames = ['Boulangerie', 'Ville Haute', 'Avenue de la Liberté', 'Gare Centrale'] as const
export const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

export function elevation(x: number, z: number) {
  // The two plateaux meet at the level bridge deck. All four platforms are on level ground.
  if (x < bridgeEnd) return 6 + 10 * smooth((z + 135) / 228) + 6 * smooth((-z - 176) / 60)
  return (
    12 -
    7 * smooth((x - 350) / 140) -
    6 * smooth((z + 222) / 108) +
    8 * smooth((z + 49) / 185) -
    5 * smooth((z - 274) / 105)
  )
}

export function bay(x: number, z: number) {
  return x > 490 && x < 570 ? 2.2 * smooth((52 - Math.abs(z + 82)) / 23) : 0
}

export type RoadPoint = { x: number; z: number; h: number; s: number }
type Bend = readonly [number, number, number?]
function road(knots: Bend[]) {
  const points: RoadPoint[] = []
  function line(x: number, z: number, h: number) {
    const prev = points.at(-1)
    if (!prev) {
      points.push({ x, z, h, s: 0 })
      return
    }
    const dx = x - prev.x,
      dz = z - prev.z
    const length = Math.hypot(dx, dz)
    const n = Math.ceil(length / 3)
    for (let i = 1; i <= n; i++)
      points.push({ x: prev.x + (dx * i) / n, z: prev.z + (dz * i) / n, h, s: prev.s + (length * i) / n })
  }
  const first = knots[0],
    last = knots.at(-1)
  if (!first || !last) throw new Error('Empty road')
  let h = 0
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i],
      b = knots[i + 1],
      c = knots[i + 2]
    if (!a || !b) throw new Error('Missing road vertex')
    h = Math.atan2(b[0] - a[0], a[1] - b[1])
    if (!i) line(a[0], a[1], h)
    if (!c) break
    const delta = angle(Math.atan2(c[0] - b[0], b[1] - c[1]) - h)
    const radius = b[2] ?? 32
    const inset = radius * Math.tan(Math.abs(delta) / 2)
    const x = b[0] - Math.sin(h) * inset,
      z = b[1] + Math.cos(h) * inset
    const prev = points.at(-1)
    if (prev && (x - prev.x) * Math.sin(h) - (z - prev.z) * Math.cos(h) < -0.001)
      throw new Error('Overlapping street curves')
    line(x, z, h)
    const count = Math.ceil((Math.abs(delta) * radius) / 2.5),
      r = Math.sign(delta) * radius
    for (let j = 1; j <= count; j++) {
      const dir = h + (delta * j) / count
      line(x + r * (Math.cos(h) - Math.cos(dir)), z + r * (Math.sin(h) - Math.sin(dir)), dir)
    }
  }
  line(last[0], last[1], h)
  return points
}

// Both alignments meet on tangents, so a driver can choose a street after leaving Ville Haute.
export const approach = road([
  [0, 164],
  [0, 18, 68],
  [-10, -14, 61],
  [-10, -59, 37],
  [-48, -104, 42],
  [-48, -190],
])
export const shortWay = road([
  [-48, -190],
  [-48, -221, 26],
  [-7, -221, 23],
  [30, bridgeZ, 22],
  [90, bridgeZ],
])
export const boulevard = road([
  [-48, -190],
  [-48, -339, 50],
  [41, -339, 38],
  [41, bridgeZ, 40],
  [90, bridgeZ],
])
export const avenue = road([
  [90, bridgeZ],
  [535, bridgeZ, 60],
  [535, 46, 74],
  [655, 127, 64],
  [655, 256, 42],
  [498, 256, 34],
  [498, 416, 30],
  [700, 416],
])
export const streets = [approach, shortWay, boulevard, avenue]
export const roadLength = (path: RoadPoint[]) => path.at(-1)?.s ?? 0

export function pointAt(path: RoadPoint[], s: number, side = 0, out: RoadPoint = { x: 0, z: 0, h: 0, s: 0 }) {
  let l = 0,
    r = path.length - 1
  while (r > l + 1) {
    const m = (l + r) >> 1
    if ((path[m]?.s ?? 0) <= s) l = m
    else r = m
  }
  const a = path[l],
    b = path[r]
  if (!a || !b) throw new Error('Empty road')
  const f = (s - a.s) / (b.s - a.s)
  out.s = s
  out.h = a.h + angle(b.h - a.h) * f
  out.x = a.x + (b.x - a.x) * f + side * Math.cos(out.h)
  out.z = a.z + (b.z - a.z) * f + side * Math.sin(out.h)
  return out
}

export function offset(p: RoadPoint, side: number, forward = 0): RoadPoint {
  const c = Math.cos(p.h),
    s = Math.sin(p.h)
  return { x: p.x + c * side + s * forward, z: p.z + s * side - c * forward, h: p.h, s: p.s + forward }
}

type Segment = { a: RoadPoint; dx: number; dz: number; inv: number; street: number; path: RoadPoint[] }
const bins = new Map<number, Segment[]>()
function bin(x: number, z: number) {
  return Math.floor(x / 16) * 2048 + Math.floor(z / 16)
}
for (const [street, path] of streets.entries()) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    if (!a || !b) continue
    const dx = b.x - a.x,
      dz = b.z - a.z
    const seg = { a, dx, dz, inv: 1 / (dx * dx + dz * dz), street, path }
    for (let m = -2; m <= 2; m++)
      for (let n = -2; n <= 2; n++) {
        const key = bin(a.x + m * 16, a.z + n * 16)
        let list = bins.get(key)
        if (!list) {
          list = []
          bins.set(key, list)
        }
        list.push(seg)
      }
  }
}

export function roadDistance(
  x: number,
  z: number,
  out?: RoadPoint & { street?: number },
  exclude?: RoadPoint[],
) {
  let best = Infinity
  const list = bins.get(bin(x, z))
  if (!list) return best
  for (let i = 0; i < list.length; i++) {
    const seg = list[i]
    if (!seg || seg.path === exclude) continue
    const u = x - seg.a.x,
      v = z - seg.a.z
    const f = Math.max(0, Math.min(1, (seg.dx * u + seg.dz * v) * seg.inv))
    const a = u - f * seg.dx,
      b = v - f * seg.dz,
      d = a * a + b * b
    if (d < best) {
      best = d
      if (out) {
        if ('street' in out) out.street = seg.street
        out.x = x - a
        out.z = z - b
        out.h = Math.atan2(seg.dx, -seg.dz)
        out.s = seg.a.s + f / Math.sqrt(seg.inv)
      }
    }
  }
  return Math.sqrt(best)
}

function platform(index: number, x: number, z: number, h: number, height: number) {
  const p = { x, z, h, s: 0 }
  roadDistance(x, z, p)
  const edge = halfRoad + bay(x, z)
  return {
    ...offset(p, edge - 1.42),
    index,
    edge,
    height,
    kerb: offset(p, edge),
    name: stopNames[index] ?? '',
  }
}
export const stops = [
  platform(0, 0, 112, 0, 0.12),
  platform(1, -48, -156, 0, 0.18),
  platform(2, 535, -82, Math.PI, 0.16),
  platform(3, 612, 416, Math.PI / 2, 0.22),
] as const
export const parked = offset(stops[3], 0, -47)

export function route(viaBoulevard: boolean) {
  const path: RoadPoint[] = []
  let length = 0
  for (const street of [approach, viaBoulevard ? boulevard : shortWay, avenue]) {
    for (const p of street) if (!path.length || p.s > 0) path.push({ ...p, s: p.s + length })
    length += roadLength(street)
  }
  return path
}
