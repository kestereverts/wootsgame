import { type AppBase, Compute, SHADERLANGUAGE_WGSL, Shader, WebgpuGraphicsDevice } from 'playcanvas'
import { graphicsReady } from '../world/assets.ts'

// The pinned engine's Compute constructor looks up its pipeline immediately.
// Prepare that exact layout first, retrying if a reset invalidates it.
export async function kernel(app: AppBase, signal: AbortSignal, name: string, cshader: string) {
  const device = app.graphicsDevice
  if (!(device instanceof WebgpuGraphicsDevice)) throw new Error('WebGPU required for Bangkok lighting')
  await graphicsReady(app, signal)
  const shader = new Shader(device, { name, shaderLanguage: SHADERLANGUAGE_WGSL, cshader })
  try {
    while (!(await device.computePipeline.prepare(shader))) await graphicsReady(app, signal)
    signal.throwIfAborted()
    const job = new Compute(device, shader, name)
    app.on('destroy', () => {
      job.destroy()
      shader.destroy()
    })
    return job
  } catch (error) {
    shader.destroy()
    throw error
  }
}
