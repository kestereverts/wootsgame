import { type AppBase, Entity, LAYERID_WORLD, type Material, type Mesh, MeshInstance } from 'playcanvas'
import { Batch, type Point } from '../world/mesh.ts'
import { type Quad, rectangle, signCase } from '../world/signs.ts'

export const finish = {
  matte: 0,
  cement: 1,
  metal: 2,
  glass: 3,
  windows: 4,
  lamp: 5,
  tube: 6,
  print: 7,
  shop: 8,
  home: 9,
  roadSign: 10,
  beacon: 11,
  tile: 12,
  curtain: 13,
  placard: 14,
  train: 15,
  poster: 16,
  lantern: 17,
  kerb: 18,
  enamel: 19,
  canvas: 20,
  shrub: 21,
  interior: 22,
  rail: 23,
  crossing: 24,
  leftLens: 25,
  rightLens: 26,
  trunk: 27,
  frond: 28,
  pinna: 29,
  wire: 30,
}

export type Rect = readonly [number, number, number, number]

export class Fabric extends Batch {
  private kind = finish.matte
  readonly uv: number[] = []
  use(kind: number) {
    this.kind = kind
    return this
  }
  override point(p: Point, c: number) {
    const v = super.point(p, c)
    this.colors[4 * v + 3] = this.kind
    this.uv.push(0, 0)
    return v
  }

  print(rect: Rect, corners: Quad, c: number) {
    const base = this.uv.length
    this.face(c, ...corners)
    const [u, v, a, b] = rect
    this.uv[base] = this.uv[base + 6] = u
    this.uv[base + 2] = this.uv[base + 4] = u + a
    this.uv[base + 1] = this.uv[base + 3] = v + b
    this.uv[base + 5] = this.uv[base + 7] = v
  }

  panel(rect: Rect, x: number, y: number, z: number, w: number, h: number, yaw = 0, c = 0xffffff) {
    this.print(rect, rectangle(x, y, z, w, h, yaw), c)
  }

  sign(
    rect: Rect,
    center: Point,
    size: Point,
    rim: number,
    metal: number,
    yaw = 0,
    bothSides = false,
    tint = 0xffffff,
  ) {
    const surface = this.kind
    const { front, rear } = signCase(this.use(finish.metal), metal, center, size, [rim, rim], yaw, bothSides)
    if (rear) this.use(surface).print(rect, [rear[1], rear[0], rear[3], rear[2]], tint)
    this.use(surface).print(rect, front, tint)
  }

  cable(c: number, a: Point, b: Point, r: number, sag = 0, steps = 6) {
    let last = a
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const next: Point = [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag,
        a[2] + (b[2] - a[2]) * t,
      ]
      this.face(
        c,
        [last[0], last[1] - r, last[2]],
        [next[0], next[1] - r, next[2]],
        [next[0], next[1] + r, next[2]],
        [last[0], last[1] + r, last[2]],
      )
      last = next
    }
  }

  bar(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const hw = w * 0.5,
      hh = h * 0.5,
      hd = d * 0.5
    const l0: Point = [x - hw, y - hh, z - hd],
      l1: Point = [x - hw, y - hh, z + hd],
      l2: Point = [x + hw, y - hh, z + hd],
      l3: Point = [x + hw, y - hh, z - hd]
    const r0: Point = [x - hw, y + hh, z - hd],
      r1: Point = [x - hw, y + hh, z + hd],
      r2: Point = [x + hw, y + hh, z + hd],
      r3: Point = [x + hw, y + hh, z - hd]
    this.face(c, l0, l1, r1, r0)
    this.face(c, l1, l2, r2, r1)
    this.face(c, l2, l3, r3, r2)
    this.face(c, l3, l0, r0, r3)
  }

  kerbBlock(color: number, x: number, z: number, median: boolean, end: number, distant = false) {
    const dir = Math.sign(x) * (median ? 1 : -1)
    const w = median ? 0.108 : 0.184
    const front = x + (dir * w) / 2
    const back = front - dir * w
    const noise = Math.sin(41.8 * z + x) * 0.004
    const top = (median ? 0.403 : 0.228) + noise
    const lip = 0.026 + noise
    const profile = (side: number): [Point, Point, Point, Point, Point] => [
      [front, 0, z + side * 0.497],
      [front, top - lip, z + side * 0.497],
      [front - dir * lip, top, z + side * 0.489],
      [back, top - 0.004, z + side * 0.489],
      [back, median ? 0.38 : 0.174, z + side * 0.497],
    ]
    const a = profile(-1),
      b = profile(1)
    this.use(finish.kerb)
    if (distant) {
      this.face(color, a[0], b[0], b[2], a[2])
      this.face(color, a[2], b[2], b[3], a[3])
      return
    }
    this.face(color, a[0], b[0], b[1], a[1])
    this.face(color, a[1], b[1], b[2], a[2])
    this.face(color, a[2], b[2], b[3], a[3])
    this.face(color, a[3], b[3], b[4], a[4])
    if (end) {
      const o = end < 0 ? a : b
      this.face(color, o[0], o[1], o[2], o[3], [back, 0, z + end * 0.497])
    }
  }

  openPole(c: number, a: Point, b: Point, r: number, tip = r, sides = 5) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const len = Math.hypot(dx, dy, dz) || 1
    const ux = dx / len,
      uy = dy / len,
      uz = dz / len
    const rx0 = Math.abs(uy) > 0.9 ? 0 : -uz,
      ry0 = Math.abs(uy) > 0.9 ? uz : 0,
      rz0 = Math.abs(uy) > 0.9 ? -uy : ux
    const rlen = Math.hypot(rx0, ry0, rz0) || 1
    const rx = rx0 / rlen,
      ry = ry0 / rlen,
      rz = rz0 / rlen
    const ax = uy * rz - uz * ry,
      ay = uz * rx - ux * rz,
      az = ux * ry - uy * rx
    const low = this.p.length / 3
    for (let i = 0; i < sides; i++) {
      const t = (i * Math.PI * 2) / sides
      const u = Math.cos(t) * r,
        v = Math.sin(t) * r
      this.point([a[0] + rx * u + ax * v, a[1] + ry * u + ay * v, a[2] + rz * u + az * v], c)
    }
    const high = this.p.length / 3
    for (let i = 0; i < sides; i++) {
      const t = (i * Math.PI * 2) / sides
      const u = Math.cos(t) * tip,
        v = Math.sin(t) * tip
      this.point([b[0] + rx * u + ax * v, b[1] + ry * u + ay * v, b[2] + rz * u + az * v], c)
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      this.indices.push(low + i, low + j, high + j, low + i, high + j, high + i)
    }
  }

  orb(color: number, p: Point, w: number, h: number, d: number, sides = 8, rings = 6) {
    let last = -1
    for (let i = 0; i <= rings; i++) {
      const a = (i / rings) * 3.12 - 1.56,
        r = Math.cos(a)
      const base = this.p.length / 3
      for (let j = 0; j < sides; j++) {
        const theta = (Math.PI * 2 * j) / sides
        this.point(
          [p[0] + w * r * Math.cos(theta), p[1] + h * Math.sin(a), p[2] + d * r * Math.sin(theta)],
          color,
        )
        if (last >= 0) {
          const k = (j + 1) % sides
          this.indices.push(last + j, base + j, last + k, base + j, base + k, last + k)
        }
      }
      last = base
    }
  }

  bake(app: AppBase) {
    return this.mesh(app, false, this.uv)
  }

  // Keep the large surfaces and light sources of each street frontage. Bolts,
  // stalks and other subpixel triangles drop out well beyond the side probes.
  distanceMeshes(app: AppBase, reach: number, minArea: number, keep?: readonly number[]) {
    const far = new Fabric()
    const vertices = new Int32Array(this.p.length / 3).fill(-1)
    const threshold = 4 * minArea ** 2
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = 3 * (this.indices[i] ?? 0),
        b = 3 * (this.indices[i + 1] ?? 0),
        c = 3 * (this.indices[i + 2] ?? 0)
      const kind = this.colors[(4 * a) / 3 + 3]
      if (
        kind !== finish.tube &&
        kind !== finish.lamp &&
        kind !== finish.print &&
        kind !== finish.beacon &&
        kind !== finish.lantern &&
        (!keep || kind === undefined || !keep.includes(kind))
      ) {
        const x = (this.p[b] ?? 0) - (this.p[a] ?? 0),
          y = (this.p[b + 1] ?? 0) - (this.p[a + 1] ?? 0),
          z = (this.p[b + 2] ?? 0) - (this.p[a + 2] ?? 0)
        const u = (this.p[c] ?? 0) - (this.p[a] ?? 0),
          v = (this.p[c + 1] ?? 0) - (this.p[a + 1] ?? 0),
          w = (this.p[c + 2] ?? 0) - (this.p[a + 2] ?? 0)
        if ((y * w - z * v) ** 2 + (z * u - x * w) ** 2 + (x * v - y * u) ** 2 < threshold) continue
      }
      for (let j = i; j < i + 3; j++) {
        const src = this.indices[j] ?? 0
        let dest = vertices[src] ?? -1
        if (dest < 0) {
          dest = vertices[src] = far.p.length / 3
          for (let k = 0; k < 3; k++) far.p.push(this.p[src * 3 + k] ?? 0)
          for (let k = 0; k < 4; k++) far.colors.push(this.colors[src * 4 + k] ?? 0)
          far.uv.push(this.uv[src * 2] ?? 0, this.uv[src * 2 + 1] ?? 0)
        }
        far.indices.push(dest)
      }
    }
    return { near: this.bake(app), far: far.bake(app), reach }
  }
}

export function instance(
  parent: Entity,
  name: string,
  mesh: Mesh,
  mat: Material,
  layer: number = LAYERID_WORLD,
) {
  const entity = new Entity(name)
  const mi = new MeshInstance(mesh, mat)
  entity.addComponent('render', {
    meshInstances: [mi],
    layers: [layer],
    castShadows: false,
    receiveShadows: false,
  })
  parent.addChild(entity)
  return entity
}

export class Streetscape {
  readonly app: AppBase
  readonly root: Entity
  readonly surface: Material
  readonly detail: number
  readonly reflected: number
  private readonly strips: {
    root: Entity
    s: number
    extent: number
    levels: { near: Entity; far: Entity; reach: number } | undefined
  }[] = []
  constructor(app: AppBase, root: Entity, surface: Material, detail: number, reflected: number) {
    this.app = app
    this.root = root
    this.surface = surface
    this.detail = detail
    this.reflected = reflected
  }
  add(
    name: string,
    geometry: Fabric | Mesh | (ReturnType<Fabric['distanceMeshes']> & { surface?: Material }),
    s: number,
    extent: number,
    x = 0,
    offset = 0,
  ) {
    let root: Entity
    let levels: { near: Entity; far: Entity; reach: number } | undefined
    if ('far' in geometry) {
      const surface = geometry.surface ?? this.surface
      root = new Entity(`Group · ${name}`)
      this.root.addChild(root)
      levels = {
        near: instance(root, name, geometry.near, surface, this.detail),
        far: instance(root, `${name} · distant`, geometry.far, surface, this.detail),
        reach: geometry.reach,
      }
      instance(root, `${name} · reflection`, geometry.far, surface, this.reflected)
    } else {
      const geometryMesh = geometry instanceof Fabric ? geometry.bake(this.app) : geometry
      root = instance(this.root, name, geometryMesh, this.surface)
    }
    root.setLocalPosition(x, 0, -s + offset)
    root.enabled = false
    this.strips.push({ root, s, extent, levels })
    return root
  }

  update(s: number) {
    for (const strip of this.strips) {
      const gap = Math.abs(s - strip.s)
      const on = gap < strip.extent
      if (on && strip.levels) {
        const active = gap < strip.levels.reach
        strip.levels.near.enabled = active
        strip.levels.far.enabled = !active
      }
      if (on !== strip.root.enabled) strip.root.enabled = on
    }
  }
}
