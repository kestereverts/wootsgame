import { d, std, tgpu } from 'typegpu'
import { dawnWave } from './wind.ts'

/** World-space offset of a wildflower vertex in the dawn breeze. height is the local y in metres. */
export const vergeSway = tgpu.fn(
  [d.vec3f, d.f32, d.f32],
  d.vec3f,
)((position, height, time) => {
  'use gpu'
  const wave = dawnWave(position.xz, time)
  return std.mul(std.mul(std.mul(d.vec3f(0.094, 0, 0.043), height), height), wave)
})

/** World-space offset of a poplar leaf vertex. Only foliage above 1.6 m local height moves. */
export const foliageSway = tgpu.fn(
  [d.vec3f, d.f32, d.f32],
  d.vec3f,
)((position, height, time) => {
  'use gpu'
  const swing =
    std.sin(position.x * 0.39 + position.z * 0.28 - time * 1.33) +
    0.45 * std.sin(position.y * 1.28 + position.z * 0.82 - time * 2.21)
  return std.mul(std.mul(d.vec3f(0.011, 0, 0.005), std.max(0, height - 1.6)), swing)
})
