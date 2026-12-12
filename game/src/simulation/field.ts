export const width = 48
export const length = 88
export const density = 8
export const columns = width * density
export const rows = length * density
export const cells = columns * rows
export const required = Math.ceil(cells * 0.95)
export const halfHeader = 5
export const cutter = 3.94
export const fenceX = 44
export const fenceZ = 66
export const trailerX = -26
export const trailerZ = -52
export const boom = 6.8
export const pipeZ = 0.33

// Test cell centres against the moving knife. At 120 Hz its edge travels less than
// the 18 cm cutting depth per tick even at full steering lock.
export function cut(mask: Uint8Array, x: number, z: number, sin: number, cos: number) {
  const centreX = (x + cutter * sin + width / 2) * density - 0.5
  const centreZ = (z - cutter * cos + length / 2) * density - 0.5
  const radius = halfHeader * density,
    depth = 0.09 * density
  const extentX = radius * Math.abs(cos) + depth * Math.abs(sin)
  const extentZ = radius * Math.abs(sin) + depth * Math.abs(cos)
  const left = Math.max(0, Math.ceil(centreX - extentX)),
    right = Math.min(columns - 1, Math.floor(centreX + extentX))
  const top = Math.max(0, Math.ceil(centreZ - extentZ)),
    bottom = Math.min(rows - 1, Math.floor(centreZ + extentZ))
  let fresh = 0
  for (let j = top; j <= bottom; j++) {
    const dz = j - centreZ
    for (let i = left; i <= right; i++) {
      const dx = i - centreX
      const index = j * columns + i
      if (mask[index] || Math.abs(dx * sin - dz * cos) > depth || Math.abs(dx * cos + dz * sin) > radius)
        continue
      mask[index] = 255
      fresh++
    }
  }
  return fresh
}

function obstructed(x: number, z: number, sin: number, cos: number, halfWidth: number, halfLength: number) {
  const a = Math.abs(sin),
    b = Math.abs(cos)
  const rx = b * halfWidth + a * halfLength,
    rz = a * halfWidth + b * halfLength
  if (Math.abs(x) + rx > fenceX || Math.abs(z) + rz > fenceZ) return true
  const dx = x - trailerX,
    dz = z - trailerZ + 1.625
  const tx = 1.52,
    tz = 6.125
  return (
    Math.abs(dx) < rx + tx &&
    Math.abs(dz) < rz + tz &&
    Math.abs(dx * cos + dz * sin) < halfWidth + tx * b + tz * a &&
    Math.abs(dx * sin - dz * cos) < halfLength + tx * a + tz * b
  )
}

export function collides(x: number, z: number, sin: number, cos: number) {
  return (
    obstructed(x + 3.5 * sin, z - 3.5 * cos, sin, cos, 5.07, 0.91) ||
    obstructed(x - 1.94 * sin, z + 1.94 * cos, sin, cos, 2.14, 4.05)
  )
}

export function overTrailer(x: number, z: number, sin: number, cos: number) {
  const dx = x - boom * cos - pipeZ * sin - trailerX
  const dz = z - boom * sin + pipeZ * cos - trailerZ
  return Math.abs(dx) <= 0.92 && Math.abs(dz) <= 3.9
}
