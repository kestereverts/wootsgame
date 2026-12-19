import {
  approach,
  avenue,
  boulevard,
  bridgeEnd,
  bridgeStart,
  elevation,
  offset,
  pointAt,
  type RoadPoint,
  roadDistance,
  roadLength,
  streets,
} from '../../simulation/streets.ts'
import { Batch, draw, only, type Point, type Site } from '../../world/mesh.ts'
import type { District } from '../district.ts'
import { lampKit, mount, wingMount } from './lantern.ts'

const iron = 0x2d3a3b

function install(city: District, name: string, model: Batch, sites: Site[], near: boolean) {
  const mesh = model.mesh(city.app)
  const span = near ? 82 : 164
  const groups = new Map<number, Site[]>()
  for (const site of sites) {
    const key = Math.floor(site[0] / span) * 100 + Math.floor(site[2] / span)
    const list = groups.get(key) ?? []
    list.push(site)
    groups.set(key, list)
  }
  for (const [key, list] of groups) {
    const e = draw(city.app, `${name} · ${key}`, mesh, city.light.lantern, !near, list)
    only(e, city.detail)
    const bounds = e.render?.meshInstances[0]?.aabb
    if (!bounds) throw new Error('Missing lamp bounds')
    // Keep detail along a narrow pavement from reaching the next street.
    const { center, halfExtents } = bounds
    city.groups.push({
      entity: e,
      x: center.x,
      z: center.z,
      ...(near ? { halfExtents } : { radius: Math.hypot(halfExtents.x, halfExtents.z) }),
      range: near ? 43 : 395,
      shadow: !near,
    })
  }
}

function arms(b: Batch, d: Batch, side: number) {
  const points: Point[] = [
    [0, 3.49, 0],
    [side * 0.289, 3.432, 0],
    [side * 0.548, 3.473, 0],
    [side * 0.739, 3.612, 0],
    [side * 0.837, 3.728, 0],
  ]
  for (let j = 1; j < points.length; j++) {
    const start = points[j - 1],
      end = points[j]
    if (start && end) b.pole(iron, start, end, 0.059, 0.054, 6)
  }
  b.pole(iron, [0, 3.139, 0], [side * 0.548, 3.47, 0], 0.039, 0.037, 5)
  let prev: Point = [0, 3.937, 0]
  for (let j = 0; j < 17; j++) {
    const a = j * 0.398
    const r = 0.291 - j * 0.013
    const p: Point = [side * (0.353 - r * Math.cos(a)), 3.737 + r * Math.sin(a), 0]
    d.pole(iron, prev, p, 0.024, 0.022, 5)
    prev = p
  }
  d.pole(0x9a7753, [side * 0.327, 3.714, -0.058], [side * 0.327, 3.714, 0.058], 0.067, 0.067, 8)
}

// Longitudinal adjustments in metres, by post pair (left, right). Clear
// benches, bins and tree crowns without narrowing the footway.
const offsets = new Map<RoadPoint[], Record<number, readonly [number, number]>>([
  [boulevard, { 1: [0, -0.6], 6: [0, 1] }],
  [
    avenue,
    { 10: [1.55, -1], 12: [0, 1.55], 19: [0.6, 0], 20: [-4.6, 0], 23: [0, -1], 31: [-1.55, 0], 37: [1, 0] },
  ],
])

export function lampSites() {
  const sites: Site[] = []
  for (const path of streets)
    for (let i = 0, d = 11; d < roadLength(path); i++, d += 32.35) {
      const p = pointAt(path, d)
      const bridge = path === avenue && p.x >= bridgeStart && p.x <= bridgeEnd
      for (const sign of [-1, 1]) {
        if (path === avenue && sign === -1 && p.z >= 415 && Math.abs(p.x - 610) < 17) continue
        if (path === approach && sign === 1 && p.z > -125 && p.z < 93) continue
        if (path === avenue && p.x > 490 && p.x < 539 && p.z < 0 && p.z > -160 && sign === 1) continue
        const shift = offsets.get(path)?.[i]?.[sign === -1 ? 0 : 1] ?? 0
        const base = shift ? pointAt(path, d + shift) : p
        const pos = offset(base, sign * (bridge ? 7.51 : 7.18))
        if (path === approach && p.z >= -43 && p.z < 84) continue
        if (
          roadDistance(pos.x, pos.z) < 7.04 ||
          (sign === 1 &&
            Math.min(
              Math.hypot(pos.x - 5, pos.z - 112),
              Math.hypot(pos.x + 43, pos.z + 156),
              Math.hypot(pos.x - 612, pos.z - 421),
            ) < 19)
        )
          continue
        sites.push([pos.x, elevation(pos.x, pos.z) + 0.114, pos.z, 1, 1, base.h])
      }
    }
  return sites
}

export function lamps(city: District) {
  const { shaft, trim, head, fittings } = lampKit()
  city.place(head, 0, mount, 0, 0, false, shaft)
  city.place(fittings, 0, mount, 0, 0, true, trim)
  const square: Site[] = []
  for (const x of [-10.781, 29.24, 57.874, 80.145])
    square.push([x, 12.06, x < 32 ? -353.908 : -333.55, 1, 1, 0])
  const posts = lampSites().concat(square)
  install(city, 'Cast iron lamps', shaft, posts, false)
  install(city, 'Lantern fittings', trim, posts, true)
  const candelabra = new Batch(),
    detail = new Batch()
  for (const side of [-1, 1]) {
    arms(candelabra, detail, side)
    city.place(head, side * 0.837, wingMount, 0, 0, false, candelabra)
    city.place(fittings, side * 0.837, wingMount, 0, 0, true, detail)
  }
  install(city, 'Cast iron lamps · arms', candelabra, square, false)
  install(city, 'Lantern fittings · arms', detail, square, true)
}
