import { type AppBase, Mesh, SEMANTIC_COLOR, TYPE_UINT8, TYPE_UINT16 } from 'playcanvas'
import { Batch } from '../world/mesh.ts'

type Geometry = {
  positions: Float32Array
  normals: Float32Array
  colors: Float32Array
  uv: Float32Array | null
  indices: Uint32Array
}

// Cluster only within the same finish and rigid part. Keep lamp lenses and
// decals finer than paint so the reflected brake lights don't wink out.
export function cluster(
  source: Geometry,
  spacing: number,
  tyreSize = 0.019,
  lensSize = 0.033,
  decalSize = 0.029,
  axle?: Float32Array,
) {
  const count = source.positions.length / 3
  const hash = new Map<number, number>()
  const mapped = new Uint32Array(count)
  const weights = new Uint16Array(count)
  const points = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    colors = new Float32Array(count * 4),
    uv = new Float32Array(source.uv ? count * 2 : 0)
  const peakRadial = axle ? new Float32Array(count) : null
  const wheelGroup = axle ? new Uint8Array(count) : null
  const grounded = axle ? new Uint8Array(count) : null
  const wheelRadius = axle?.[0] ?? 0
  for (let i = 0; i < count; i++) {
    const tag = source.uv ? Math.round((source.colors[4 * i + 3] ?? 0) * 255) : 0
    const finish = tag % 32
    const group = tag >> 5
    const lens = finish >= 3 && finish <= 5
    const decal = finish >= 13 && finish <= 19
    const size = finish === 8 ? tyreSize : lens ? lensSize : decal ? decalSize : spacing
    const x = source.positions[i * 3] ?? 0,
      y = source.positions[i * 3 + 1] ?? 0,
      z = source.positions[i * 3 + 2] ?? 0
    const block =
      Math.round(x / size) + Math.round(y / size) * 256 + Math.round(z / size) * 65536 + tag * 16777216
    let j = hash.get(block)
    if (j === undefined) {
      j = hash.size
      hash.set(block, j)
    }
    mapped[i] = j
    weights[j] = (weights[j] ?? 0) + 1
    if (peakRadial && wheelGroup && grounded && (group === 1 || group === 2)) {
      wheelGroup[j] = group
      const station = axle?.[group] ?? 0
      const radial = Math.hypot(y - wheelRadius, z - station)
      if (radial > (peakRadial[j] ?? 0)) peakRadial[j] = radial
      if (y < 0.0005) grounded[j] = 1
    }
    for (let k = 0; k < 3; k++) {
      points[j * 3 + k] = (points[j * 3 + k] ?? 0) + (source.positions[i * 3 + k] ?? 0)
      normals[j * 3 + k] = (normals[j * 3 + k] ?? 0) + (source.normals[i * 3 + k] ?? 0)
      colors[j * 4 + k] = (colors[j * 4 + k] ?? 0) + (source.colors[i * 4 + k] ?? 0)
    }
    if (source.uv) {
      colors[j * 4 + 3] = tag / 255
      uv[j * 2] = source.uv[i * 2] ?? 0
      uv[j * 2 + 1] = source.uv[i * 2 + 1] ?? 0
    } else {
      // The bike is split by joint and finish already. Its alpha carries ambient occlusion.
      colors[j * 4 + 3] = (colors[j * 4 + 3] ?? 0) + (source.colors[i * 4 + 3] ?? 0)
    }
  }
  for (let j = 0; j < hash.size; j++) {
    const weight = weights[j] ?? 1
    const length = Math.hypot(normals[3 * j] ?? 0, normals[3 * j + 1] ?? 0, normals[3 * j + 2] ?? 0)
    for (let k = 0; k < 3; k++) {
      points[3 * j + k] = (points[3 * j + k] ?? 0) / weight
      colors[4 * j + k] = (colors[4 * j + k] ?? 0) / weight
      normals[3 * j + k] = length > 0.001 ? (normals[3 * j + k] ?? 0) / length : Number(k === 1)
    }
    if (!source.uv) colors[j * 4 + 3] = (colors[j * 4 + 3] ?? 0) / weight
    if (peakRadial && wheelGroup && grounded) {
      const group = wheelGroup[j] ?? 0
      if (group === 1 || group === 2) {
        const station = axle?.[group] ?? 0
        if (grounded[j]) {
          points[3 * j + 1] = 0
          points[3 * j + 2] = station
        } else {
          const dy = (points[3 * j + 1] ?? 0) - wheelRadius
          const dz = (points[3 * j + 2] ?? 0) - station
          const cur = Math.hypot(dy, dz)
          const target = Math.min(wheelRadius, peakRadial[j] ?? cur)
          if (cur > 0.0001 && target > cur) {
            const k = target / cur
            points[3 * j + 1] = wheelRadius + dy * k
            points[3 * j + 2] = station + dz * k
          }
        }
      }
    }
  }
  const indices: number[] = []
  const faces = new Set<number>()
  const capacity = hash.size
  for (let i = 0; i < source.indices.length; i += 3) {
    const a = mapped[source.indices[i] ?? 0] ?? 0,
      b = mapped[source.indices[i + 1] ?? 0] ?? 0,
      c = mapped[source.indices[i + 2] ?? 0] ?? 0
    if (a === b || a === c || b === c) continue
    const lo = Math.min(a, b, c),
      hi = Math.max(a, b, c)
    const key = (lo * capacity + a + b + c - lo - hi) * capacity + hi
    if (faces.has(key)) continue
    faces.add(key)
    indices.push(a, b, c)
  }
  return {
    positions: points.subarray(0, 3 * capacity),
    normals: normals.subarray(0, 3 * capacity),
    colors: colors.subarray(0, 4 * capacity),
    uv: uv.subarray(0, 2 * capacity),
    indices,
  }
}

export function readGeometry(mesh: Mesh, traffic = true): Geometry {
  const count = mesh.vertexBuffer.numVertices
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    colors = new Float32Array(count * 4),
    uv = traffic ? new Float32Array(count * 2) : null
  const indices = new Uint32Array(mesh.primitive[0]?.count ?? 0)
  mesh.getPositions(positions)
  mesh.getNormals(normals)
  mesh.getColors(colors)
  if (uv) mesh.getUvs(0, uv)
  mesh.getIndices(indices)
  const type = mesh.vertexBuffer.format.elements.find((e) => e.name === SEMANTIC_COLOR)?.dataType
  const scale = type === TYPE_UINT16 ? 65535 : type === TYPE_UINT8 ? 255 : 1
  for (let i = 0; i < colors.length; i++) colors[i] = (colors[i] ?? 0) / scale
  return { positions, normals, colors, uv, indices }
}

function buildMesh(app: AppBase, data: ReturnType<typeof cluster>) {
  const result = new Mesh(app.graphicsDevice)
  result.setPositions(data.positions)
  result.setNormals(data.normals)
  result.setColors(data.colors)
  result.setUvs(0, data.uv)
  result.setIndices(data.indices)
  result.update()
  return result
}

export function middleDistance(app: AppBase, mesh: Mesh, scooter: boolean, axle?: Float32Array) {
  const source = readGeometry(mesh)
  return {
    mid: buildMesh(
      app,
      cluster(source, scooter ? 0.069 : 0.129, scooter ? 0.048 : 0.068, 0.033, 0.029, axle),
    ),
    wet: buildMesh(app, cluster(source, scooter ? 0.145 : 0.22, 0.095, 0.055, 0.09)),
  }
}

export function distant(app: AppBase, scooter: boolean) {
  const paint = 0xffffff,
    glass = 0x203446,
    front = 0xfce6b6,
    tail = 0xba2318,
    tyre = 0x18181b
  const b = new Batch()
  if (scooter) {
    b.box(paint, 0, 0.512, 0, 0.39, 0.53, 1.68)
    b.box(tyre, 0, 0.208, 0, 0.145, 0.414, 1.46)
    b.box(0xce5021, 0, 1.114, 0.17, 0.45, 0.73, 0.433)
    b.box(0x989d9a, 0, 1.528, 0.06, 0.33, 0.31, 0.351)
    b.box(tail, 0, 0.694, 0.862, 0.23, 0.118, 0.081)
    b.box(front, 0, 0.928, -0.654, 0.224, 0.182, 0.145)
  } else {
    b.box(paint, 0, 0.58, 0, 1.824, 0.822, 4.302)
    b.box(glass, 0, 1.142, 0.152, 1.723, 0.688, 2.49, 0, 0.89)
    b.box(0xfedbee, 0, 1.449, 0.15, 1.51, 0.093, 2.196, 0, 0.91)
    b.box(0xcbec9f, 0, 1.557, 0.022, 0.635, 0.143, 0.236, 0, 0.814)
    for (const s of [-1, 1]) {
      b.box(tail, s * 0.652, 0.762, 2.181, 0.413, 0.18, 0.09)
      b.box(front, s * 0.64, 0.722, -2.166, 0.419, 0.173, 0.09)
    }
  }
  const tags = new Map([
    [paint, 1],
    [glass, 2],
    [front, 3],
    [tail, 4],
    [0xcbec9f, 5],
    [0xfedbee, 6],
  ])
  for (let i = 0; i < b.colors.length; i += 4) {
    const c = ((b.colors[i] ?? 0) << 16) | ((b.colors[i + 1] ?? 0) << 8) | (b.colors[i + 2] ?? 0)
    b.colors[i + 3] = tags.get(c) ?? 0
  }
  return b.mesh(app, false, new Array((b.p.length / 3) * 2).fill(0))
}
