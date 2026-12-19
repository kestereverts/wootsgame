import { fenceX, fenceZ } from './field.ts'

const stride = 2 * fenceX + 1
const ground = new Float32Array(stride * (2 * fenceZ + 1))

function ramp(t: number) {
  const k = Math.max(0, Math.min(1, t))
  return k * k * (3 - 2 * k)
}

for (let z = -fenceZ; z <= fenceZ; z++)
  for (let x = -fenceX; x <= fenceX; x++) {
    const apron = ramp((48 - Math.abs(z)) / 19) * ramp((fenceX - x) / 22) * ramp((x + 24) / 23)
    const ridge = 0.85 * Math.sin(0.089 * z + 0.034 * x) + 0.37 * Math.cos(0.083 * x - 0.048 * z)
    const swell = 0.216 * Math.sin(0.124 * x + 0.068 * z) + 0.153 * Math.sin(0.155 * z - 0.049 * x)
    const furrows =
      0.031 * Math.sin(0.25 * x + 1.052 * z) +
      0.018 * Math.sin(1.48 * x - 0.45 * z) +
      0.009 * Math.sin(0.97 * x + 1.86 * z)
    ground[(z + fenceZ) * stride + x + fenceX] = apron * (ridge + 0.4 * swell + furrows)
  }

// Use the same two triangles per metre as the terrain mesh. The diagonal runs NW to SE.
export function fieldHeight(x: number, z: number) {
  if (Math.abs(x) >= fenceX || Math.abs(z) >= fenceZ) return 0
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j
  const a = (j + fenceZ) * stride + i + fenceX
  const start = ground[a] ?? 0,
    end = ground[a + stride + 1] ?? 0
  if (u > v) return start * (1 - u) + (ground[a + 1] ?? 0) * (u - v) + end * v
  return start * (1 - v) + (ground[a + stride] ?? 0) * (v - u) + end * u
}
