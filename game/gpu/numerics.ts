import { d, std, tgpu } from 'typegpu'

// Numerical domains shared by the WGSL of every job. Each helper names the domain it
// protects and is only correct for values defined in that domain. See docs/SHADERS.md.

/** A value painted per vertex in [0, 1], read after MSAA may have extrapolated it. */
export const painted = tgpu.fn(
  [d.f32],
  d.f32,
)((value) => {
  'use gpu'
  return std.saturate(value)
})

export const painted3 = tgpu.fn(
  [d.vec3f],
  d.vec3f,
)((value) => {
  'use gpu'
  return std.saturate(value)
})

export const painted4 = tgpu.fn(
  [d.vec4f],
  d.vec4f,
)((value) => {
  'use gpu'
  return std.saturate(value)
})

/** Linear HDR light, never negative. Values above 1 pass through unchanged. */
export const radiance = tgpu.fn(
  [d.vec3f],
  d.vec3f,
)((value) => {
  'use gpu'
  return std.max(value, d.vec3f(0))
})

/**
 * A unit vector, or fallback when value is too short to normalise. select evaluates both
 * operands, so inverseSqrt never sees zero.
 */
export const normalizeOr = tgpu.fn(
  [d.vec3f, d.vec3f],
  d.vec3f,
)((value, fallback) => {
  'use gpu'
  const length2 = std.dot(value, value)
  return std.select(fallback, std.mul(value, std.inverseSqrt(std.max(length2, 1e-12))), length2 > 1e-12)
})
