import { d, std, tgpu } from 'typegpu'

// Box-filtered periodic lines for joints, grout and seams. Lines have period 1 and a width
// that is a fraction of the period, centred on integer coordinates. See docs/SHADERS.md.

/**
 * An antiderivative of a train of lines of the given width, zero at x = -width / 2
 * (so lineIntegral(0, width) = width / 2). Differences of it give the covered length.
 */
export const lineIntegral = tgpu.fn(
  [d.f32, d.f32],
  d.f32,
)((x, width) => {
  'use gpu'
  const shifted = x + 0.5 * width
  return std.floor(shifted) * width + std.min(std.fract(shifted), width)
})

/**
 * Mean line coverage over a pixel footprint (fwidth(x) or abs(dpdx(x)) + abs(dpdy(x))).
 * The footprint's sign is ignored and it is at least 1e-4 periods wide.
 */
export const lineCoverage = tgpu.fn(
  [d.f32, d.f32, d.f32],
  d.f32,
)((x, width, footprint) => {
  'use gpu'
  const w = std.clamp(width, 0, 1)
  // Integrate relative to the nearest period so large coordinates keep their precision.
  const local = x - std.floor(x)
  const half = 0.5 * std.max(std.abs(footprint), 1e-4)
  return std.clamp((lineIntegral(local + half, w) - lineIntegral(local - half, w)) / (2 * half), 0, 1)
})

/** Coverage of lines along both axes, each filtered over its own footprint. */
export const gridCoverage = tgpu.fn(
  [d.vec2f, d.vec2f, d.vec2f],
  d.f32,
)((p, width, footprint) => {
  'use gpu'
  const a = lineCoverage(p.x, width.x, footprint.x)
  const b = lineCoverage(p.y, width.y, footprint.y)
  return a + b - a * b
})
