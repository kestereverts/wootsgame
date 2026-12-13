import { type Application, Entity, LAYERID_WORLD, type Material, type Mesh, MeshInstance } from 'playcanvas'
import { Batch, type Point } from '../world/mesh.ts'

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
}

export type Rect = readonly [number, number, number, number]
type Quad = [Point, Point, Point, Point]

function rectangle(x: number, y: number, z: number, w: number, h: number, yaw: number): Quad {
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

export class Fabric extends Batch {
  private kind = finish.matte
  private uv: number[] = []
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

  private print(rect: Rect, corners: Quad, c: number) {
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

  // The print is the face of the case. A second sheet of metal immediately
  // behind the artwork can win the depth test from across a junction.
  sign(
    rect: Rect,
    [x, y, z]: Point,
    [width, height, depth]: Point,
    rim: number,
    metal: number,
    yaw = 0,
    bothSides = false,
    tint = 0xffffff,
  ) {
    const surface = this.kind
    const dx = (-Math.sin(yaw) * depth) / 2,
      dz = (Math.cos(yaw) * depth) / 2
    const front = rectangle(x + dx, y, z + dz, width, height, yaw)
    const edge = rectangle(x + dx, y, z + dz, width + 2 * rim, height + 2 * rim, yaw)
    const back = rectangle(x - dx, y, z - dz, width + 2 * rim, height + 2 * rim, yaw)
    this.use(finish.metal)
    join(this, metal, back, edge)
    join(this, metal, edge, front)
    if (bothSides) {
      const rear = rectangle(x - dx, y, z - dz, width, height, yaw)
      join(this, metal, rear, back)
      this.use(surface).print(rect, [rear[1], rear[0], rear[3], rear[2]], tint)
    } else this.face(metal, ...back.reverse())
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

  orb(color: number, p: Point, w: number, h: number, d: number, sides = 8) {
    let last = -1
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * 3.12 - 1.56,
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

  bake(app: Application) {
    return this.mesh(app, false, this.uv)
  }

  // Keep the large surfaces and light sources of each street frontage. Bolts,
  // stalks and other subpixel triangles drop out well beyond the side probes.
  distanceMeshes(app: Application, reach: number, minArea: number) {
    const far = new Fabric()
    const vertices = new Int32Array(this.p.length / 3).fill(-1)
    const threshold = 4 * minArea ** 2
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = 3 * (this.indices[i] ?? 0),
        b = 3 * (this.indices[i + 1] ?? 0),
        c = 3 * (this.indices[i + 2] ?? 0)
      const kind = this.colors[(4 * a) / 3 + 3]
      if (kind !== finish.tube && kind !== finish.lamp && kind !== finish.print && kind !== finish.beacon) {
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
  readonly app: Application
  readonly root: Entity
  readonly surface: Material
  private readonly strips: {
    root: Entity
    s: number
    extent: number
    levels: { near: Entity; far: Entity; reach: number } | undefined
  }[] = []
  constructor(app: Application, root: Entity, surface: Material) {
    this.app = app
    this.root = root
    this.surface = surface
  }
  add(
    name: string,
    geometry: Fabric | Mesh | ReturnType<Fabric['distanceMeshes']>,
    s: number,
    extent: number,
    x = 0,
    offset = 0,
  ) {
    let root: Entity
    let levels: { near: Entity; far: Entity; reach: number } | undefined
    if ('far' in geometry) {
      root = new Entity(`Group · ${name}`)
      this.root.addChild(root)
      levels = {
        near: instance(root, name, geometry.near, this.surface),
        far: instance(root, `${name} · distant`, geometry.far, this.surface),
        reach: geometry.reach,
      }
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
