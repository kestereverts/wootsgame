import { crossingSetback, crossingTime, kerb } from '../simulation/avenue.ts'
import { hz } from '../simulation/harvest.ts'

export const gateX = kerb + 0.36
export const mastInset = 0.71
export const pivotY = 1.251
export const armLength = 12.24
export const openAngle = 82
export const flexBit = 128
export const lampY = 2.79
export const lampZ = crossingSetback - 0.24
export const lampOffset = 0.448

const descent = 3.8
const lift = 2.45

// Carry a third of cruising speed into the stop, then let the drive recoil.
function stroke(t: number, up: boolean) {
  if (t <= 0) return 0
  const travel = up ? lift : descent
  const start = up ? 0.18 : 1.05
  const brake = up ? 0.82 : 0.44
  const run = travel - (start + brake) / 2
  if (t < start) {
    const u = t / start
    if (up) return (t * (u * u * (1 - 0.5 * u) + 1.09 * (1 - u) ** 4)) / run
    // Integrate a positive speed: 28% sustained, a fading kick and a growing pull.
    // At u = 1 this covers half the ramp distance and joins cruise at full speed.
    return (start * (0.28 * u + 0.04 * (1 - (1 - u) ** 13) + 0.18 * u ** 4)) / run
  }
  const left = travel - t
  if (left <= 0) return 1 + (0.26 * left * Math.max(0, 1 + left / 0.34) ** 2) / run
  if (left < brake) return 1 - (left * (2 + (left / brake) ** 3)) / (6 * run)
  return (t - start / 2) / run
}

// Absolute ticks keep the drive and flexible span aligned after a replay seek.
function elapsed(phase: number) {
  return (phase < crossingTime ? phase + descent * hz : phase - crossingTime) / hz
}

export function gateAngle(phase: number) {
  const up = phase >= crossingTime
  const fraction = stroke(elapsed(phase), up)
  return openAngle * (up ? fraction : 1 - fraction)
}

// The tip lags when the drive engages and carries on in the direction of travel at impact.
export function tipOffset(phase: number) {
  const up = phase >= crossingTime
  const t = elapsed(phase)
  const stop = t - (up ? lift : descent)
  const age = stop < 0 ? t : stop
  if (age <= 0 || age >= 0.91) return 0
  // On release the descending arm takes up the load once. A return swing here
  // can cancel the drive's motion at the tip.
  if (!up && stop < 0) return 2.2 * t * Math.max(0, 1 - t / 0.36) ** 4
  const impulse = stop < 0 ? -0.116 : up ? 0.22 : 0.191
  return (up ? impulse : -impulse) * Math.sin(19.2 * age) * (1 - age / 0.91) ** 3
}

// End-loaded cantilever. Both the vertex and light-volume shaders use the same local displacement.
export const bending = `
uniform armCurve: vec2f;
fn deflection(x: f32) -> f32 {
  return x * x * (uniform.armCurve.x + x * uniform.armCurve.y);
}
`

// A signed phase identifies the lit lens in both the geometry and the light volume.
export function warningPhase(ticks: number) {
  return Math.floor(ticks / (hz * 0.55)) % 2 ? 1 : -1
}
