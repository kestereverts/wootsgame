import { PIXELFORMAT_R32U, Shader, type Texture, WebglGraphicsDevice } from 'playcanvas'
import type { Compatibility } from './compatibility.ts'
import { translateShaders } from './webgl-shaders.ts'

translateShaders()

export class CompatibilityGraphics extends WebglGraphicsDevice implements Compatibility {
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
    this.linking.clear()
  }

  uploadRows(texture: Texture, data: Float32Array | Uint32Array, rows: number) {
    if (this.contextLost) return
    const { gl } = this
    this.setTexture(texture, 0)
    this.activeTexture(0)
    this.bindTexture(texture)
    this.setUnpackFlipY(false)
    this.setUnpackPremultiplyAlpha(false)
    this.setUnpackAlignment(4)
    const { width } = texture
    const [format, type] =
      data instanceof Float32Array
        ? [gl.RGBA, gl.FLOAT]
        : [texture.format === PIXELFORMAT_R32U ? gl.RED_INTEGER : gl.RGBA_INTEGER, gl.UNSIGNED_INT]
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, rows, format, type, data)
  }

  preparing = false
  private readonly linking = new Set<Shader>()

  linked() {
    const complete = this.gl.getExtension('KHR_parallel_shader_compile')
    for (const shader of this.linking) {
      const done =
        shader.ready ||
        shader.failed ||
        !complete ||
        this.gl.getProgramParameter(shader.impl.glProgram, complete.COMPLETION_STATUS_KHR)
      if (done) this.linking.delete(shader)
    }
    return !this.linking.size
  }

  override activateShader() {
    // PlayCanvas skips a draw with this flag until its program has linked.
    if (this.preparing) this.shaderAsyncCompile = true
    super.activateShader()
    const shader: unknown = this.shader
    if (this.preparing && shader instanceof Shader && !shader.ready && !shader.failed)
      this.linking.add(shader)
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
