import { d, std, tgpu } from 'typegpu'

const pi = Math.PI

// Evaluate on the final unit normal, before branching on a finish or a light.
export const normalVariance = tgpu.fn(
  [d.vec3f],
  d.f32,
)((n) => {
  'use gpu'
  const dx = std.dpdx(n)
  const dy = std.dpdy(n)
  return 0.18 * (std.dot(dx, dx) + std.dot(dy, dy))
})

// GGX alpha is perceptual roughness squared. Add a bounded footprint in alpha².
export const filteredRoughness = tgpu.fn(
  [d.f32, d.f32],
  d.f32,
)((roughness, variance) => {
  'use gpu'
  const alpha = roughness * roughness
  const width = std.clamp(variance, 0, 0.032)
  return std.sqrt(std.sqrt(std.min(1, alpha * alpha + width)))
})

export const specularVisibility = tgpu.fn(
  [d.f32, d.f32, d.f32],
  d.f32,
)((noV, openness, roughness) => {
  'use gpu'
  if (openness >= 1) {
    return d.f32(1)
  }
  const ao = std.saturate(openness)
  const exponent = std.exp2(-16 * roughness - 1)
  return std.saturate(std.pow(std.saturate(noV) + ao, exponent) - 1 + ao)
})

// Fraction of slope power lost to minification along the major footprint
// axis. The gradients already include the material's repeat and texel scale.
export const slopeVariance = tgpu.fn(
  [d.vec2f, d.vec2f, d.f32],
  d.f32,
)((dx, dy, power) => {
  'use gpu'
  const span2 = std.max(std.dot(dx, dx), std.dot(dy, dy))
  return power * (1 - 1 / (1 + span2))
})

export const microShadow = tgpu.fn(
  [d.f32, d.f32],
  d.f32,
)((noL, openness) => {
  'use gpu'
  const aperture = 2 * openness * openness
  return std.saturate(std.saturate(noL) + aperture - 1)
})

export const layerFill = tgpu.fn(
  [d.f32, d.f32, d.f32],
  d.f32,
)((level, relief, feather) => {
  'use gpu'
  return std.smoothstep(relief - feather, relief + feather, level)
})

// Directional GGX with height-correlated Smith visibility. The distribution is
// wider across the grooves. Both axes include the finite angular light radius.
export const brushedSpecular = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f, d.vec3f, d.f32, d.f32, d.f32],
  d.f32,
)((n, v, l, grain, roughness, strength, radius) => {
  'use gpu'
  const sum = std.add(v, l)
  const noL = std.saturate(std.dot(n, l))
  const noV = std.saturate(std.dot(n, v))
  if (noL <= 0 || noV <= 0 || std.dot(sum, sum) < 1e-10) {
    return d.f32(0)
  }
  const h = std.normalize(sum)
  const perpendicular = std.cross(n, grain)
  const len2 = std.dot(perpendicular, perpendicular)
  const spare = std.select(d.vec3f(0, 1, 0), d.vec3f(1, 0, 0), std.abs(n.y) > 0.9)
  const t = std.normalize(std.select(std.cross(n, spare), perpendicular, len2 > 1e-6))
  const b = std.cross(n, t)
  const alpha = roughness * roughness
  const narrow2 = std.max(0.0004, alpha * alpha + radius * radius)
  const wide2 = std.min(1, narrow2 + 0.17 * strength * strength * std.smoothstep(0, 0.12, len2))
  const widths = std.sqrt(d.vec2f(wide2, narrow2))
  const slope = std.div(d.vec2f(std.dot(t, h), std.dot(b, h)), widths)
  const noH = std.saturate(std.dot(n, h))
  const weight = std.dot(slope, slope) + noH * noH
  const distribution = 1 / (pi * widths.x * widths.y * weight * weight)
  const view = std.mul(d.vec2f(std.dot(t, v), std.dot(b, v)), widths)
  const light = std.mul(d.vec2f(std.dot(t, l), std.dot(b, l)), widths)
  const masking = noL * std.length(d.vec3f(view, noV)) + noV * std.length(d.vec3f(light, noL))
  return (0.5 * distribution * noL) / std.max(0.0001, masking)
})

// Charlie distribution with Ashikhmin visibility, including the incident cosine.
export const fibreSheen = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f, d.f32],
  d.f32,
)((n, v, l, roughness) => {
  'use gpu'
  const sum = std.add(l, v)
  const inv = 1 / std.max(0.04, roughness * roughness)
  const noH = std.saturate(std.dot(n, sum) * std.inverseSqrt(std.max(1e-8, std.dot(sum, sum))))
  const noV = std.saturate(std.dot(n, v))
  const noL = std.saturate(std.dot(n, l))
  const distribution = ((2 + inv) * std.pow(1 - noH * noH, 0.5 * inv)) / (2 * pi)
  return (noL * distribution) / std.max(0.001, 4 * (noL + noV - noL * noV))
})

export const thinScatter = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f],
  d.f32,
)((n, v, l) => {
  'use gpu'
  const forward = std.saturate(-std.dot(v, l))
  const through = std.saturate(0.26 - std.dot(n, l))
  return through * (0.11 + 0.89 * forward * forward * forward)
})

// First interference order, air → oil → water. The lower interface has no
// phase reversal. Evaluate representative red, green and blue wavelengths in nm.
export const oilFilm = tgpu.fn(
  [d.f32, d.f32],
  d.vec3f,
)((noV, thickness) => {
  'use gpu'
  const cosine = std.saturate(noV)
  const path = 2 * thickness * std.sqrt(1.46 * 1.46 - 1 + cosine * cosine)
  const interference = std.cos(std.div(d.vec3f(2 * pi * path), d.vec3f(650, 530, 460)))
  const contrast = std.smoothstep(0.01, 0.22, cosine)
  return std.sub(d.vec3f(1 + 0.09 * contrast), std.mul(interference, 0.6 * contrast))
})
