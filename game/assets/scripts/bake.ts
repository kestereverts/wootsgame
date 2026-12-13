import { gzipSync } from 'node:zlib'
import { fenceX, fenceZ } from '../../src/simulation/field.ts'
import { speedrunSeed, stream } from '../../src/simulation/random.ts'
import { altitude, azimuth, elevation, farmBuildings, planting } from '../../src/world/layout.ts'

const { abs, sin, cos } = Math
const pitch = 2,
  side = 512
const top = new Float32Array(side * side)
const type = new Uint8Array(top.length)
const sun = new Float32Array(top.length)
const woods = planting()
const trees = [...woods.oaks, ...woods.poplars]
const bark = woods.oaks.length
const palette = [
  [0.23, 0.235, 0.082],
  [0.16, 0.22, 0.07],
  [0.48, 0.29, 0.135],
  [0.245, 0.124, 0.069],
] as const
function index(x: number, z: number) {
  const i = Math.round(x * pitch) + side / 2,
    j = Math.round(z * pitch) + side / 2
  return i < 0 || j < 0 || i >= side || j >= side ? -1 : j * side + i
}
for (let k = 0; k < top.length; k++) {
  const x = ((k % side) - side / 2) / pitch,
    z = (Math.floor(k / side) - side / 2) / pitch
  let y = elevation(x, z)
  if ((abs(x) === fenceX && abs(z) <= fenceZ) || (abs(z) === fenceZ && abs(x) <= fenceX)) {
    y += 0.98
    type[k] = 3
  }
  for (const [a, b, w, d, h] of farmBuildings)
    if (abs(a - x) <= w * 0.5 && abs(b - z) <= d * 0.5) {
      y = elevation(a, b) + h + 0.36 * (w - 2 * abs(a - x))
      type[k] = 2
    }
  top[k] = y
}
for (const [i, [x, y, z, w, h]] of trees.entries()) {
  const r = w * (i >= bark ? 1.86 : 3.85)
  for (let a = -r; a <= r; a += 0.5)
    for (let b = -r; b <= r; b += 0.5) {
      const f = 1 - (a * a + b * b) / (r * r),
        k = index(x + a, z + b)
      if (f < 0 || k < 0) continue
      const c = y + h * (i >= bark ? 12 : 8.1) * (0.46 + 0.54 * Math.sqrt(f))
      if (c > (top[k] ?? 0)) {
        top[k] = c
        type[k] = 1
      }
    }
}
function trace(x: number, y: number, z: number, dx: number, dy: number, dz: number, limit: number) {
  for (let d = 0.42; d < limit; d += 0.42 + d * 0.032) {
    const i = index(x + dx * d, z + dz * d)
    if (i < 0) break
    if ((top[i] ?? 0) > y + dy * d) return i
  }
  return -1
}
for (let k = 0; k < top.length; k++) {
  const x = ((k % side) - side / 2) / pitch,
    z = (Math.floor(k / side) - side / 2) / pitch
  sun[k] =
    trace(x, (top[k] ?? 0) + 0.16, z, sin(azimuth), Math.tan(altitude), -cos(azimuth), 86) < 0 ? 1 : 0.17
}
const panorama = new Uint8Array(512 * 64 * 4)
for (let i = 0; i < 512; i++) {
  const a = ((i + 0.5) / 512 - 0.5) * Math.PI * 2,
    dx = sin(a),
    dz = cos(a)
  for (let j = 0; j < 64; j++) {
    const slope = (j + 0.5) / 128 - 0.1
    const k = trace(0, 2.5, 0, dx, slope, dz, 125)
    const visible = k >= 0 || slope < 0.116 + 0.022 * sin(9 * a)
    const color = k < 0 ? [0.146, 0.167, 0.178] : (palette[type[k] ?? 0] ?? palette[0])
    const strength = k < 0 ? 1 : 0.4 + 0.56 * (sun[k] ?? 0)
    const offset = (j * 512 + i) * 4
    for (let c = 0; c < 3; c++) panorama[offset + c] = 255 * strength * (color[c] ?? 0)
    panorama[offset + 3] = visible ? 255 : 0
  }
}
const noise = stream(speedrunSeed, 'cloud breaks')
const coverage = new Float32Array(256 * 256)
for (const n of [4, 8, 16, 32, 64]) {
  const values = Float32Array.from({ length: n * n }, () => noise() - 0.5)
  function cell(x: number, y: number) {
    return values[(x % n) + (y % n) * n] ?? 0
  }
  for (let i = 0; i < coverage.length; i++) {
    const u = ((i % 256) * n) / 256,
      v = (Math.floor(i / 256) * n) / 256
    const a = Math.floor(u),
      b = Math.floor(v)
    const x = (u - a) ** 2 * (3 - 2 * (u - a)),
      y = (v - b) ** 2 * (3 - 2 * (v - b))
    const sample =
      (cell(a, b) * (1 - x) + cell(a + 1, b) * x) * (1 - y) +
      (cell(a, b + 1) * (1 - x) + cell(a + 1, b + 1) * x) * y
    coverage[i] = (coverage[i] ?? 0) + sample * (4 / n) ** 0.36
  }
}
const clouds = Uint8Array.from(coverage, (v) => Math.min(255, Math.max(0, 156 + 490 * v)))
const file = process.argv[2]
if (!file) throw new Error('Provide an output file')
await Bun.write(file, gzipSync(Buffer.concat([panorama, clouds]), { level: 9 }))
console.log('Baked a 512 by 64 horizon')
