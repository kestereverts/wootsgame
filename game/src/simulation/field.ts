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

export const taper = 6
export const headland = 2 * halfHeader
// The R8 crop map distinguishes unplanted grass from standing wheat (0) and stubble (255).
export const meadowCell = 192
export const railEnd = 63
export const postSpacing = 3

function blend(z: number, from: number, to: number) {
  const t = Math.max(0, Math.min(1, (z - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

function bank(side: number, z: number) {
  if (side < 0) return -24 + 3.25 * blend(z, -38, 12) - 2.5 * blend(z, 12, 46)
  return 17.5 + 5.2 * blend(z, -44, -15) - 3.4 * blend(z, -15, 14) + 4.7 * blend(z, 14, 44)
}

function corner(distance: number, radius: number) {
  const d = Math.max(0, radius - distance)
  return radius - Math.sqrt(Math.max(0, radius * radius - d * d))
}

export function cropEdge(side: number, z: number) {
  return bank(side, z) - side * corner(length / 2 - Math.abs(z), 4)
}

function posts(side: number) {
  const line: number[] = []
  for (let z = -railEnd; z <= railEnd; z += postSpacing) {
    const radius = side < 0 && z < 0 ? 3 : 10
    line.push(bank(side, z) + side * (10 - corner(railEnd - Math.abs(z), radius)))
  }
  return line
}
const westRail = posts(-1)
const eastRail = posts(1)
export function railX(side: number, z: number) {
  const line = side < 0 ? westRail : eastRail
  const t = Math.max(0, Math.min(line.length - 1, (z + railEnd) / postSpacing))
  const i = Math.floor(t)
  const x = line[i] ?? 0
  return x + ((line[i + 1] ?? x) - x) * (t - i)
}

function sow(curved: boolean) {
  const mask = new Uint8Array(cells)
  let area = 0
  for (let row = 0; row < rows; row++) {
    const z = (row + 0.5) / density - length / 2
    const left = curved ? Math.round((cropEdge(-1, z) + width / 2) * density) : 0
    const right = curved
      ? Math.round((cropEdge(1, z) + width / 2) * density)
      : columns - Math.round(taper * density * (1 - (row + 0.5) / rows))
    const start = row * columns
    mask.fill(meadowCell, start, start + left)
    mask.fill(curved ? meadowCell : 255, start + right, start + columns)
    area += right - left
  }
  return { mask, area }
}
const tapered = sow(false)
const rolling = sow(true)
export function plant(mask: Uint8Array, curved: boolean) {
  const plot = curved ? rolling : tapered
  mask.set(plot.mask)
  return plot.area
}

export function cropDensity(x: number, z: number) {
  return 0.84 + 0.16 * Math.sin(0.14 * z + 0.084 * x) * Math.cos(0.08 * x - 0.066 * z)
}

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

function beyondRail(x: number, z: number) {
  return x < railX(-1, z) || x > railX(1, z)
}

// Check the corners and any fence posts between them. A concave span can catch
// the middle of the cutter while both tips are still inside the rails.
function hitsRail(x: number, z: number, sin: number, cos: number, w: number, l: number, rz: number) {
  if (Math.abs(z) + rz > railEnd) return true
  const dx = w * cos,
    dz = w * sin,
    bx = -l * sin,
    bz = l * cos
  if (
    beyondRail(x + dx + bx, z + dz + bz) ||
    beyondRail(x + dx - bx, z + dz - bz) ||
    beyondRail(x - dx + bx, z - dz + bz) ||
    beyondRail(x - dx - bx, z - dz - bz)
  )
    return true
  const line = x < 0 ? westRail : eastRail
  const last = (z + rz + railEnd) / postSpacing
  for (let i = Math.ceil((z - rz + railEnd) / postSpacing); i <= last; i++) {
    const u = (line[i] ?? 0) - x,
      v = i * postSpacing - railEnd - z
    if (Math.abs(u * cos + v * sin) < w && Math.abs(v * cos - u * sin) < l) return true
  }
  return false
}

function obstructed(
  x: number,
  z: number,
  sin: number,
  cos: number,
  halfWidth: number,
  halfLength: number,
  truckZ: number,
  curved: boolean,
) {
  const a = Math.abs(sin),
    b = Math.abs(cos)
  const rx = b * halfWidth + a * halfLength,
    rz = a * halfWidth + b * halfLength
  if (curved) {
    if (hitsRail(x, z, sin, cos, halfWidth, halfLength, rz)) return true
  } else if (Math.abs(x) + rx > fenceX || Math.abs(z) + rz > fenceZ) return true
  const dx = x - trailerX,
    dz = z - truckZ + 1.625
  const tx = 1.52,
    tz = 6.125
  return (
    Math.abs(dx) < rx + tx &&
    Math.abs(dz) < rz + tz &&
    Math.abs(dx * cos + dz * sin) < halfWidth + tx * b + tz * a &&
    Math.abs(dx * sin - dz * cos) < halfLength + tx * a + tz * b
  )
}

export function collides(x: number, z: number, sin: number, cos: number, truckZ = trailerZ, curved = false) {
  return (
    obstructed(x + 3.5 * sin, z - 3.5 * cos, sin, cos, 5.07, 0.91, truckZ, curved) ||
    obstructed(x - 1.94 * sin, z + 1.94 * cos, sin, cos, 2.14, 4.05, truckZ, curved)
  )
}

export function overTrailer(x: number, z: number, sin: number, cos: number, truckZ = trailerZ) {
  const dx = x - boom * cos - pipeZ * sin - trailerX
  const dz = z - boom * sin + pipeZ * cos - truckZ
  return Math.abs(dx) <= 0.92 && Math.abs(dz) <= 3.9
}
