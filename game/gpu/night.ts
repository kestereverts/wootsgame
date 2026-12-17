import { d, std, tgpu } from 'typegpu'

// Bangkok's monsoon sky, district haze and neon colour. The chunk keeps the texture sample,
// the glow volume march (one sample on Low, three otherwise), viaductCover and the palette.

/**
 * Monsoon panorama coordinates for a view direction. At either pole the heading is undefined;
 * the atan2 inputs are replaced there, before evaluation, so u is the seam-centred 0.57.
 */
export const monsoonSkyCoordinates = tgpu.fn(
  [d.vec3f],
  d.vec2f,
)((dir) => {
  'use gpu'
  const pole = dir.x * dir.x + dir.z * dir.z < 1e-12
  const u = std.atan2(std.select(dir.x, 0, pole), std.select(-dir.z, 1, pole)) * 0.15915494 + 0.57
  const v = std.clamp(0.957 - 1.11 * std.asin(std.clamp(dir.y, -1, 1)), 0.015, 0.993)
  return d.vec2f(u, v)
})

/** Squared panorama sample, tinted, fading to midnight overhead. */
export const monsoonSkyColour = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f],
  d.vec3f,
)((sampled, dir, midnight) => {
  'use gpu'
  const tinted = std.mul(std.mul(sampled, sampled), d.vec3f(0.335, 0.339, 0.396))
  return std.mix(tinted, midnight, std.smoothstep(0.86, 1, dir.y))
})

export const NightAir = d.struct({ air: d.f32, low: d.f32, veil: d.f32, fog: d.vec3f })

/**
 * District haze at p seen from distanceToEye: the air opacity, the low-lying layer, the veil
 * and the fog colour, red in the old town and gold under the viaduct (gold = viaductCover).
 */
export const nightAir = tgpu.fn(
  [d.vec3f, d.f32, d.f32],
  NightAir,
)((p, distanceToEye, gold) => {
  'use gpu'
  const air = 1 - std.exp2(-std.max(0, distanceToEye - 3) * (0.0079 - 0.0043 * std.smoothstep(12, 97, p.y)))
  const low = 1 - std.smoothstep(0.2, 15, p.y)
  const veil = std.exp2(-distanceToEye * 0.012)
  const red = std.smoothstep(4610, 4820, -p.z) * (1 - std.smoothstep(5740, 6050, -p.z))
  const sky = std.mix(d.vec3f(0.021, 0.048, 0.077), d.vec3f(0.019, 0.032, 0.056), std.smoothstep(10, 62, p.y))
  const layer = std.mul(
    low * (0.67 + 0.33 * std.sin(p.z * 0.039 + p.x * 0.082)),
    std.mix(d.vec3f(0.014, 0.019, 0.023), d.vec3f(0.067, 0.009, 0.005), red),
  )
  const fog = std.mix(std.add(sky, layer), d.vec3f(0.085, 0.044, 0.026), gold)
  return NightAir({ air, low, veil, fog })
})

/** The glow volume march toward p: step (xyz) and the marched length in metres (w). */
export const scatterStep = tgpu.fn(
  [d.vec3f, d.vec3f, d.f32],
  d.vec4f,
)((p, eye, distanceToEye) => {
  'use gpu'
  const count = std.min(distanceToEye, 26)
  return d.vec4f(std.mul(std.sub(p, eye), count / (3 * distanceToEye)), count)
})

/** Combine the scattered neon, the hazed surface and the low veil. Negative surface light is removed. */
export const nightHaze = tgpu.fn(
  [d.vec3f, NightAir, d.vec3f],
  d.vec3f,
)((c, air, scatter) => {
  'use gpu'
  return std.add(
    std.add(scatter, std.mix(std.max(c, d.vec3f()), air.fog, air.air)),
    std.mul(std.mul(std.mul(d.vec3f(0.012, 0.021, 0.022), air.low), 1 - air.veil), air.veil),
  )
})

/** Shop-sign colour along the avenue by district; cover is viaductCover. Palette passed in. */
export const neonTone = tgpu.fn(
  [d.vec3f, d.f32, d.vec3f, d.vec3f, d.vec3f],
  d.vec3f,
)((p, cover, orchid, ice, amber) => {
  'use gpu'
  const k = std.sin(p.z * 0.066 + std.sin(p.z * 0.117) * 1.3 + p.x * 0.15)
  const old = std.smoothstep(4650, 4920, -p.z) * (1 - std.smoothstep(5770, 6160, -p.z))
  const sign = std.mix(orchid, ice, std.smoothstep(-0.4, 0.4, k))
  const fashion = std.smoothstep(3550, 3820, -p.z) * (1 - std.smoothstep(4320, 4540, -p.z))
  const district = std.mix(sign, std.mix(amber, orchid, 0.34 + 0.21 * k), old)
  const tone = std.mix(district, std.mix(d.vec3f(0.29, 0.094, 1), orchid, 0.5 + 0.31 * k), fashion)
  return std.mix(tone, d.vec3f(1, 0.303, 0.086), cover)
})
