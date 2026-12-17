import { d, std, tgpu } from 'typegpu'

/** Fixed-point scale of the tyre crest heights written by the Tyre wave fronts kernel. */
export const crestScale = 4096

/**
 * Encode one texel of the Bangkok wave normal map from the crest heights around it.
 * Neighbour differences stay in i32 before conversion, as in the original kernel.
 * The result is rgba8unorm: slope around a neutral 128/255, then |height| and max(height, 0).
 */
export const waterNormal = tgpu.fn(
  [d.i32, d.i32, d.i32, d.i32, d.i32],
  d.vec4f,
)((centre, left, right, below, above) => {
  'use gpu'
  const height = d.f32(centre) / crestScale
  const slope = std.div(d.vec2f(d.f32(left - right), d.f32(above - below)), crestScale)
  const neutral = d.vec2f(128 / 255)
  return d.vec4f(std.add(neutral, std.mul(slope, 0.164)), std.abs(height), std.max(height, 0))
})
