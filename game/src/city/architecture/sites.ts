import { avenue, elevation, pointAt } from '../../simulation/streets.ts'
import type { Site } from '../../world/mesh.ts'
import type { District } from '../district.ts'
import { railX, railZ } from '../timetable.ts'
import { trackLength } from './track.ts'

export const rotonde = { x: 689, z: 240, radius: 26 } as const
export const hall = { x: 504, z: 235, h: -0.62, width: 28, depth: 12 } as const
export const hotel = { x: 646, z: 275.4, h: 2.619, width: 32, depth: 13 } as const
const courts = [hall, hotel]
export const beds = [-9.428, 7.817]
export const bedOffset = 13.176

export const lindens = [
  [972, -16, 0.764],
  [982, -16, 0.877],
  [994, -16, 0.896],
  [1121, 18, 0.923],
  [1132, 18, 0.842],
  [1196, -16, 1.052],
  [1215, -16, 0.879],
] as const

export function plantCourts(groups: Map<number, Site[]>, shrubs: Site[]) {
  for (const [s, offset, scale] of lindens) {
    const { x, z } = pointAt(avenue, s, offset)
    const k = Math.floor(x / 217) * 100 + Math.floor(z / 217)
    const sites = groups.get(k) ?? []
    sites.push([x, elevation(x, z) - 0.137, z, scale, scale * 1.19, s])
    groups.set(k, sites)
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5
      shrubs.push([x + 0.81 * Math.cos(a), elevation(x, z) + 0.403, z + 0.81 * Math.sin(a), 0.074, 0.049, a])
    }
  }
  for (const dir of [-1, 1])
    for (const dz of beds)
      for (let j = -5; j <= 5; j++) {
        const x = railX + dir * bedOffset + 0.389 * j,
          z = railZ + dz
        shrubs.push([x, elevation(x, z) + 0.452, z, 0.119, 0.079 + 0.017 * Math.cos(x * 13.48), j * 2.3])
      }
}

export function beyondCourt(city: District, [x, y, z, w, h]: Site, crownRadius: number) {
  const reach = crownRadius * w
  if (Math.abs(z - railZ) < 4.65 + reach && Math.abs(x - railX) < trackLength / 2 + reach) return false
  if (x < 434 || x > 727 || z < 162 || z > 426) return true
  if (Math.hypot(x - rotonde.x, z - rotonde.z) < rotonde.radius + 3.8) return false
  for (const site of courts) {
    const u = x - site.x,
      v = z - site.z
    const d = v * Math.cos(site.h) - u * Math.sin(site.h)
    if (
      d > -site.depth - 3 &&
      d < 15 &&
      Math.abs(u * Math.cos(site.h) + v * Math.sin(site.h)) < site.width / 2 + 3
    )
      return false
  }
  if (z > 219 && z < 295 && (x < 493 || x > 606)) {
    const b = city.lot(x, z)
    b.pole(0x584735, [x, y - 0.94, z], [x, y + 6.1 * h, z], w * 0.226, w * 0.077, 5)
    for (let j = 0; j < 3; j++) {
      const a = j * 2.064 + x
      b.pole(
        0x554331,
        [x, y + 1.916 * h, z],
        [x + w * 1.975 * Math.cos(a), y + h * 5.436, z + w * 1.975 * Math.sin(a)],
        0.142 * w,
        0.064,
        4,
      )
    }
  }
  return true
}
