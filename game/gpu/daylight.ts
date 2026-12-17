import { d, std, tgpu } from 'typegpu'

// The dawn sky, sun rays and aerial perspective shared by Gutland and Line 10. Texture
// sampling, the shadow and mist marches and the preprocessor switches stay in the chunks.

/**
 * Panorama coordinates (u, v) and the back-seam blend for a view direction. At the zenith
 * the azimuth is undefined; it is taken as 0 there, where the zenith colour covers the sky.
 * A vertical sun has no heading; (0, 1) is used then. The degenerate inputs are replaced
 * before atan2 and normalize, because select evaluates both operands.
 */
export const skyCoordinates = tgpu.fn(
  [d.vec3f, d.vec3f],
  d.vec3f,
)((dir, sun) => {
  'use gpu'
  const heading = std.normalize(std.select(sun.xz, d.vec2f(0, 1), std.dot(sun.xz, sun.xz) < 1e-12))
  const across = std.dot(dir.xz, d.vec2f(-heading.y, heading.x))
  const along = std.dot(dir.xz, heading)
  const pole = across * across + along * along < 1e-12
  const azimuth = std.atan2(std.select(across, 0, pole), std.select(along, 1, pole))
  const u = 0.5 + azimuth * (0.245 - 0.0088 * azimuth * azimuth)
  const v = 0.164 + (std.asin(std.clamp(dir.y, -1, 1)) - std.asin(sun.y)) * 0.91
  const edge = std.smoothstep(2.5, 3.14, std.abs(azimuth))
  return d.vec3f(u, v, edge)
})

/** Blend the sampled clouds with the warm horizon and the zenith, feathering the seam and pole. */
export const heavensColour = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f, d.f32, d.f32],
  d.vec3f,
)((clouds, dir, sun, v, edge) => {
  'use gpu'
  const horizon = std.mix(
    d.vec3f(0.79, 0.62, 0.53),
    d.vec3f(0.99, 0.74, 0.46),
    std.pow(std.max(std.dot(dir, sun), 0), 6),
  )
  const zenith = d.vec3f(0.16, 0.29, 0.45)
  const high = std.mix(clouds, zenith, std.smoothstep(0.7, 1.15, v))
  const seamed = std.mix(high, std.mix(horizon, zenith, std.smoothstep(0, 0.78, dir.y)), edge)
  return std.mix(horizon, seamed, std.smoothstep(-0.02, 0.105, dir.y))
})

/**
 * Angular bands through gaps in the clouds, converging on the sun. Looking straight at the sun
 * the band angle is undefined; it is taken as 0 there. A vertical sun uses the side axis
 * (-1, 0), matching skyCoordinates. Degenerate inputs are replaced before atan2 and normalize.
 */
export const sunRays = tgpu.fn(
  [d.vec3f, d.vec3f, d.f32],
  d.f32,
)((dir, sun, time) => {
  'use gpu'
  const across = d.vec2f(-sun.z, sun.x)
  const side = std.dot(
    dir.xz,
    std.normalize(std.select(across, d.vec2f(-1, 0), std.dot(across, across) < 1e-12)),
  )
  const below = sun.y - dir.y
  const aligned = side * side + below * below < 1e-12
  const theta = std.atan2(std.select(side, 0, aligned), std.select(below, 1, aligned))
  const phase = theta + 0.023 * std.sin(time * 0.12)
  const bands =
    0.52 +
    0.19 * std.sin(phase * 17) +
    0.13 * std.cos(phase * 31) +
    0.1 * std.sin(phase * 47) +
    0.06 * std.sin(phase * 103)
  return (
    std.smoothstep(0.18, 1, bands) *
    std.smoothstep(0.72, 0.99, std.dot(dir, sun)) *
    (1 - std.smoothstep(sun.y - 0.08, sun.y + 0.05, dir.y))
  )
})

/** Gutland haze along a view path: (path beyond 11 m, veil opacity, valley weight). */
export const fieldHaze = tgpu.fn(
  [d.f32, d.f32],
  d.vec3f,
)((distanceToEye, height) => {
  'use gpu'
  const path = std.max(0, distanceToEye - 11)
  const low = std.exp(-std.max(height, 0) * 0.078)
  const valley = std.smoothstep(82, 230, path)
  const veil = 1 - std.exp(-path * (0.00151 + 0.00214 * low + 0.00127 * valley))
  return d.vec3f(path, veil, valley)
})

/**
 * Gutland aerial perspective: blend towards the distance colour, warm valley pools and the
 * amber forward scatter. lightPath is the sunlit fraction of the path from the shadow march.
 */
export const fieldAir = tgpu.fn(
  [d.vec3f, d.f32, d.vec3f, d.f32, d.f32, d.f32],
  d.vec3f,
)((color, sunward, haze, height, noise, lightPath) => {
  'use gpu'
  const facingSun = std.pow(sunward, 9)
  const pool = haze.z * (1 - std.smoothstep(11, 46, height)) * (0.52 + 0.72 * noise)
  const distance = std.add(
    std.mix(d.vec3f(0.146, 0.211, 0.321), d.vec3f(0.283, 0.273, 0.285), facingSun),
    std.mul(d.vec3f(0.37, 0.302, 0.211), pool),
  )
  const forwardScatter = (0.14 * facingSun + 0.88 * std.pow(sunward, 29)) * std.smoothstep(2, 123, haze.x)
  const scattered = std.mul(
    std.mul(d.vec3f(1, 0.549, 0.179), forwardScatter),
    0.055 + 0.945 * lightPath * lightPath,
  )
  return std.add(std.add(std.mix(color, distance, haze.y), scattered), d.vec3f(0.002, 0.003, 0.006))
})

export const CityHaze = d.struct({ depth: d.f32, intoSun: d.f32, color: d.vec3f })

/** Line 10 aerial perspective before the mist bank: layered haze and low pools in the valley. */
export const cityHaze = tgpu.fn(
  [d.vec3f, d.f32, d.vec3f, d.vec3f, d.f32, d.f32],
  CityHaze,
)((color, rangeToEye, ray, sun, height, pier) => {
  'use gpu'
  const depth = std.max(0, rangeToEye - 8)
  const intoSun = std.pow(std.max(0, std.dot(ray, sun)), 6)
  const layers = std.smoothstep(56, 305, depth)
  const mist = (1 - std.exp(-depth * (0.00076 + layers * 0.00093 + 0.00029 * intoSun))) * (1 - 0.62 * pier)
  const low = 1 - std.smoothstep(-66, -21, height)
  const pool = low * (1 - std.exp(-depth * 0.009)) * (1 - 0.49 * pier)
  const veil = std.add(
    std.mix(d.vec3f(0.128, 0.182, 0.276), d.vec3f(0.475, 0.358, 0.269), intoSun),
    std.mul(d.vec3f(0.13, 0.135, 0.17), pool),
  )
  return CityHaze({ depth, intoSun, color: std.mix(color, veil, std.clamp(mist + 0.49 * pool, 0, 0.94)) })
})

/** Line 10 sun glow and rays through the haze. sunPath is the sunlit fraction from the shadow march. */
export const citySunlight = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f, d.f32, d.f32, d.f32, d.f32, d.f32],
  d.vec3f,
)((color, ray, sun, intoSun, shafts, depth, sunPath, pier) => {
  'use gpu'
  const glow = std.pow(std.max(0, std.dot(ray, sun)), 49)
  const light = 0.06 * intoSun + glow * 0.113 + intoSun * 0.176 * shafts
  const tinted = std.mul(
    std.mul(std.mul(d.vec3f(1, 0.51, 0.224), light), std.smoothstep(1, 92, depth)),
    sunPath,
  )
  return std.add(std.add(color, std.mul(tinted, 1 - 0.62 * pier)), d.vec3f(0.002, 0.003, 0.006))
})
