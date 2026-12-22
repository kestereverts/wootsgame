import {
  type AppBase,
  BoundingBox,
  calculateNormals,
  Entity,
  type GraphicsDevice,
  type Material,
  Mesh,
  MeshInstance,
  SEMANTIC_COLOR,
  SEMANTIC_NORMAL,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  TYPE_FLOAT32,
  TYPE_INT8,
  TYPE_UINT8,
  Vec3,
  VertexBuffer,
  VertexFormat,
} from 'playcanvas'
import { limitedMemory } from '../compatibility.ts'
export type Point = [number, number, number]
function corner(ring: Point[], i: number) {
  const value = ring[i]
  if (!value) throw new Error('Bad mesh index')
  return value
}
export type Site = [number, number, number, number, number, number]
export function shade(rgb: number, k: number) {
  return (
    (Math.min(255, Math.round((rgb >> 16) * k)) << 16) |
    (Math.min(255, Math.round(((rgb >> 8) & 255) * k)) << 8) |
    Math.min(255, Math.round((rgb & 255) * k))
  )
}
/** Phones store normals in a third of the space. */
export function normalElement(device: GraphicsDevice) {
  return limitedMemory(device)
    ? { semantic: SEMANTIC_NORMAL, components: 4, type: TYPE_INT8, normalize: true }
    : { semantic: SEMANTIC_NORMAL, components: 3, type: TYPE_FLOAT32 }
}
export function packNormals(normals: ArrayLike<number>) {
  const packed = new Int8Array((normals.length / 3) * 4)
  for (let i = 0; i < normals.length / 3; i++)
    for (let j = 0; j < 3; j++) packed[4 * i + j] = Math.round(127 * (normals[3 * i + j] ?? 0))
  return packed
}
/** Replace the normals of a batch's mesh in the format it was built with. */
export function setNormals(mesh: Mesh, normals: number[] | Float32Array) {
  if (limitedMemory(mesh.device))
    mesh.setVertexStream(SEMANTIC_NORMAL, packNormals(normals), 4, undefined, TYPE_INT8, true)
  else mesh.setNormals(normals)
}
// A batch has one material and one draw per pass. Use local coordinates for repeated shapes.
export class Batch {
  p: number[] = []
  colors: number[] = []
  indices: number[] = []
  point([x, y, z]: Point, c: number) {
    this.p.push(x, y, z)
    this.colors.push(c >> 16, (c >> 8) & 255, c & 255, 255)
    return this.p.length / 3 - 1
  }
  face(c: number, ...corners: Point[]) {
    const start = this.p.length / 3
    for (const v of corners) this.point(v, c)
    for (let i = 2; i < corners.length; i++) this.indices.push(start, start + i - 1, start + i)
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0, top = 1) {
    const row = (t: number): Point[] =>
      (
        [
          [-1, -1],
          [-1, 1],
          [1, 1],
          [1, -1],
        ] as const
      ).map(([i, j]) => {
        const a = (i * w * (t ? top : 1)) / 2,
          b = (j * d * (t ? top : 1)) / 2
        return [
          x + a * Math.cos(angle) - b * Math.sin(angle),
          y + h * (t - 0.5),
          z + b * Math.cos(angle) + a * Math.sin(angle),
        ]
      })
    const l = row(0),
      r = row(1)
    this.face(c, ...r)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(c, corner(l, i), corner(l, j), corner(r, j), corner(r, i))
    }
    this.face(c, ...l.reverse())
  }
  pole(c: number, a: Point, b: Point, r: number, tip = r, sides = 7) {
    const up = new Vec3(...b).sub(new Vec3(...a)).normalize()
    const right = new Vec3().cross(up, Math.abs(up.y) > 0.9 ? Vec3.RIGHT : Vec3.UP).normalize()
    const away = new Vec3().cross(up, right)
    const ring = (p: Point, radius: number): Point[] =>
      Array.from({ length: sides }, (_, i) => {
        const t = (i * Math.PI * 2) / sides
        const u = Math.cos(t) * radius,
          v = Math.sin(t) * radius
        return [
          p[0] + right.x * u + away.x * v,
          p[1] + right.y * u + away.y * v,
          p[2] + right.z * u + away.z * v,
        ]
      })
    const low = ring(a, r),
      high = ring(b, tip)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      this.face(c, corner(low, i), corner(low, j), corner(high, j), corner(high, i))
    }
    this.face(c, ...high)
    this.face(c, ...low.reverse())
  }
  mesh(app: AppBase, up = false, uv?: number[]) {
    const device = app.graphicsDevice
    const mesh = new Mesh(device)
    // PlayCanvas includes stream offsets in its WebGPU pipeline key. Interleave
    // the attributes so batches with different vertex counts share a layout.
    const format = new VertexFormat(device, [
      { semantic: SEMANTIC_POSITION, components: 3, type: TYPE_FLOAT32 },
      normalElement(device),
      { semantic: SEMANTIC_COLOR, components: 4, type: TYPE_UINT8, normalize: true },
      ...(uv ? [{ semantic: SEMANTIC_TEXCOORD0, components: 2, type: TYPE_FLOAT32 }] : []),
    ])
    mesh.vertexBuffer = new VertexBuffer(device, format, this.p.length / 3)
    mesh.setPositions(this.p)
    const normals = up ? this.p.map((_, i) => (i % 3 === 1 ? 1 : 0)) : calculateNormals(this.p, this.indices)
    setNormals(mesh, normals)
    if (uv) mesh.setUvs(0, uv)
    mesh.setColors32(this.colors)
    mesh.setIndices(this.indices)
    mesh.update()
    return mesh
  }
}
export function only(entity: Entity, layer: number) {
  if (entity.render) entity.render.layers = [layer]
}

export function draw(app: AppBase, name: string, mesh: Mesh, mat: Material, cast = true, sites?: Site[]) {
  const part = new Entity(name)
  const mi = new MeshInstance(mesh, mat)
  part.addComponent('render', { meshInstances: [mi], castShadows: cast })
  if (sites) {
    const data = new Float32Array(sites.length * 16)
    const lo = new Vec3(Infinity, Infinity, Infinity),
      hi = new Vec3(-Infinity, -Infinity, -Infinity)
    const extent = mesh.aabb.halfExtents,
      centre = mesh.aabb.center
    sites.forEach(([x, y, z, w, h, angle], i) => {
      const a = Math.cos(angle) * w,
        b = Math.sin(angle) * w
      data.set([a, 0, -b, 0, 0, h, 0, 0, b, 0, a, 0, x, y, z, 1], i * 16)
      const r = (Math.hypot(extent.x + Math.abs(centre.x), extent.z + Math.abs(centre.z)) + 0.4) * w + 0.5
      lo.set(
        Math.min(lo.x, x - r),
        Math.min(lo.y, y + (centre.y - extent.y) * h - 0.5),
        Math.min(lo.z, z - r),
      )
      hi.set(
        Math.max(hi.x, x + r),
        Math.max(hi.y, y + (centre.y + extent.y) * h + 0.5),
        Math.max(hi.z, z + r),
      )
    })
    const device = app.graphicsDevice
    const vb = new VertexBuffer(device, VertexFormat.getDefaultInstancingFormat(device), sites.length, {
      data,
    })
    mi.setInstancing(vb, true)
    const box = new BoundingBox()
    box.setMinMax(lo, hi)
    mi.setCustomAabb(box)
    app.on('destroy', () => vb.destroy())
  }
  app.root.addChild(part)
  return part
}
