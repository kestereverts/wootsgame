import { d, std, tgpu } from 'typegpu'

// GGX with height-correlated Smith visibility for Bangkok's wet street, paint and glass.

/** (1 - u)^5 with u clamped to [0, 1]: Schlick's Fresnel weight. */
export const oneMinus5 = tgpu.fn(
  [d.f32],
  d.f32,
)((u) => {
  'use gpu'
  const x = std.clamp(1 - u, 0, 1)
  return x * x * x * x * x
})

/** Schlick's Fresnel reflectance for normal-incidence reflectance f0. */
export const fresnel = tgpu.fn(
  [d.vec3f, d.f32],
  d.vec3f,
)((f0, cosTheta) => {
  'use gpu'
  return std.add(f0, std.mul(std.sub(d.vec3f(1), f0), oneMinus5(cosTheta)))
})

/**
 * Specular reflection of a source in direction l seen from direction v, both unit vectors
 * away from the surface. angular is the source's angular radius, added to the lobe so a
 * luminaire stays finite on a polished facet. When v and l are opposite the half vector is
 * undefined and nothing is reflected.
 */
export const highlight = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f, d.vec3f, d.f32, d.f32],
  d.vec3f,
)((n, v, l, f0, roughness, angular) => {
  'use gpu'
  const sum = std.add(v, l)
  const opposite = std.dot(sum, sum) < 1e-12
  const h = std.normalize(std.select(sum, n, opposite))
  const vn = std.max(0.003, std.dot(n, v))
  const ln = std.clamp(std.dot(n, l), 0, 1)
  const hn = std.clamp(std.dot(n, h), 0, 1)
  const a = roughness * roughness
  const a2 = std.min(1, a * a + angular * angular)
  const lobe = 1 - hn * hn * (1 - a2)
  // biome-ignore lint/suspicious/noApproximativeNumericConstant: the shipped constant is 3.141593; Math.PI rounds to a different f32
  const distribution = a2 / (3.141593 * lobe * lobe + 0.0000001)
  const smith =
    0.5 / std.max(0.0001, ln * std.sqrt(vn * vn * (1 - a2) + a2) + vn * std.sqrt(ln * ln * (1 - a2) + a2))
  const reflected = std.mul(std.mul(std.mul(fresnel(f0, std.dot(h, v)), distribution), smith), ln)
  return std.select(reflected, d.vec3f(), opposite)
})
