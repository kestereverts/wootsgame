import { approach, avenue, halfRoad, offset, parked, type RoadPoint, smooth, stops } from './streets.ts'

export const approachRules = 15
// Leave a full road segment after the last two-door nose position. A collision
// halts at the previous tick, so the island must never double as a perfect brake.
export const stationIsland = 20

// Keep the baked streets and the four level boarding faces fixed. Only the right
// edge changes. Sample it at the same vertices as the carriageway mesh.
const widths = new Map<RoadPoint, number>()
export const approachWidths: ReadonlyMap<RoadPoint, number> = widths

function kerb(
  path: RoadPoint[],
  stop: (typeof stops)[number],
  from: number,
  to: number,
  width: (along: number) => number,
) {
  const c = Math.cos(stop.h),
    s = Math.sin(stop.h)
  const points = []
  for (const p of path) {
    const d = p.s - stop.s
    if (d < from || d > to) continue
    const w = width(d)
    widths.set(p, w)
    const edge = offset(p, w)
    const dx = edge.x - stop.kerb.x,
      dz = edge.z - stop.kerb.z
    points.push({ along: dx * s - dz * c, side: dx * c + dz * s })
  }
  const first = points[0],
    last = points.at(-1)
  if (!first || !last) throw new Error('Empty stop approach')
  return { origin: stop.kerb, c, s, points, begin: first.along, end: last.along }
}

const edges = [
  kerb(approach, stops[0], -53, -10, (d) => halfRoad - 0.94 * smooth((-d - 14) / 22)),
  kerb(approach, stops[1], -67, -10, (d) => halfRoad - 2.36 * smooth((d + 63) / 26) * smooth((-d - 13) / 17)),
  kerb(avenue, stops[2], -56, 56, (d) => halfRoad + 2.2 * smooth((d + 32) / 19) * smooth((33 - d) / 16)),
  kerb(
    avenue,
    stops[3],
    stationIsland - 5,
    stationIsland + 31,
    (d) => halfRoad - 2.82 * smooth((d - stationIsland) / 6) * smooth((stationIsland + 27 - d) / 13),
  ),
]

// Project onto the stop tangent, then intersect the actual straight mesh
// segments, including the inside of the bend where road station differs.
export function beyondApproach(x: number, z: number, distance: number, allowance: number) {
  if (distance < 3.5) return false
  for (const edge of edges) {
    const dx = x - edge.origin.x,
      dz = z - edge.origin.z
    if (Math.abs(dx) > 70 || Math.abs(dz) > 70) continue
    const along = dx * edge.s - dz * edge.c
    if (along < edge.begin || along > edge.end) continue
    const side = dx * edge.c + dz * edge.s
    if (side < -halfRoad) break
    let lo = 0,
      hi = edge.points.length - 1
    while (lo + 1 < hi) {
      const m = (lo + hi) >> 1
      if ((edge.points[m]?.along ?? 0) <= along) lo = m
      else hi = m
    }
    const a = edge.points[lo],
      b = edge.points[hi]
    if (!a || !b) break
    return side > a.side + ((b.side - a.side) * (along - a.along)) / (b.along - a.along) + allowance
  }
  return distance > halfRoad + allowance
}

export const entries = [
  offset(stops[0], -1.5, -34),
  offset(stops[1], -3.1, -35),
  offset(stops[2], -5, -47),
  offset(stops[3], -3.46, -52),
] as const

function parkedCar(along: number) {
  return { ...offset(stops[2].kerb, -3.44, along), half: 2.22, width: 0.92 }
}

export const avenueParking = [parkedCar(-41.4), parkedCar(-35.4), parkedCar(36.4), parkedCar(42.4)]
export const originalCoach = { ...parked, half: 5.7, width: 1.26 }
export const stationCoach = { ...offset(stops[3], -0.18, -36.8), half: 5.77, width: 1.28 }
