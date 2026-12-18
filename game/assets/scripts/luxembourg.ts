import { gzipSync } from 'node:zlib'
import { blocks } from '../../src/city/blocks.ts'
import { altitude, azimuth, grid, levels } from '../../src/city/daylight.ts'
import { railX, railZ } from '../../src/city/timetable.ts'
import { planting } from '../../src/city/valley.ts'
import {
  bridgeEnd,
  bridgeStart,
  bridgeZ,
  elevation,
  roadDistance,
  smooth,
  streets,
} from '../../src/simulation/streets.ts'

const { sin, cos, abs, round, min, sqrt } = Math
const sx = sin(azimuth),
  sz = -cos(azimuth),
  slope = Math.tan(altitude)
const scale = 2
const cells = grid.side * grid.step * scale
const heights = new Float32Array(cells * cells).fill(-Infinity)
const bottoms = new Float32Array(heights.length).fill(-Infinity)
const pigment = new Uint32Array(heights.length)
const nx = new Float32Array(heights.length)
const nz = new Float32Array(heights.length)

function index(x: number, z: number) {
  const u = round((x - grid.x) * scale),
    v = round((z - grid.z) * scale)
  return u < 0 || v < 0 || u >= cells || v >= cells ? -1 : u + v * cells
}

for (const [i, path] of streets.entries()) {
  await blocks(
    { sign() {} },
    path,
    i,
    async () => {},
    ({ face, h, ground, width, depth, floors, wall, bakery }) => {
      const c = cos(h),
        s = sin(h)
      const extent = Math.ceil(Math.hypot(width / 2, depth) * scale)
      for (let j = -extent; j <= extent; j++)
        for (let k = -extent; k <= extent; k++) {
          const u = (c * j + s * k) / scale,
            v = (s * j - c * k) / scale
          if (abs(u) > width / 2 || v < 0 || v > depth) continue
          const cell = index(face.x + j / scale, face.z + k / scale)
          const roof = ground + floors + min(3.98, v * 0.75, (depth - v) * 0.75)
          if (cell < 0 || (heights[cell] ?? 0) > roof) continue
          heights[cell] = roof
          bottoms[cell] = bakery && v < 3.78 && abs(u) < width / 2 - 0.44 ? ground + 3.84 : -Infinity
          pigment[cell] = wall
          const end = width / 2 - abs(u) < min(v, depth - v)
          const dir = end ? Math.sign(u) : Math.sign(depth / 2 - v)
          nx[cell] = (end ? c : -s) * dir
          nz[cell] = (end ? s : c) * dir
        }
    },
  )
}

// Keep the sky visible through clearance below the two decks and under tree crowns.
function deck(x0: number, x1: number, z: number, half: number, top: number, thickness: number) {
  for (let x = x0; x <= x1; x += 1 / scale)
    for (let d = -half; d <= half; d += 1 / scale) {
      const cell = index(x, z + d)
      if (cell < 0 || (heights[cell] ?? 0) > top) continue
      heights[cell] = top
      bottoms[cell] = top - thickness
      pigment[cell] = 0
    }
}
deck(bridgeStart, bridgeEnd, bridgeZ, 8.5, 12, 3.54)
deck(railX - 178, railX + 178, railZ, 4.5, elevation(railX, railZ) + 10.029, 1.82)
const { trees, shadeTree } = planting()
const foliage = 0x78914b
for (const sites of [...trees.values(), shadeTree])
  for (const [x, y, z, w, h] of sites) {
    const r = w * 3.86
    for (let dx = -r; dx <= r; dx += 1 / scale)
      for (let dz = -r; dz <= r; dz += 1 / scale) {
        const shape = 1 - (dx * dx + dz * dz) / (r * r)
        if (shape <= 0) continue
        const cell = index(x + dx, z + dz)
        if (cell < 0 || (heights[cell] ?? 0) > y + 9 * h) continue
        const extent = 3.24 * h * sqrt(shape)
        heights[cell] = y + 5.73 * h + extent
        bottoms[cell] = y + 5.73 * h - extent
        pigment[cell] = foliage
        nx[cell] = dx / r
        nz[cell] = dz / r
      }
  }

function trace(x: number, y: number, z: number, dx: number, dy: number, dz: number, limit: number) {
  for (let d = 0.42; d < limit; d += 0.42 + d * 0.02) {
    const cell = index(x + dx * d, z + dz * d)
    if (cell < 0) break
    const height = y + d * dy
    if ((heights[cell] ?? -Infinity) > height && (bottoms[cell] ?? Infinity) < height) return d
  }
  return Infinity
}

const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2)
function direct(cell: number, x: number, y: number, z: number) {
  const incidence = (nx[cell] ?? 0) * sx + (nz[cell] ?? 0) * sz
  return incidence > 0 && trace(x + sx * 0.7, y + slope * 0.7, z + sz * 0.7, sx, slope, sz, 94) === Infinity
    ? incidence
    : 0
}

// Cache the second diffuse bounce per half-metre wall column and metre of height.
// Sample the upper half of the outward cosine-weighted hemisphere. The street
// surface has its own ground fill, so downward paths do not contribute here.
const secondary = Array.from({ length: 12 }, (_, i) => {
  const radius = sqrt((i + 0.5) / 12),
    angle = Math.PI * ((i * 0.61803399) % 1)
  return { out: sqrt(1 - radius * radius), up: radius * sin(angle), side: radius * cos(angle) }
})
const cache = new Map<number, readonly [number, number, number]>()
function returnLight(cell: number, y: number) {
  const level = Math.floor(y)
  const key = level * heights.length + cell
  const saved = cache.get(key)
  if (saved) return saved
  const u = nx[cell] ?? 0,
    v = nz[cell] ?? 0
  const x = grid.x + (cell % cells) / scale + u * 0.82,
    z = grid.z + Math.floor(cell / cells) / scale + v * 0.82
  let red = 0,
    green = 0,
    blue = 0
  for (const { out, up, side } of secondary) {
    const dx = u * out - v * side,
      dz = v * out + u * side
    const d = trace(x, level + 0.5, z, dx, up, dz, 38)
    if (!Number.isFinite(d) || d < 1) continue
    const hx = x + dx * d,
      hz = z + dz * d
    const other = index(hx, hz)
    const paint = pigment[other] ?? 0
    if (!paint) continue
    const gain = (direct(other, hx, level + 0.5 + d * up, hz) * (1 - d / 38) * 0.5) / secondary.length
    red += gain * (linear[paint >> 16] ?? 0)
    green += gain * (linear[(paint >> 8) & 255] ?? 0)
    blue += gain * (linear[paint & 255] ?? 0)
  }
  const value = [red, green, blue] as const
  cache.set(key, value)
  return value
}
const samples = 96
const rays = Array.from({ length: samples }, (_, i) => {
  const y = (i + 0.5) / samples,
    radius = sqrt(1 - y * y)
  return { x: cos(2.39996323 * i) * radius, y, z: sin(2.39996323 * i) * radius }
})
const plane = grid.side ** 2 * 4
const half = plane * grid.layers
const atlas = new Uint8ClampedArray(half * 2)
for (let v = 0; v < grid.side; v++)
  for (let u = 0; u < grid.side; u++) {
    const x = grid.x + u * grid.step,
      z = grid.z + v * grid.step
    const weight = 1 - smooth((roadDistance(x, z) - 19) / 10)
    const base = elevation(x, z)
    const offset = 4 * (v * grid.side + u)
    atlas[half + offset + 2] = (base + 2) * 12
    for (const [layer, rise] of levels.entries()) {
      const y = base + rise
      const at = offset + layer * plane
      let blocked = 0,
        red = 0,
        green = 0,
        blue = 0,
        mx = 0,
        mz = 0
      if (weight > 0) {
        for (const ray of rays) {
          const d = trace(x, y, z, ray.x, ray.y, ray.z, 52)
          if (!Number.isFinite(d)) continue
          const hx = x + ray.x * d,
            hz = z + ray.z * d,
            hy = y + ray.y * d
          const cell = index(hx, hz)
          const paint = pigment[cell] ?? 0
          blocked += (1 - smooth((d - 26) / 26)) * (paint === foliage ? 0.67 : 1)
          if (!paint || d < 0.5) continue
          const lit = direct(cell, hx, hy, hz)
          const [r, g, b] = returnLight(cell, hy)
          const reach = 1 - d / 52
          const er = reach * (lit + r) * (linear[paint >> 16] ?? 0)
          const eg = reach * (lit + g) * (linear[(paint >> 8) & 255] ?? 0)
          const eb = reach * (lit + b) * (linear[paint & 255] ?? 0)
          red += er
          green += eg
          blue += eb
          const power = 0.3 * er + 0.6 * eg + 0.1 * eb
          mx += ray.x * power
          mz += ray.z * power
        }
      }
      const gain = weight / samples
      atlas[at] = 255 * (1 - blocked * gain)
      atlas[at + 1] = 1020 * gain * red
      atlas[at + 2] = 1020 * gain * green
      atlas[at + 3] = 1020 * gain * blue
      atlas[at + half] = 128 + 510 * gain * mx
      atlas[at + half + 1] = 128 + 510 * gain * mz
    }
  }
const file = process.argv[2]
if (!file) throw new Error('Provide an output file')
await Bun.write(file, gzipSync(atlas, { level: 9 }))
