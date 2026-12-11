import { Application, Entity, Mesh, MeshInstance, StandardMaterial, calculateNormals } from 'playcanvas'

type Point = [number, number, number]

// Batch the flat-coloured faces of each static block or moving part in one draw.
// Local +Z here means forward, converted to PlayCanvas -Z on upload.
export class Shape {
  points: number[] = []
  indices: number[] = []
  colors: number[] = []

  face(color: number, ...vertices: Point[]) {
    const n = this.points.length / 3
    for (const [x, y, z] of vertices) {
      this.points.push(x, y, -z)
      this.colors.push(color >> 16, (color >> 8) & 255, color & 255, 255)
    }
    for (let i = 2; i < vertices.length; i++) this.indices.push(n, n + i - 1, n + i)
  }

  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, topW = w, topD = d) {
    const row = (a: number, b: number, v: number): Point[] => [
      [x - a / 2, v, z - b / 2],
      [x + a / 2, v, z - b / 2],
      [x + a / 2, v, z + b / 2],
      [x - a / 2, v, z + b / 2],
    ]
    const lo = row(w, d, y - h / 2),
      hi = row(topW, topD, y + h / 2)
    this.face(c, ...hi)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(c, lo[i], lo[j], hi[j], hi[i])
    }
    this.face(c, ...lo.reverse())
  }

  // Polygon rings, either vertical or along the axle of a wheel.
  round(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    height: number,
    n = 12,
    top = r,
    axle = false,
  ) {
    const point = (i: number, t: number): Point => {
      const a = (i * 2 * Math.PI) / n,
        radius = t ? top : r
      const u = Math.cos(a) * radius,
        v = Math.sin(a) * radius,
        l = (t - 0.5) * height
      return axle ? [x + l, y - u, z + v] : [x + u, y + l, z + v]
    }
    const a = Array.from({ length: n }, (_, i) => point(i, 0))
    const b = a.map((_, i) => point(i, 1))
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.face(c, a[i], a[j], b[j], b[i])
    }
    this.face(c, ...b)
    this.face(c, ...a.reverse())
  }

  make(app: Application, name: string, shadow = true) {
    const mesh = new Mesh(app.graphicsDevice)
    mesh.setPositions(this.points)
    mesh.setNormals(calculateNormals(this.points, this.indices))
    mesh.setColors32(this.colors)
    mesh.setIndices(this.indices)
    mesh.update()
    const mat = new StandardMaterial()
    mat.diffuse.set(1, 1, 1)
    mat.diffuseVertexColor = true
    mat.vertexColorGamma = true
    mat.update()
    const part = new Entity(name)
    part.addComponent('render', { meshInstances: [new MeshInstance(mesh, mat)], castShadows: shadow })
    app.root.addChild(part)
    return part
  }
}
