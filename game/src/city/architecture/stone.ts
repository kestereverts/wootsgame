import { type Batch, type Point, shade } from '../../world/mesh.ts'

export const shortQuoin = 0.422
export const longQuoin = 0.57

export function panel(b: Batch, tint: number, x: number, y: number, z: number, w: number, h: number) {
  const l = x - w / 2,
    r = x + w / 2,
    foot = y - h / 2,
    head = y + h / 2
  b.face(tint, [l, foot, z], [r, foot, z], [r, head, z], [l, head, z])
}

export function wash(b: Batch, bottom: number, top: number, a: Point, c: Point, d: Point, e: Point) {
  const i = b.point(a, bottom)
  b.point(c, bottom)
  b.point(d, top)
  b.point(e, top)
  b.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
}

// The recessed bed is continuous. Alternate a half-stone at the corner and cut the end at the reveal.
export function ashlar(
  b: Batch,
  tint: number,
  left: number,
  right: number,
  bottom: number,
  top: number,
  z: number,
  rows: number,
  width: number,
  bond = 0,
  outward = 1,
) {
  const pitch = (top - bottom) / rows
  const joint = Math.min(0.012, pitch * 0.029)
  const length = right - left
  const count = Math.max(1, Math.round(length / width))
  const step = length / count
  const seed = left * 4.12 + bottom * 6.37 + z * 23
  for (let j = 0; j < rows; j++) {
    const split = (j + bond) % 2 && length > width * 0.74 ? 0.5 : 0
    const foot = bottom + j * pitch + joint
    const head = foot + pitch - joint * 2
    for (let i = 0; i < count + split; i++) {
      const x = Math.max(left, left + (i - split) * step) + joint * 0.74
      const u = Math.min(right, left + (i + 1 - split) * step) - joint * 0.74
      const wear = Math.sin(i * 42.39 + j * 13.215 + seed)
      const q = shade(tint, 0.987 + 0.041 * wear)
      const face = z + outward * (0.018 + 0.004 * wear)
      wash(b, shade(q, 0.967), q, [x, foot, face], [u, foot, face], [u, head, face], [x, head, face])
      b.face(shade(q, 1.032), [x, head, face], [u, head, face], [u, head + joint, z], [x, head + joint, z])
    }
  }
}

export function surround(
  b: Batch,
  tint: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rim: number,
  depth: number,
  builtInSillAndLintel = false,
) {
  for (const side of [-1, 1]) {
    const u = x + side * w * 0.5,
      v = y + side * h * 0.5
    const t = shade(tint, side === -1 ? 0.89 : 0.68)
    b.face(t, [u, y - h / 2, z - depth], [u, y + h / 2, z - depth], [u, y + h / 2, z], [u, y - h / 2, z])
    panel(b, tint, u + (side * rim) / 2, y, z, rim, h)
    if (builtInSillAndLintel) continue
    b.face(
      shade(tint, side === 1 ? 0.56 : 0.91),
      [x - w / 2, v, z - depth],
      [x + w / 2, v, z - depth],
      [x + w / 2, v, z],
      [x - w / 2, v, z],
    )
    panel(b, tint, x, v + (side * rim) / 2, z, w + 2 * rim, rim)
  }
}
