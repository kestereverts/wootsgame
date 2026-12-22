import { type AppBase, CULLFACE_NONE, Texture, Vec3 } from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, only, type Site, setNormals, shade } from './mesh.ts'

function foliageAtlas(app: AppBase, m: Surfaces) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Leaf surface unavailable')
  const rng = stream(speedrunSeed, 'leaflets')
  for (let patch = 0; patch < 4; patch++) {
    const dx = (patch % 2) * 512,
      dy = Math.floor(patch / 2) * 512
    ctx.save()
    ctx.translate(dx, dy)
    ctx.beginPath()
    ctx.rect(2, 2, 508, 508)
    ctx.clip()
    for (let i = 0; i < 37; i++) {
      const a = i * 2.4,
        r = Math.sqrt(rng()) * 196,
        x = 256 + Math.cos(a) * r,
        y = 250 + Math.sin(a) * r
      const central = 1 - r / 206
      ctx.strokeStyle = '#625237'
      ctx.lineWidth = 1.3 + central
      ctx.beginPath()
      ctx.moveTo(251, 462)
      ctx.quadraticCurveTo(251, 330, x, y)
      ctx.stroke()
      for (let j = 0; j < 42; j++) {
        const d = Math.sqrt(rng()) * (54 + central * 25),
          theta = rng() * Math.PI * 2
        const u = x + d * Math.cos(theta),
          v = y + d * Math.sin(theta)
        const light = Math.floor(88 + 126 * rng() + 34 * (1 - v / 512))
        const size = 4.6 + 5.1 * rng()
        ctx.fillStyle = `rgb(${light},${light},${light - 22})`
        ctx.beginPath()
        ctx.ellipse(u, v, size * 0.54, size * 1.17, theta + 0.41, 0, Math.PI * 2)
        ctx.fill()
        if (j % 3 === 0) {
          ctx.beginPath()
          ctx.moveTo(u, v)
          ctx.lineTo(u + size * Math.cos(theta + 2), v + size * Math.sin(theta + 2))
          ctx.strokeStyle = '#ffffff45'
          ctx.lineWidth = 0.85
          ctx.stroke()
        }
      }
    }
    ctx.restore()
  }
  const map = new Texture(app.graphicsDevice, {
    name: 'Sunlit leaf clusters',
    width: 1024,
    height: 1024,
    mipmaps: true,
  })
  map.anisotropy = 8
  map.setSource(canvas)
  m.foliage.opacityMap = m.foliage.diffuseMap = map
  m.foliage.opacityMapChannel = 'a'
  m.foliage.alphaTest = 0.48
  m.foliage.alphaToCoverage = true
  m.foliage.cull = CULLFACE_NONE
  m.foliage.twoSidedLighting = false
  app.on('destroy', () => map.destroy())
}

export class Branches {
  readonly wood = new Batch()
  readonly leaves = new Batch()
  readonly uv: number[] = []
  readonly bark: number[] = []
  readonly normals: number[] = []
  limb(a: Vec3, b: Vec3, base: number, tip: number, sides: number) {
    const vector = new Vec3().sub2(b, a)
    const length = vector.length()
    const straight = Math.abs(vector.y) / length > 0.95
    const right = straight ? new Vec3(1, 0, 0) : new Vec3().cross(vector, Vec3.FORWARD).normalize()
    const up = straight ? new Vec3(0, 0, -1) : new Vec3().cross(vector, right).normalize()
    const overlap = straight ? 0.016 : base * 0.3
    const along = vector.normalize().mulScalar(overlap)
    for (let i = 0; i <= sides; i++) {
      const angle = (i * Math.PI * 2) / sides
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const dx = right.x * c + up.x * s,
        dy = right.y * c + up.y * s,
        dz = right.z * c + up.z * s
      const v = this.wood.point(
        [a.x + base * dx - along.x, a.y + base * dy - along.y, a.z + base * dz - along.z],
        0xf3e3bc,
      )
      this.wood.point(
        [b.x + tip * dx + along.x, b.y + tip * dy + along.y, b.z + tip * dz + along.z],
        0xffe6c6,
      )
      const u = (i / sides) * Math.max(0.26, base * 5)
      this.bark.push(u, a.y * 0.51, u, a.y * 0.51 + length * 0.51)
      if (i) this.wood.indices.push(v - 2, v, v + 1, v - 2, v + 1, v - 1)
    }
  }

  spray(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    angle: number,
    tilt: number,
    tint: number,
    variant: number,
  ) {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      st = Math.sin(tilt),
      ct = Math.cos(tilt)
    const v = this.leaves.p.length / 3
    for (const [u, t] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const px = x + r * u * c - h * t * st * s,
        pz = z + r * u * s + h * t * st * c
      this.leaves.point([px, y + h * t * ct, pz], shade(tint, 1 + t * 0.17))
      const nx = px * 0.41,
        nz = pz * 0.41,
        ny = 1.16 + 0.54 * t,
        l = Math.hypot(nx, ny, nz)
      this.normals.push(nx / l, ny / l, nz / l)
      this.uv.push(((variant % 2) + 0.5 + 0.492 * u) * 0.5, (Math.floor(variant / 2) + 0.5 - 0.492 * t) * 0.5)
    }
    this.leaves.indices.push(v, v + 1, v + 2, v, v + 2, v + 3)
  }
  crown(app: AppBase) {
    const mesh = this.leaves.mesh(app, true, this.uv)
    setNormals(mesh, this.normals)
    mesh.update()
    return mesh
  }
}

export function tree(tall: boolean, close: boolean, rootDrop = 0) {
  const form = new Branches()
  const rng = stream(speedrunSeed, tall ? 'avenue' : 'oak')
  const height = tall ? 11.2 : 7.85
  const base = tall ? 0.303 : 0.442
  const sides = close ? 11 : 6
  let root = new Vec3(0, -0.24 - rootDrop, 0)
  let radius = base
  // Raised crowns need a continuous tapered stem down to pavement level.
  function ring(p: Vec3, r: number) {
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * Math.PI * 2
      const v = form.wood.point([p.x + r * Math.cos(angle), p.y, p.z - r * Math.sin(angle)], 0xf3e3bc)
      form.bark.push((2 * i) / sides, p.y * 0.51)
      if (i && v > sides) {
        const lower = v - sides - 1
        form.wood.indices.push(lower - 1, lower, v, lower - 1, v, v - 1)
      }
    }
  }
  if (rootDrop) {
    ring(root, base * 1.25)
    ring(new Vec3(0, 0.39 - rootDrop, 0), base * 0.91)
    ring(new Vec3(-0.034, 1.35 - rootDrop, 0), base * 0.78)
  }
  for (const [fraction, next] of [
    [0.027, 0.69],
    [0.185, 0.565],
    [0.3, 0.52],
    [0.487, 0.38],
    [0.65, 0.275],
    [0.81, 0.16],
    [0.976, 0.021],
  ] as const) {
    const top = new Vec3(0.22 * Math.sin(3.8 * fraction), height * fraction, 0.163 * Math.sin(5.5 * fraction))
    if (rootDrop) ring(top, next * base)
    else form.limb(root, top, radius, next * base, sides)
    root = top
    radius = next * base
  }
  const n = close ? 23 : 12
  for (let i = 0; i < n; i++) {
    const a = 2.4 * i,
      r = i / n
    const radius = (tall ? 1.38 : 3.58) * Math.sqrt(1 - r * r) * (0.72 + 0.38 * rng())
    const joint = new Vec3(0.1, height * (0.191 + 0.64 * r), 0.08)
    const end = new Vec3(
      radius * Math.sin(a),
      joint.y + (tall ? 1.64 : 1.04) + rng() * 0.74,
      radius * Math.cos(a),
    )
    const elbow = new Vec3().lerp(joint, end, 0.44)
    elbow.y -= 0.29
    elbow.x += 0.22 * Math.cos(a)
    const thickness = (1 - r * 0.72) * (tall ? 0.072 : 0.11)
    form.limb(joint, elbow, thickness, thickness * 0.64, close ? 6 : 4)
    form.limb(elbow, end, thickness * 0.64, 0.016, close ? 5 : 3)
    const size = (tall ? 0.91 : 1.72) * (0.73 + 0.34 * rng()) * (1 - 0.23 * r)
    const color = shade(tall ? 0x91aa52 : 0x779443, 0.65 + 0.31 * r + 0.28 * rng())
    for (let j = 0; j < (close ? 5 : 3); j++) {
      const phi = j * 2.24 + a
      const t = j < 2 ? 0.37 : 0.94
      const cx = end.x * t + Math.sin(phi) * size * 0.36,
        cz = end.z * t + Math.cos(phi) * size * 0.36
      const cy = end.y + size * (rng() - 0.48)
      form.spray(cx, cy, cz, size, (tall ? 1.56 : 1.21) * size, phi, (rng() - 0.5) * 1.95, color, i % 4)
      if (close && j === 3) form.limb(elbow, new Vec3(cx, cy, cz), thickness * 0.38, 0.012, 4)
    }
  }
  return form
}

export function groves(
  app: AppBase,
  m: Surfaces,
  layer: number,
  rear: number,
  poplars: Site[],
  oaks: Site[],
  groups: Map<string, Site[]>,
) {
  foliageAtlas(app, m)
  function plant(name: string, tall: boolean, close: boolean, sites: Site[]) {
    if (!sites.length) return
    const plant = tree(tall, close)
    const trunk = draw(app, `${name} trunks`, plant.wood.mesh(app, false, plant.bark), m.bark, close, sites)
    const leaves = draw(app, name, plant.crown(app), m.foliage, close, sites)
    only(trunk, layer)
    if (close) {
      const stem = new Branches()
      stem.limb(new Vec3(), new Vec3(0, tall ? 9 : 5, 0), tall ? 0.29 : 0.46, 0.095, 6)
      only(
        draw(app, `${name} reflected stems`, stem.wood.mesh(app, false, stem.bark), m.bark, false, sites),
        rear,
      )
    } else {
      if (leaves.render) leaves.render.layers = [layer]
    }
  }
  plant('Poplars', true, true, poplars)
  plant(
    'Hedgerow',
    false,
    true,
    oaks.filter(([, , z]) => Math.abs(z) < 78),
  )
  plant(
    'Orchard',
    false,
    false,
    oaks.filter(([, , z]) => Math.abs(z) >= 78),
  )
  const valley = new Branches()
  for (let j = 0; j < 9; j++) {
    const a = j * 2.4,
      r = j > 5 ? 1.46 : 2.6
    valley.spray(
      r * Math.sin(a),
      3.7 + 0.51 * j,
      r * Math.cos(a),
      4.76,
      4.62,
      a + 0.81,
      0.63 * Math.cos(a),
      0x718342,
      j % 4,
    )
  }
  const ridge = new Branches()
  for (let i = 0; i < 3; i++)
    ridge.spray(0.72 * i, 3.8 + i * 1.94, 0.04, 5.5 - i * 0.68, 4.6, i * 0.44, 0.2, 0x405336, i)
  const skyline = ridge.crown(app)
  const mesh = valley.crown(app)
  for (const [key, sites] of groups) {
    const trees = draw(
      app,
      `Distant woodland ${key}`,
      key === 'Ridge' ? skyline : mesh,
      m.foliage,
      false,
      sites,
    )
    if (trees.render) trees.render.layers = [layer]
  }
}
