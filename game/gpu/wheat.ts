import { d, std, tgpu } from 'typegpu'
import { columns, density, length, width } from '../src/simulation/field.ts'

// Each lane owns a 4 by 4 patch. A filtered mip cannot distinguish a missed row from meadow.
export const cropMasks = tgpu.fn(
  [d.texture2d(d.f32), d.vec2i],
  d.vec2u,
)((crop, corner) => {
  'use gpu'
  let standing = d.u32(0)
  let stubble = d.u32(0)
  for (let i = d.u32(0); i < 16; i++) {
    const cell = std.add(corner, d.vec2i(i & 3, i >>> 2))
    const value = std.textureLoad(crop, cell, 0).x
    const bit = d.u32(1) << i
    if (value === 0) {
      standing |= bit
    } else if (value === 1) {
      stubble |= bit
    }
  }
  return d.vec2u(standing, stubble)
})

// Bit 0x0505 marks the four possible top-left corners. For disjoint squares multiplication
// by 0x33 expands each marked corner into its four cells without carries.
export const cropSquares = tgpu.fn(
  [d.u32],
  d.vec2u,
)((standing) => {
  'use gpu'
  const pairs = standing & (standing >>> 1)
  const squares = pairs & (pairs >>> 4) & 0x0505
  return d.vec2u(standing ^ (squares * 0x33), squares)
})

export const leafReach = tgpu.fn(
  [d.f32, d.f32],
  d.f32,
)((range, seed) => {
  'use gpu'
  return range * (0.8 + 0.2 * std.fract(seed * 23))
})

export const cropElevation = tgpu.fn(
  [d.u32],
  d.f32,
)((site) => {
  'use gpu'
  return d.f32(site & 4095) / 1024 - 2
})

export const cropSeed = tgpu.fn(
  [d.u32],
  d.f32,
)((site) => {
  'use gpu'
  return d.f32(site >>> 20) / 4096
})

// Single roots stay inside their cells. For full patches the ID addresses a corner within the patch.
export const cropRoot = tgpu.fn(
  [d.u32, d.u32, d.bool],
  d.vec4f,
)((id, site, sheaf) => {
  'use gpu'
  const seed = cropSeed(site)
  const scale = d.f32((site >>> 12) & 255) / 192
  const cell = d.vec2f(id % columns, std.intdiv(id, columns))
  const offset = std.select(d.f32(0.5), d.f32(0), sheaf)
  const position = std.sub(std.div(std.add(cell, d.vec2f(offset)), density), d.vec2f(width / 2, length / 2))
  const jitter = std.sub(std.fract(std.mul(d.vec2f(37, 127), seed)), d.vec2f(0.5))
  const root = std.add(position, std.mul(jitter, std.select(d.vec2f(0.046, 0.098), d.vec2f(0.17), sheaf)))
  return d.vec4f(root.x, cropElevation(site), root.y, scale)
})
