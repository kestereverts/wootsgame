import { type Mesh, Vec3 } from 'playcanvas'

function read(v: Vec3, data: number[], index: number) {
  return v.set(data[3 * index] ?? 0, data[3 * index + 1] ?? 0, data[3 * index + 2] ?? 0)
}

function write(data: number[], index: number, v: Vec3) {
  data[3 * index] = v.x
  data[3 * index + 1] = v.y
  data[3 * index + 2] = v.z
}

// Keep the glTF splits. The unnormalised cross product weights broad faces
// more heavily than their bevels, so the polish stays flat across a panel.
function weightedNormals(p: number[], n: number[], indices: number[], joinLips = false) {
  const sum = new Float32Array(p.length)
  const a = new Vec3()
  const b = new Vec3()
  const c = new Vec3()
  for (let i = 0; i < indices.length; i += 3) {
    const u = indices[i] ?? 0
    const v = indices[i + 1] ?? 0
    const w = indices[i + 2] ?? 0
    read(a, p, u)
    read(b, p, v).sub(a)
    read(c, p, w).sub(a)
    a.cross(b, c)
    for (let j = i; j < i + 3; j++) {
      const k = 3 * (indices[j] ?? 0)
      sum[k] = (sum[k] ?? 0) + a.x
      sum[k + 1] = (sum[k + 1] ?? 0) + a.y
      sum[k + 2] = (sum[k + 2] ?? 0) + a.z
    }
  }
  if (joinLips) smoothProfile(p, n, sum)
  for (let k = 0; k < sum.length; k += 3) {
    a.set(sum[k] ?? 0, sum[k + 1] ?? 0, sum[k + 2] ?? 0)
    if (a.lengthSq() > 1e-18) write(n, k / 3, a.normalize())
  }
}

// Blender's 0.78 rad split separates even adjacent sides of the octagonal
// tubes. Rejoin those normals, preserving the square cuts at the ends.
function smoothProfile(p: number[], n: number[], weights: Float32Array | number[] = n) {
  const groups = new Map<string, number[]>()
  for (let k = 0; k < p.length; k += 3) {
    const key = `${p[k]},${p[k + 1]},${p[k + 2]}`
    const group = groups.get(key)
    if (group) group.push(k)
    else groups.set(key, [k])
  }
  const a = new Vec3()
  const b = new Vec3()
  for (const group of groups.values()) {
    if (group.length < 2) continue
    for (const [i, k] of group.entries()) {
      read(a, n, k / 3)
      for (let j = i + 1; j < group.length; j++) {
        const l = group[j] ?? k
        if (a.dot(read(b, n, l / 3)) < 0.55) continue
        for (let axis = 0; axis < 3; axis++) {
          const value = (weights[k + axis] ?? 0) + (weights[l + axis] ?? 0)
          weights[k + axis] = value
          weights[l + axis] = value
        }
        if (weights === n) {
          read(b, n, k / 3).normalize()
          write(n, k / 3, b)
          write(n, l / 3, b)
        }
      }
    }
  }
}

// Part.stack exports each pressing as six split quads. Pair opposite edges
// before moving a vertex, leaving unrecognised topology entirely untouched.
function bevel(p: number[], indices: number[], start: number, width: number) {
  const corners = new Map<string, number[]>()
  const pairs = new Map<number, [number, number]>()
  const edgeFaces: number[] = []
  const next = new Map<number, number>()
  const face: number[] = []
  for (let i = start; i < start + 36; i += 6) {
    if (indices[i] !== indices[i + 3] || indices[i + 2] !== indices[i + 4]) return false
    for (const j of [0, 1, 2, 5]) {
      const v = indices[i + j]
      if (v === undefined) return false
      face.push(v)
      const key = `${p[3 * v]},${p[3 * v + 1]},${p[3 * v + 2]}`
      const corner = corners.get(key)
      if (corner) corner.push(v)
      else corners.set(key, [v])
    }
  }
  if (corners.size !== 8 || new Set(face).size !== 24) return false
  const ids = new Map<number, number>()
  let id = 0
  for (const corner of corners.values()) {
    if (corner.length !== 3) return false
    for (const v of corner) ids.set(v, id)
    id++
  }
  for (let i = 0; i < face.length; i++) {
    const a = face[i] ?? 0
    const b = face[i % 4 === 3 ? i - 3 : i + 1] ?? 0
    const from = ids.get(a) ?? 0
    const to = ids.get(b) ?? 0
    const reverse = pairs.get(8 * to + from)
    if (reverse) {
      const [c, d] = reverse
      edgeFaces.push(b, a, d, b, d, c)
      next.set(a, d)
      next.set(c, b)
    } else {
      pairs.set(8 * from + to, [a, b])
    }
  }
  if (next.size !== 24 || edgeFaces.length !== 72) return false
  for (const [a, b, c] of corners.values()) {
    if (a === undefined || b === undefined || c === undefined) return false
    if (next.get(a) === b) edgeFaces.push(a, c, b)
    else edgeFaces.push(a, b, c)
  }
  const a = new Vec3()
  const b = new Vec3()
  const points = [new Vec3(), new Vec3(), new Vec3(), new Vec3()]
  for (let i = 0; i < face.length; i += 4) {
    for (const [k, point] of points.entries()) read(point, p, face[i + k] ?? 0)
    for (const [k, point] of points.entries()) {
      a.sub2(points[(k + 1) % 4] ?? point, point)
      b.sub2(points[(k + 3) % 4] ?? point, point)
      a.mulScalar(Math.min(0.23, width / a.length()))
      b.mulScalar(Math.min(0.23, width / b.length()))
      write(p, face[i + k] ?? 0, a.add(b).add(point))
    }
  }
  indices.push(...edgeFaces)
  return true
}

export function coachEdges(part: string, p: number[], n: number[], indices: number[], handrail: boolean) {
  if (handrail) {
    smoothProfile(p, n)
    return
  }
  if (/door [AB]$|threshold$/.test(part)) {
    const end = indices.length
    for (let i = 0; i + 36 <= end; i += 36) {
      if (!bevel(p, indices, i, 0.004)) break
    }
    if (indices.length === end) return
    weightedNormals(p, n, indices)
  } else if (/^(Split mirrors|Mirror (L|R|aisle))$/.test(part)) {
    weightedNormals(p, n, indices, true)
  }
}

export function cutterEdges(mesh: Mesh) {
  const p: number[] = []
  const n: number[] = []
  const indices: number[] = []
  mesh.getPositions(p)
  mesh.getNormals(n)
  mesh.getIndices(indices)
  const end = indices.length
  const teeth: number[] = []
  for (let i = 0; i + 36 <= end; i += 3) {
    const v = 3 * (indices[i] ?? 0)
    if (Math.abs(p[v] ?? 0) > 4.85 || Math.abs((p[v + 2] ?? 0) + 3.814) > 0.006) continue
    if (!bevel(p, indices, i, 0.0045)) continue
    teeth.push(...indices.slice(i, i + 36))
    i += 33
  }
  if (teeth.length === 0) return
  teeth.push(...indices.slice(end))
  weightedNormals(p, n, teeth)
  mesh.setPositions(p)
  mesh.setNormals(n)
  mesh.setIndices(indices)
  mesh.update()
}
