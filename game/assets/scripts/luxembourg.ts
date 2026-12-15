import { gzipSync } from 'node:zlib'
import { blocks } from '../../src/city/blocks.ts'
import { altitude, azimuth, grid } from '../../src/city/daylight.ts'
import { elevation, roadDistance, smooth, streets } from '../../src/simulation/streets.ts'

const { sin, cos, abs, round, max, min, sqrt } = Math
const sx = sin(azimuth),
  sz = -cos(azimuth),
  slope = Math.tan(altitude)
const scale = 2
const cells = grid.side * grid.step * scale
const heights = new Float32Array(cells * cells).fill(-Infinity)
const reflectance = new Float32Array(heights.length)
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
    ({ face, h, ground, width, depth, floors, wall }) => {
      const c = cos(h),
        s = sin(h)
      const extent = Math.ceil(Math.hypot(width / 2, depth) * scale)
      const albedo = ((wall >> 16) * 0.35 + ((wall >> 8) & 255) * 0.55 + (wall & 255) * 0.1) / 255
      for (let j = -extent; j <= extent; j++)
        for (let k = -extent; k <= extent; k++) {
          const u = (c * j + s * k) / scale,
            v = (s * j - c * k) / scale
          if (abs(u) > width / 2 || v < 0 || v > depth) continue
          const cell = index(face.x + j / scale, face.z + k / scale)
          const roof = ground + floors + min(3.98, v * 0.75, (depth - v) * 0.75)
          if (cell < 0 || (heights[cell] ?? 0) > roof) continue
          heights[cell] = roof
          // The four normals of each street block determine how much sunlight reaches the first bounce.
          const end = width / 2 - abs(u) < min(v, depth - v)
          const incidence = end
            ? Math.sign(u) * (c * sx + s * sz)
            : Math.sign(depth / 2 - v) * (c * sz - s * sx)
          reflectance[cell] = max(0, incidence) * albedo ** 2
        }
    },
  )
}

function trace(x: number, y: number, z: number, dx: number, dy: number, dz: number, limit: number) {
  for (let d = 0.42; d < limit; d += 0.42 + d * 0.02) {
    const cell = index(x + dx * d, z + dz * d)
    if (cell < 0) break
    if ((heights[cell] ?? -Infinity) > y + d * dy) return d
  }
  return Infinity
}

const samples = 96
const rays = Array.from({ length: samples }, (_, i) => {
  const y = (i + 0.5) / samples,
    radius = sqrt(1 - y * y)
  return { x: cos(2.39996323 * i) * radius, y, z: sin(2.39996323 * i) * radius }
})
const atlas = new Uint8Array(grid.side ** 2 * grid.layers * 4)
for (let v = 0; v < grid.side; v++)
  for (let u = 0; u < grid.side; u++) {
    const x = grid.x + u * grid.step,
      z = grid.z + v * grid.step
    const road = roadDistance(x, z)
    const weight = 1 - smooth((road - 19) / 10)
    const base = elevation(x, z) + 0.3
    for (let layer = 0; layer < grid.layers; layer++) {
      const y = max(base, grid.y + layer * grid.rise)
      const at = 4 * ((layer * grid.side + v) * grid.side + u)
      let blocked = 0,
        energy = 0,
        mx = 0,
        mz = 0
      if (weight > 0) {
        for (const ray of rays) {
          const d = trace(x, y, z, ray.x, ray.y, ray.z, 52)
          if (!Number.isFinite(d)) continue
          blocked += 1 - smooth((d - 26) / 26)
          const hx = x + ray.x * d,
            hz = z + ray.z * d,
            hy = y + ray.y * d
          const lit = reflectance[index(hx, hz)] ?? 0
          if (!lit || trace(hx + sx * 0.7, hy + 0.7 * slope, hz + sz * 0.7, sx, slope, sz, 94) < Infinity)
            continue
          const bounce = lit * (1 - d / 52)
          energy += bounce
          mx += ray.x * bounce
          mz += ray.z * bounce
        }
      }
      const gain = weight / rays.length
      // BA hold the signed horizontal first moment at half the energy channel scale.
      atlas[at] = round(255 * (1 - blocked * gain))
      atlas[at + 1] = min(255, round(1530 * gain * energy))
      atlas[at + 2] = max(0, min(255, 128 + round(765 * gain * mx)))
      atlas[at + 3] = max(0, min(255, 128 + round(765 * gain * mz)))
    }
  }
const file = process.argv[2]
if (!file) throw new Error('Provide an output file')
await Bun.write(file, gzipSync(atlas, { level: 9 }))
