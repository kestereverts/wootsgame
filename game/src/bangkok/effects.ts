import {
  type AppBase,
  Entity,
  type FramePass,
  RenderPass,
  RenderPassShaderQuad,
  RenderTarget,
  Texture,
} from 'playcanvas'
import { createExposure } from '../world/exposure.ts'
import type { Quality } from '../world/light.ts'
import { addVisor } from './visor.ts'

function* quads(pass: FramePass): Generator<RenderPassShaderQuad> {
  if (!pass.enabled) return
  // Skip the scene and prepass. Their frameUpdate would ask the live renderer to cull again.
  if (pass instanceof RenderPass && !(pass instanceof RenderPassShaderQuad)) return
  if (!(pass instanceof RenderPassShaderQuad && pass.quadRender)) pass.frameUpdate()
  for (const child of pass.beforePasses) yield* quads(child)
  if (pass instanceof RenderPassShaderQuad && pass.quadRender) yield pass
  for (const child of pass.afterPasses) yield* quads(child)
}

// Build the same effect graph on a detached camera. The bus keeps its own exposure,
// light clusters and full-size attachments while the night variants compile.
export function* nightEffects(app: AppBase, quality: Quality) {
  const device = app.graphicsDevice
  const colorBuffer = new Texture(device, {
    name: 'Pipeline warm-up',
    width: 4,
    height: 4,
    format: device.backBufferFormat,
    mipmaps: false,
  })
  const target = new RenderTarget({ colorBuffer, depth: true, samples: device.samples })
  const node = new Entity('Night effects', app)
  node.enabled = false
  node.addComponent('camera', { layers: [], renderTarget: target })
  if (!node.camera) throw new Error('Missing preparation camera')
  const lens = createExposure(app, node.camera)
  const visor = lens.frame && addVisor(lens.frame)
  try {
    lens.setExposure(quality, 'night')
    const camera = lens.frame?.renderPassCamera
    if (camera) yield* quads(camera)
  } finally {
    visor?.destroy()
    lens.destroy()
    node.destroy()
    target.destroy()
    colorBuffer.destroy()
  }
}
