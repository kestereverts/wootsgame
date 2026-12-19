import {
  type AppBase,
  BoundingBox,
  BUFFER_DYNAMIC,
  type Camera,
  type CameraComponent,
  type Entity,
  INDEXFORMAT_UINT32,
  IndexBuffer,
  type MeshInstance,
  Plane,
  PROJECTION_ORTHOGRAPHIC,
} from 'playcanvas'
import type { Batch } from '../world/mesh.ts'

export class Section {
  readonly box = new BoundingBox()
  readonly indices: Uint32Array
  enabled = true
  shadow = true
  owner?: Section

  constructor(indices: Uint32Array) {
    this.indices = indices
  }
}

export function partition(batch: Batch, sections: Section[], triangles: number, base = 0, owner?: Section) {
  const positions = batch.p
  const step = 3 * triangles
  const indices = owner?.indices ?? new Uint32Array(batch.indices)
  for (let start = 0; start < indices.length; start += step) {
    const slice = indices.subarray(start, start + step)
    let x = Infinity,
      y = Infinity,
      z = Infinity,
      u = -Infinity,
      v = -Infinity,
      w = -Infinity
    for (let j = 0; j < slice.length; j++) {
      const index = slice[j] ?? 0
      const a = positions[index * 3] ?? 0,
        b = positions[index * 3 + 1] ?? 0,
        c = positions[index * 3 + 2] ?? 0
      x = Math.min(x, a)
      y = Math.min(y, b)
      z = Math.min(z, c)
      u = Math.max(u, a)
      v = Math.max(v, b)
      w = Math.max(w, c)
      slice[j] = index + base
    }
    const section = new Section(slice)
    if (owner) section.owner = owner
    section.box.center.set((x + u) / 2, (y + v) / 2, (z + w) / 2)
    section.box.halfExtents.set((u - x) / 2 + 0.01, (v - y) / 2 + 0.01, (w - z) / 2 + 0.01)
    sections.push(section)
  }
}

export function staticSections(app: AppBase, entity: Entity | undefined, batch: Batch, views: number) {
  const instance = entity?.render?.meshInstances[0]
  if (!instance) return
  const sections: Section[] = []
  partition(batch, sections, 48)
  visibleSections(app, instance, sections, views)
}

// Each camera needs a separate range. All views are encoded before WebGPU submits the frame.
export function visibleSections(app: AppBase, instance: MeshInstance, sections: Section[], views: number) {
  const mesh = instance.mesh
  const draw = mesh?.primitive[0]
  if (!mesh || !draw) throw new Error('Missing indexed geometry')
  const size = sections.reduce((total, section) => total + section.indices.length, 0)
  const data = new Uint32Array((views + Number(instance.castShadows)) * size)
  const buffer = new IndexBuffer(app.graphicsDevice, INDEXFORMAT_UINT32, data.length, BUFFER_DYNAMIC, data)
  mesh.indexBuffer[0]?.destroy()
  mesh.indexBuffer[0] = buffer
  draw.indexed = true
  draw.count = 3
  function range(index: number) {
    return { base: size * index, count: 0, visible: new Uint8Array(sections.length) }
  }
  const shadow = range(views)
  const plane = new Plane()
  const cameras = new Map<Camera, ReturnType<typeof range>>()
  const select = (part: ReturnType<typeof range>) => {
    draw.base = part.base
    draw.count = part.count
  }
  instance.isVisibleFunc = (camera: Camera) => {
    const caster = camera.projection === PROJECTION_ORTHOGRAPHIC
    let part = caster ? shadow : cameras.get(camera)
    if (!part) {
      if (cameras.size === views) throw new Error('Unexpected city camera')
      part = range(cameras.size)
      cameras.set(camera, part)
    }
    let changed = false
    let nearest = Infinity
    if (caster) camera.frustum.getPlane(5, plane)
    let current: Section | undefined
    let show = true
    for (let i = 0; i < sections.length; i++) {
      const section = sections[i]
      if (!section) continue
      const owner = section.owner
      if (owner && owner !== current) {
        current = owner
        show = owner.enabled && (!caster || owner.shadow) && camera.frustum.containsAabb(owner.box)
        if (caster && show) {
          // Keep the sun's depth range fitted to the same nearest block as the separate draws.
          const { center, halfExtents: e } = owner.box
          const n = plane.normal
          const depth = center.dot(n) - Math.abs(n.x) * e.x - Math.abs(n.y) * e.y - Math.abs(n.z) * e.z
          if (depth < nearest) {
            nearest = depth
            instance.setCustomAabb(owner.box)
          }
        }
      }
      const on = Number(
        show && section.enabled && (!caster || section.shadow) && camera.frustum.containsAabb(section.box),
      )
      if (on !== part.visible[i]) {
        part.visible[i] = on
        changed = true
      }
    }
    if (changed) {
      let end = part.base
      for (let i = 0; i < sections.length; i++) {
        const section = sections[i]
        if (!section || !part.visible[i]) continue
        data.set(section.indices, end)
        end += section.indices.length
      }
      part.count = end - part.base
      if (part.count) buffer.unlock(part.base * 4, part.count * 4)
    }
    if (caster) select(part)
    return part.count > 0
  }
  const before = app.scene.on('prerender', (view: CameraComponent) => {
    const part = cameras.get(view.camera)
    if (part) select(part)
  })
  app.on('destroy', () => before.off())
}
