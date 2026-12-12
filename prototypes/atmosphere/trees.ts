import {
  type Application,
  BoundingBox,
  CULLFACE_NONE,
  Entity,
  Mesh,
  MeshInstance,
  StandardMaterial,
  Texture,
  Vec3,
  VertexBuffer,
  VertexFormat,
} from 'playcanvas'

export type Plant = [number, number, number, number, number, number]
function seed(n: number) {
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

// Generate a cutout of several hundred leaves, with darker interior branches.
// Separate planes around the crown catch light from different directions.
function canopy(app: Application) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Leaf mask unavailable')
  const random = seed(467)
  for (let i = 0; i < 60; i++) {
    const theta = random() * Math.PI * 2,
      r = 96 * Math.sqrt(random())
    const x = 128 + r * Math.sin(theta),
      y = 128 + r * Math.cos(theta)
    const intensity = Math.floor(118 + random() * 134)
    ctx.fillStyle = 'rgb(' + intensity + ',' + intensity + ',' + intensity + ')'
    ctx.beginPath()
    ctx.ellipse(x, y, 18, 14, theta, 0, Math.PI * 2)
    ctx.fill()
    for (let j = 0; j < 25; j++) {
      ctx.beginPath()
      ctx.ellipse(
        x + random() * 54 - 27,
        y + random() * 54 - 27,
        3 + random() * 4,
        2 + random() * 3,
        random() * 6,
        0,
        Math.PI * 2,
      )
      ctx.fill()
    }
  }
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 5, 5)
  const image = new Texture(app.graphicsDevice, { name: 'Leaf clusters', width: 256, height: 256 })
  image.setSource(canvas)
  const mat = new StandardMaterial()
  mat.name = 'canopy'
  mat.cull = CULLFACE_NONE
  mat.vertexColorGamma = mat.diffuseVertexColor = true
  mat.diffuse.set(1, 1, 1)
  mat.opacityMap = mat.diffuseMap = image
  mat.opacityMapChannel = 'a'
  mat.alphaTest = 0.42
  mat.update()
  return mat
}

export function woodlandKit(app: Application) {
  const leaf = canopy(app)
  return (name: string, sites: Plant[], tall = false) => {
    const random = seed(78)
    const positions: number[] = [],
      normals: number[] = [],
      colors: number[] = [],
      uv: number[] = [],
      indices: number[] = []
    function vertex(
      x: number,
      y: number,
      z: number,
      nx: number,
      ny: number,
      nz: number,
      u: number,
      v: number,
      shade: number,
    ) {
      positions.push(x, y, z)
      normals.push(nx, ny, nz)
      if (!shade) {
        colors.push(87, 61, 42, 255)
        uv.push(0.007, 0.007)
      } else {
        colors.push(121 * shade, 145 * shade, 66 * shade, 255)
        uv.push(u, v)
      }
    }
    function quad() {
      const a = positions.length / 3 - 4
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
    }
    const tau = Math.PI * 2
    for (let k = 0; k < 8; k++) {
      for (const [a, t] of [
        [k, 0],
        [k + 1, 0],
        [k + 1, 1],
        [k, 1],
      ] as const) {
        const x = Math.sin((a * tau) / 8),
          z = Math.cos((a * tau) / 8),
          r = 0.22 - 0.15 * t
        vertex(x * r, 6 * t - 0.3, z * r, x, 0, z, 0, 0, 0)
      }
      quad()
    }
    for (let i = 0; i < 32; i++) {
      const t = i / 32,
        angle = i * 2.4
      const radius = (tall ? 1.12 : 2.6) * Math.sqrt(1 - t * t)
      const x = radius * Math.cos(angle),
        z = radius * Math.sin(angle),
        y = tall ? 2.75 + t * 8.6 : 3.1 + t * 4.8
      const size = (tall ? 1.13 : 1.88) * (0.74 + random() * 0.51) * (1 - 0.33 * t)
      const tint = 0.49 + 0.46 * t + 0.21 * random()
      for (let j = 0; j < 3; j++) {
        const a = angle + j * 1.86
        const tilt = (random() - 0.5) * 2.1
        for (const [u, v] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const) {
          const dx = u * size,
            dz = v * size * Math.sin(tilt)
          vertex(
            x + dx * Math.cos(a) - dz * Math.sin(a),
            y + v * size * Math.cos(tilt),
            z + dx * Math.sin(a) + dz * Math.cos(a),
            x + dx * 0.7,
            0.78 + t + v * 0.49,
            z + dz * 0.7,
            0.5 + 0.5 * u,
            0.5 - 0.5 * v,
            tint + v * 0.13,
          )
        }
        quad()
      }
    }
    const mesh = new Mesh(app.graphicsDevice)
    mesh.setPositions(positions)
    mesh.setNormals(normals)
    mesh.setColors32(colors)
    mesh.setUvs(0, uv)
    mesh.setIndices(indices)
    mesh.update()
    const root = new Entity(name)
    const mi = new MeshInstance(mesh, leaf)
    root.addComponent('render', { meshInstances: [mi], castShadows: true })
    const transforms = new Float32Array(sites.length * 16)
    const lo = new Vec3(Infinity, Infinity, Infinity),
      hi = new Vec3(-Infinity, -Infinity, -Infinity)
    sites.forEach(([x, y, z, w, h, angle], i) => {
      const a = Math.cos(angle) * w,
        b = Math.sin(angle) * w
      transforms.set([a, 0, -b, 0, 0, h, 0, 0, b, 0, a, 0, x, y, z, 1], i * 16)
      const r = 6 * w
      lo.set(Math.min(x - r, lo.x), Math.min(y - h, lo.y), Math.min(z - r, lo.z))
      hi.set(Math.max(x + r, hi.x), Math.max(y + 14 * h, hi.y), Math.max(z + r, hi.z))
    })
    const device = app.graphicsDevice
    const buffer = new VertexBuffer(device, VertexFormat.getDefaultInstancingFormat(device), sites.length, {
      data: transforms,
    })
    mi.setInstancing(buffer, true)
    const box = new BoundingBox()
    box.setMinMax(lo, hi)
    mi.setCustomAabb(box)
    app.root.addChild(root)
    app.on('destroy', () => buffer.destroy())
    return root
  }
}
