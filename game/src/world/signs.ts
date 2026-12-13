import type { Batch, Point } from './mesh.ts'

export type Quad = [Point, Point, Point, Point]

export function rectangle(x: number, y: number, z: number, w: number, h: number, yaw: number): Quad {
  const dx = (Math.cos(yaw) * w) / 2,
    dz = (Math.sin(yaw) * w) / 2
  return [
    [x - dx, y - h / 2, z - dz],
    [x + dx, y - h / 2, z + dz],
    [x + dx, y + h / 2, z + dz],
    [x - dx, y + h / 2, z - dz],
  ]
}

function join(b: Batch, c: number, a: Quad, d: Quad) {
  b.face(c, a[0], a[1], d[1], d[0])
  b.face(c, a[1], a[2], d[2], d[1])
  b.face(c, a[2], a[3], d[3], d[2])
  b.face(c, a[3], a[0], d[0], d[3])
}

// The print closes the face. A sheet of metal behind it can win the depth test from across a junction.
export function signCase(
  batch: Batch,
  color: number,
  [x, y, z]: Point,
  [width, height, depth]: Point,
  [side, end]: [number, number],
  yaw = 0,
  bothSides = false,
) {
  const dx = (-Math.sin(yaw) * depth) / 2,
    dz = (Math.cos(yaw) * depth) / 2
  const front = rectangle(x + dx, y, z + dz, width, height, yaw)
  const edge = rectangle(x + dx, y, z + dz, width + 2 * side, height + 2 * end, yaw)
  const back = rectangle(x - dx, y, z - dz, width + 2 * side, height + 2 * end, yaw)
  join(batch, color, back, edge)
  join(batch, color, edge, front)
  const rear = bothSides ? rectangle(x - dx, y, z - dz, width, height, yaw) : null
  if (rear) join(batch, color, rear, back)
  else batch.face(color, ...back.reverse())
  return { front, rear }
}
