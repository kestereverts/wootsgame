import {
  type GraphicsDevice,
  type GraphNode,
  type IndexBuffer,
  type RenderComponent,
  RenderTarget,
  Texture,
  type VertexBuffer,
} from 'playcanvas'
import type { Lighting } from './exposure.ts'

type Geometry = VertexBuffer | IndexBuffer

function geometry(root: GraphNode) {
  const buffers = new Set<Geometry>()
  root.forEach((node) => {
    if (!('render' in node)) return
    const render = node.render as RenderComponent | undefined
    // Every sky and mirror shares the engine's own sphere and plane.
    if (render?.type !== 'asset') return
    for (const { mesh, instancingData } of render.meshInstances) {
      if (mesh?.vertexBuffer) buffers.add(mesh.vertexBuffer)
      for (const index of mesh?.indexBuffer ?? []) if (index) buffers.add(index)
      if (instancingData?.vertexBuffer) buffers.add(instancingData.vertexBuffer)
    }
  })
  return buffers
}

/**
 * Frees the GPU copies of the jobs off screen. PlayCanvas keeps the source of every buffer and
 * texture, so a parked job returns without rebuilding its scene or shaders.
 */
export class Residency {
  private readonly device: GraphicsDevice
  private readonly jobs = new Map<Lighting, { buffers: Geometry[]; textures: Texture[] }>()
  private readonly parked = new Set<Geometry>()
  private known = new Set<Texture>()

  constructor(device: GraphicsDevice) {
    this.device = device
  }

  /** Register a finished scene and every texture created since the previous one. */
  add(job: Lighting, root: GraphNode) {
    const buffers = geometry(root)
    for (const other of this.jobs.values()) {
      const shared = other.buffers.filter((buffer) => buffers.has(buffer))
      other.buffers = other.buffers.filter((buffer) => !buffers.has(buffer))
      for (const buffer of shared) {
        buffers.delete(buffer)
        if (this.parked.has(buffer)) this.resume(buffer)
      }
    }
    const targets = new Set<Texture>()
    for (const target of this.device.targets)
      if (target instanceof RenderTarget)
        for (const image of [target.colorBuffer, target.depthBuffer])
          if (image instanceof Texture) targets.add(image)
    const textures = [...this.device.textures].filter(
      // Drawn textures have no source to return from.
      (texture) => !this.known.has(texture) && !targets.has(texture) && !!texture.getSource(),
    )
    this.known = new Set(this.device.textures)
    this.jobs.set(job, { buffers: [...buffers], textures })
  }

  private park(job: Lighting) {
    const { buffers, textures } = this.jobs.get(job) ?? { buffers: [], textures: [] }
    for (const buffer of buffers) {
      if (this.parked.has(buffer) || !buffer.impl.initialized) continue
      buffer.impl.destroy(this.device)
      buffer.adjustVramSizeTracking(this.device._vram, -buffer.numBytes)
      this.parked.add(buffer)
    }
    // A texture uploads its source again when a material next samples it.
    for (const texture of textures) {
      if (!this.device.textures.has(texture) || !texture.getSource()) continue
      texture.adjustVramSizeTracking(this.device._vram, -texture._gpuSize)
      texture._gpuSize = 0
      texture.recreateImpl(false)
    }
  }

  restore(job: Lighting) {
    for (const buffer of this.jobs.get(job)?.buffers ?? []) if (this.parked.has(buffer)) this.resume(buffer)
  }

  private resume(buffer: Geometry) {
    this.parked.delete(buffer)
    buffer.unlock()
    buffer.adjustVramSizeTracking(this.device._vram, buffer.numBytes)
  }

  /** Parks before restoring, so two jobs never share the GPU. The upload falls on the cut between them. */
  show(job: Lighting | null) {
    for (const other of this.jobs.keys()) if (other !== job) this.park(other)
    if (job) this.restore(job)
  }

  /** The engine uploads everything again after a lost context. */
  reset(job: Lighting | null) {
    this.parked.clear()
    this.show(job)
  }
}
