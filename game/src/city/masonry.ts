import {
  type AppBase,
  calculateNormals,
  Mesh,
  PRIMITIVE_TRIANGLES,
  SEMANTIC_COLOR,
  SEMANTIC_NORMAL,
  SEMANTIC_POSITION,
  type StandardMaterial,
  TYPE_FLOAT32,
  TYPE_UINT8,
  VertexBuffer,
  VertexFormat,
} from 'playcanvas'
import { type Batch, draw, only } from '../world/mesh.ts'
import { partition, Section, visibleSections } from './visible.ts'

export function masonry(app: AppBase, material: StandardMaterial, layer: number, vertices: number) {
  const device = app.graphicsDevice
  const format = new VertexFormat(device, [
    { semantic: SEMANTIC_POSITION, components: 3, type: TYPE_FLOAT32 },
    { semantic: SEMANTIC_NORMAL, components: 3, type: TYPE_FLOAT32 },
    { semantic: SEMANTIC_COLOR, components: 4, type: TYPE_UINT8, normalize: true },
  ])
  const bytes = new Uint8Array(format.size * vertices)
  const floats = new Float32Array(bytes.buffer)
  const sections: Section[] = []
  let base = 0
  function add(batch: Batch) {
    const normals = calculateNormals(batch.p, batch.indices)
    for (let i = 0; i < batch.p.length / 3; i++) {
      const offset = (base + i) * 7
      for (let j = 0; j < 3; j++) {
        floats[offset + j] = batch.p[i * 3 + j] ?? 0
        floats[offset + j + 3] = normals[i * 3 + j] ?? 0
      }
      for (let j = 0; j < 4; j++) bytes[offset * 4 + 24 + j] = batch.colors[i * 4 + j] ?? 0
    }
    const indices = new Uint32Array(batch.indices)
    const owner = new Section(indices)
    owner.box.compute(batch.p)
    partition(batch, sections, 192, base, owner)
    base += batch.p.length / 3
    return owner
  }
  function finish() {
    const mesh = new Mesh(device)
    mesh.vertexBuffer = new VertexBuffer(device, format, vertices, { data: bytes })
    mesh.primitive[0] = { type: PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: 0, indexed: true }
    const entity = draw(app, 'City blocks', mesh, material)
    only(entity, layer)
    const instance = entity.render?.meshInstances[0]
    if (!instance) throw new Error('Empty city block')
    visibleSections(app, instance, sections, 1)
  }
  return { add, finish }
}
