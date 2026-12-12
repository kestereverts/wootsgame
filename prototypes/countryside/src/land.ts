const { sin, cos, hypot } = Math
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function smooth(t: number) {
  const k = Math.max(0, Math.min(1, t))
  return k * k * (3 - 2 * k)
}
// Coordinates in metres, north towards -Z.
export const lane = (z: number) => 6 + 10 * sin(z * 0.039 + 0.5) + 3.6 * sin(z * 0.077 - 0.7)
export function elevation(x: number, z: number) {
  const d = hypot(x, z)
  return (
    1.7 * sin(x * 0.034 + z * 0.023) +
    1.2 * cos(z * 0.051 - x * 0.016) +
    2.6 * sin(x * 0.014 - z * 0.027) -
    0.018 * z +
    smooth((d - 75) / 205) *
      (17 + 13 * sin(x * 0.018 + z * 0.006) + 9 * cos(z * 0.028) + 7 * sin(0.026 * x - 0.02 * z)) +
    smooth((d - 220) / 285) * (26 + 20 * sin(0.024 * x + 0.014 * z) + 17 * sin(z * 0.023 - x * 0.017))
  )
}
export function inWheat(x: number, z: number) {
  return z > -56 && z < 97 && x > -109 && x < lane(z) - 4.5
}
export function tram(x: number, z: number) {
  const t = x + z * 0.12 + Math.sin(z * 0.06) * 1.8
  const gap = Math.abs(t - 16 * Math.round(t / 16))
  return Math.abs(gap - 1.08) < 0.21
}
export type Quality = 'low' | 'medium' | 'high'
export const profiles = {
  low: { pixels: 1_000_000, shadow: 1024, reach: 52, detail: 16 },
  medium: { pixels: 1_800_000, shadow: 1536, reach: 68, detail: 22 },
  high: { pixels: 2_700_000, shadow: 2048, reach: 88, detail: 28 },
}
export const scale = (w: number, h: number, dpr: number, quality: Quality) =>
  Math.min(dpr, 2, Math.sqrt(profiles[quality].pixels / (w * h)))
