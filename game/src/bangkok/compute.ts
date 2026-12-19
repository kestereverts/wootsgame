import { type AppBase, Compute, SHADERLANGUAGE_WGSL, Shader, WebgpuGraphicsDevice } from 'playcanvas'
import { graphicsReady } from '../world/assets.ts'
import { type CompilationBudget, compilationQueue } from '../world/compilation.ts'

export type Kernel = (name: string, cshader: string) => Promise<Compute>

// The pinned engine's Compute constructor looks up its pipeline immediately.
// Prepare that exact layout first, retrying if a reset invalidates it.
export function kernels(app: AppBase, signal: AbortSignal, budget?: CompilationBudget): Kernel {
  return async (name, cshader) => {
    const device = app.graphicsDevice
    if (!(device instanceof WebgpuGraphicsDevice)) throw new Error('WebGPU required for Bangkok lighting')
    if (budget) await budget.wait(signal)
    await graphicsReady(app, signal)
    const queue = compilationQueue(device)
    const shader = new Shader(device, { name, shaderLanguage: SHADERLANGUAGE_WGSL, cshader })
    try {
      for (;;) {
        while (queue.pending) {
          await queue.idle()
          await graphicsReady(app, signal)
        }
        const start = performance.now()
        const frame = app.frame
        const policy = budget?.foreground ? undefined : budget
        if (await queue.track(device.computePipeline.prepare(shader))) {
          signal.throwIfAborted()
          policy?.completed(start, performance.now(), app.frame - frame, true)
          break
        }
        await graphicsReady(app, signal)
      }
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
}
