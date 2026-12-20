import { Shader, WebglGraphicsDevice } from 'playcanvas'

export class CompatibilityGraphics extends WebglGraphicsDevice {
  private failed = false
  private generation = 0
  private readonly fail: (error: unknown) => void

  constructor(canvas: HTMLCanvasElement, fail: (error: unknown) => void) {
    super(canvas, { antialias: false, alpha: false })
    this.fail = fail
    this.on('devicelost', this.invalidate, this)
    this.once('destroy', this.invalidate, this)
  }

  private invalidate() {
    this.generation++
  }

  override activateShader() {
    super.activateShader()
    const shader: unknown = this.shader
    if (shader instanceof Shader && shader.failed && !this.failed && !this.contextLost) {
      this.failed = true
      // Let PlayCanvas leave the current draw before tearing down the scene.
      queueMicrotask(() => this.fail(new Error(`WebGL2 shader failed: ${shader.name}`)))
    }
  }

  checkFrame(ready: () => void) {
    if (this.contextLost || this.failed) return
    const error = this.gl.getError()
    if (error === this.gl.NO_ERROR) ready()
    else this.fail(new Error(`WebGL2 error 0x${error.toString(16)}`))
  }

  async submittedFrameReady() {
    // Only wait on covered preparation frames. Never block the live render loop.
    const generation = this.generation
    const gl = this.gl
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!fence) {
      if (!gl.isContextLost()) this.fail(new Error('WebGL2 frame synchronization failed'))
      return false
    }
    gl.flush()
    try {
      while (generation === this.generation && !this.contextLost && !this.failed) {
        const status = gl.clientWaitSync(fence, 0, 0)
        if (status === gl.WAIT_FAILED) {
          if (!gl.isContextLost()) this.fail(new Error('WebGL2 frame submission failed'))
          return false
        }
        if (status !== gl.TIMEOUT_EXPIRED) return true
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      }
      return false
    } finally {
      if (generation === this.generation) gl.deleteSync(fence)
    }
  }
}
