import { railEnd, railX } from '../simulation/field.ts'
import { lane } from './layout.ts'

const offset = 4.8
const bendStart = railEnd - 10
const radius = 10 + offset
const bendX = railX(1, -bendStart) + offset - radius
const junction = lane(-bendStart - radius)
const barnZ = 96

export const roadHalfWidth = 2.15

export function roadDistance(x: number, z: number) {
  if (z < -bendStart) {
    if (x < bendX) return Math.hypot(Math.min(0, x - junction), z + bendStart + radius)
    return Math.abs(Math.hypot(x - bendX, z + bendStart) - radius)
  }
  if (z <= bendStart) return Math.abs(x - railX(1, z) - offset)

  const start = railX(1, bendStart) + offset
  const t = Math.min(1, (z - bendStart) / (barnZ - bendStart))
  const centre = start + (43 - start) * t * t * (3 - 2 * t)
  return Math.hypot(x - centre, Math.max(0, z - barnZ))
}
