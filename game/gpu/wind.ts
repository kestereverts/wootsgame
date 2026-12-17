import { d, std, tgpu } from 'typegpu'

/**
 * The dawn breeze shared by the Gutland verge, grass and wheat: a wave crossing the field along
 * (0.73, 0.429) per metre at 2.39 rad/s. position is world xz in metres, time is dawnTime.
 */
export const dawnWave = tgpu.fn(
  [d.vec2f, d.f32],
  d.f32,
)((position, time) => {
  'use gpu'
  return std.sin(std.dot(position, d.vec2f(0.73, 0.429)) - time * 2.39)
})

/**
 * World-space offset of a grass blade vertex. clump is the clump origin, blade the vertex's
 * own world xz, height the local y. fade removes the motion beyond the grass reach.
 */
export const grassSway = tgpu.fn(
  [d.vec2f, d.vec2f, d.f32, d.f32, d.f32],
  d.vec3f,
)((clump, blade, height, fade, time) => {
  'use gpu'
  const wind = dawnWave(clump, time) + 0.45 * std.sin(std.dot(blade, d.vec2f(4.12, -2.62)) - time * 3.71)
  return std.mul(std.mul(std.mul(std.mul(d.vec3f(0.039, 0, 0.032), height), height), 0.26 + wind), fade)
})

export const WheatWind = d.struct({ gust: d.f32, twitch: d.f32, wind: d.vec2f })

/** The breeze on one wheat stalk rooted at root (world xz), with a per-stalk seed in [0, 1). */
export const wheatWind = tgpu.fn(
  [d.vec2f, d.f32, d.f32],
  WheatWind,
)((root, seed, time) => {
  'use gpu'
  const gust = dawnWave(root, time) + 0.55 * std.sin(std.dot(root, d.vec2f(1.37, -0.63)) - time * 3.71)
  const twitch = std.sin(6.28 * seed + time * 4.31)
  const wind = std.add(
    std.mul(d.vec2f(0.096, 0.049), 0.58 + gust + 0.38 * twitch),
    std.mul(d.vec2f(0.028, -0.04), std.sin(time * 1.52 + root.y * 0.65)),
  )
  return WheatWind({ gust, twitch, wind })
})

/**
 * Horizontal bend of a stalk at height fraction t (0 at the root, 1 at the ear): the breeze,
 * a per-stalk lean, and the pull of the combine feeding it towards the header.
 */
export const wheatBend = tgpu.fn(
  [d.vec2f, d.f32, d.vec2f, d.f32, d.f32],
  d.vec2f,
)((wind, seed, forward, feeding, t) => {
  'use gpu'
  const lean = std.sub(
    std.add(wind, std.mul(d.vec2f(0.145, -0.113), seed - 0.5)),
    std.mul(std.mul(forward, feeding), 0.28),
  )
  return std.mul(std.mul(lean, t), t)
})
