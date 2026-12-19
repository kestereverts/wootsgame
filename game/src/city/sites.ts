import {
  type AppBase,
  BoundingBox,
  type Camera,
  Mat4,
  type Material,
  type Mesh,
  PROJECTION_ORTHOGRAPHIC,
} from 'playcanvas'
import { draw, only, type Site } from '../world/mesh.ts'

export function visibleSites(
  app: AppBase,
  name: string,
  mesh: Mesh,
  material: Material,
  layer: number,
  sites: Site[],
  shadow = false,
) {
  const entity = draw(app, name, mesh, material, shadow, sites)
  only(entity, layer)
  const instance = entity.render?.meshInstances[0]
  const buffer = instance?.instancingData?.vertexBuffer
  if (!instance || !buffer) throw new Error('Empty street furniture')
  const storage = buffer.lock()
  const data = ArrayBuffer.isView(storage)
    ? new Float32Array(storage.buffer, storage.byteOffset, storage.byteLength / 4)
    : new Float32Array(storage)
  const transform = new Mat4()
  const items = sites.map((_, i) => {
    const matrix = data.slice(i * 16, i * 16 + 16)
    transform.data.set(matrix)
    const box = new BoundingBox()
    box.setFromTransformedAabb(mesh.aabb, transform)
    return { matrix, box, visible: true }
  })
  instance.isVisibleFunc = (camera: Camera) => {
    if ((camera.projection === PROJECTION_ORTHOGRAPHIC) !== shadow) return false
    let count = 0,
      changed = false
    for (const item of items) {
      const on = camera.frustum.containsAabb(item.box)
      if (item.visible !== on) {
        changed = true
        item.visible = on
      }
      if (on) {
        if (changed) data.set(item.matrix, count * 16)
        count++
      }
    }
    if (changed) {
      instance.instancingCount = count
      if (count) buffer.unlock(0, count * 64)
    }
    return shadow || count > 0
  }
  return entity
}
