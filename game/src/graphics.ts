import {
  AppBase,
  AppOptions,
  CameraComponentSystem,
  ContainerHandler,
  IndexBuffer,
  LightComponentSystem,
  RenderComponentSystem,
  ScriptComponentSystem,
  TextureHandler,
  VertexBuffer,
  WebgpuGraphicsDevice,
} from 'playcanvas'

type Failure = (error: unknown) => void

// PlayCanvas 2.24 appends WebGL2 to createGraphicsDevice's device list even when only WebGPU is requested.
class Graphics extends WebgpuGraphicsDevice {
  private current: GPUDevice | undefined
  private readonly fail: Failure

  constructor(canvas: HTMLCanvasElement, fail: Failure) {
    // Medium and High resolve MSAA in CameraFrame. Low draws straight to this canvas.
    super(canvas, { antialias: false, alpha: false })
    this.fail = fail
    this.on('devicelost', this.detach, this)
    this.on('devicerestorefailed', fail)
    this.once('destroy', this.detach, this)
  }

  private readonly report = (event: GPUUncapturedErrorEvent) => this.fail(event.error)

  private detach() {
    this.current?.removeEventListener('uncapturederror', this.report)
    this.current = undefined
  }

  override async handleDeviceLost(info: GPUDeviceLostInfo) {
    try {
      await super.handleDeviceLost(info)
    } catch (error) {
      // PlayCanvas catches device creation failures, but resource restoration can throw as well.
      this.fail(error)
    }
  }

  override postInit() {
    // A GLB decoder already in flight can upload geometry after PlayCanvas's
    // loss sweep. Discard those handles before 2.24 creates the new quad
    // buffers. restoreContext will upload each mesh from its CPU copy.
    if (this.contextLost) {
      for (const buffer of this.buffers) {
        if (buffer instanceof VertexBuffer || buffer instanceof IndexBuffer) buffer.loseContext()
      }
    }
    super.postInit()
  }

  override async createDevice() {
    const result = await super.createDevice()
    if (!result) return result
    const context = this.gpuContext
    if (!(context instanceof GPUCanvasContext)) throw new Error('WebGPU canvas unavailable')
    // Older WebGPU browsers lack getConfiguration. PlayCanvas 2.24 stores the configured device in wgpu.
    const device: unknown =
      typeof context.getConfiguration === 'function'
        ? context.getConfiguration()?.device
        : Reflect.get(this, 'wgpu')
    if (!(device instanceof GPUDevice)) throw new Error('Missing configured WebGPU device')
    // PlayCanvas calls createDevice before rebuilding resources on every recovery.
    this.current = device
    device.pushErrorScope('validation')
    device.addEventListener('uncapturederror', this.report)
    return result
  }

  async checkFrame(ready: () => void) {
    const device = this.current
    if (!device) return
    try {
      const error = await device.popErrorScope()
      if (device !== this.current || this.contextLost) return
      if (error) this.fail(error)
      else ready()
    } catch (error) {
      if (device === this.current) this.fail(error)
    }
  }

  async submittedFrameReady() {
    const device = this.current
    if (!device) return false
    try {
      await device.queue.onSubmittedWorkDone()
      return this.current === device && !this.contextLost
    } catch (error) {
      if (this.current === device && !this.contextLost) this.fail(error)
      return false
    }
  }
}

async function createDevice(canvas: HTMLCanvasElement, fail: Failure) {
  const renderer = new URLSearchParams(location.search).get('renderer')
  // iPhone WebKit can lose its GPU process in Bangkok after successful device creation,
  // even on Low. Choose before the first frame so all jobs use the same device.
  const compatibility =
    renderer === 'webgl2' || (renderer !== 'webgpu' && /\biPhone\b/.test(navigator.userAgent))
  if (!compatibility && isSecureContext && navigator.gpu) {
    let device: Graphics | undefined
    try {
      device = new Graphics(canvas, fail)
      if (!(await device.initWebGpu(undefined, undefined))) throw new Error('No WebGPU device')
      return device
    } catch (error) {
      device?.destroy()
      console.warn('WebGPU initialization failed, trying WebGL2', error)
      // A canvas that has already acquired a WebGPU context cannot switch to WebGL2.
      const fresh = canvas.cloneNode(false)
      if (!(fresh instanceof HTMLCanvasElement)) throw error
      canvas.replaceWith(fresh)
      canvas = fresh
    }
  }
  const { CompatibilityGraphics } = await import('./webgl.ts')
  return new CompatibilityGraphics(canvas, fail)
}

export async function createApplication(canvas: HTMLCanvasElement, fail: Failure) {
  const graphicsDevice = await createDevice(canvas, fail)
  try {
    const options = new AppOptions()
    options.graphicsDevice = graphicsDevice
    options.componentSystems = [
      RenderComponentSystem,
      CameraComponentSystem,
      LightComponentSystem,
      ScriptComponentSystem,
    ]
    options.resourceHandlers = [TextureHandler, ContainerHandler]
    const app = new AppBase(graphicsDevice.canvas)
    app.init(options)
    return { app, graphicsDevice }
  } catch (error) {
    graphicsDevice.destroy()
    throw error
  }
}
