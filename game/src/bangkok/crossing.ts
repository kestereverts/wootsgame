import { crossingSetback, kerb } from '../simulation/avenue.ts'
import { hz } from '../simulation/harvest.ts'

export const gateX = kerb + 0.36
export const mastInset = 0.71
export const pivotY = 1.251
export const armLength = 12.24
export const openAngle = 82
export const lampY = 2.79
export const lampZ = crossingSetback - 0.24
export const lampOffset = 0.448

// A signed phase identifies the lit lens in both the geometry and the light volume.
export function warningPhase(ticks: number) {
  return Math.floor(ticks / (hz * 0.55)) % 2 ? 1 : -1
}
