import {
  type AppBase,
  Camera,
  type Entity,
  GAMMA_NONE,
  GraphNode,
  LAYERID_WORLD,
  Layer,
  type Light,
  type MeshInstance,
  PIXELFORMAT_DEPTH,
  PIXELFORMAT_R32F,
  PIXELFORMAT_RGBA8,
  PIXELFORMAT_RGBA16F,
  PIXELFORMAT_SRGBA8,
  RENDERTARGET_ORIGIN_BOTTOM,
  type RenderComponent,
  RenderPass,
  RenderTarget,
  SHADER_FORWARD,
  SHADER_PREPASS,
  Texture,
  TONEMAP_NEUTRAL,
  TONEMAP_NONE,
  WebgpuGraphicsDevice,
} from 'playcanvas'
import { CompilationBudget } from '../world/compilation.ts'

// PlayCanvas creates a WebGPU pipeline on the first draw. Compiling a shader
// alone misses the vertex layout, depth, sample count and blend state.
export function warm(
  app: AppBase,
  root: Entity,
  hdr: boolean,
  secondary: { detail: number; rear: number } & (
    | { pass: number; layer: number }
    | { sun: Light; reflected: Layer }
  ),
  budget?: CompilationBudget,
) {
  if (!(app.graphicsDevice instanceof WebgpuGraphicsDevice))
    throw new Error('WebGPU required for pipeline warm-up')
  const device = app.graphicsDevice
  const world = app.scene.layers.getLayerById(LAYERID_WORLD)
  if (!world) return
  const unlit = new Layer()
  const night = 'pass' in secondary
  // Shadow bias is baked into the WebGPU pipeline. The active field sun has a different bias.
  const sun = night ? undefined : secondary.sun
  const foreground = night ? unlit : budget ? world : new Layer()
  if (sun && !budget) {
    // Practice has no active sun. Capture the city's light layout offscreen, including
    // a depth binding for WebGPU, without adding the light to the live scene.
    const enabled = sun.enabled
    const clustered = app.scene.clusteredLightingEnabled
    try {
      sun.enabled = true
      foreground.getLightList(clustered).update([sun], clustered)
    } finally {
      sun.enabled = enabled
    }
    app.renderer._shadowRendererDirectional.prepareShadowMap(sun)
  }
  const resumed = sun && !budget ? new CompilationBudget() : undefined
  let schedule = budget
  let pending = 0
  async function compile(gpu: GPUDevice, descriptor: GPURenderPipelineDescriptor) {
    pending++
    const policy = schedule
    const start = performance.now()
    const frame = app.frame
    try {
      return await gpu.createRenderPipelineAsync(descriptor)
    } catch (error) {
      if (!device.isContextLost()) console.warn('Pipeline warm-up failed', error)
      return null
    } finally {
      pending--
      policy?.completed(start, performance.now(), app.frame - frame, night)
    }
  }
  // The pinned PlayCanvas patch uses the normal pipeline key and descriptor,
  // but skips the hidden draw until compilation finishes. Live draws never wait on this hook.
  const pipelines: typeof device.renderPipeline & { precompile?: typeof compile } = device.renderPipeline

  function stage(
    format: number,
    samples: number,
    layer: Layer,
    shader: number = SHADER_FORWARD,
    depthInput?: Texture,
  ) {
    const view = new Camera(device)
    view.node = new GraphNode()
    const eye = view.shaderParams
    if (format === PIXELFORMAT_RGBA16F) {
      eye.toneMapping = TONEMAP_NONE
      eye.gammaCorrection = GAMMA_NONE
    } else if (format === PIXELFORMAT_SRGBA8) eye.toneMapping = TONEMAP_NONE
    else if (shader === SHADER_FORWARD || shader === SHADER_PREPASS) eye.toneMapping = TONEMAP_NEUTRAL
    eye.sceneDepthMapLinear = !!depthInput || shader === SHADER_PREPASS
    const sceneDepth = depthInput ? device.scope.resolve('uSceneDepthMap') : undefined
    const texture = new Texture(device, {
      name: 'Pipeline warm-up',
      width: 2,
      height: 2,
      format,
      mipmaps: false,
    })
    const shadow = format === PIXELFORMAT_DEPTH
    const target = new RenderTarget(
      shadow
        ? { depthBuffer: texture, origin: RENDERTARGET_ORIGIN_BOTTOM }
        : { colorBuffer: texture, samples, depth: true },
    )
    view.renderTarget = target
    const pass = new RenderPass(device)
    pass.init(target)
    pass.setClearDepth(1)
    const visible = layer.getCulledInstances(view).opaque
    pass.execute = () => {
      const renderer = app.renderer
      if (shadow && sun) {
        const caster = renderer.shadowRenderer
        renderer.setCameraUniforms(view, target)
        renderer.setupViewUniformBuffers(caster.viewUniformFormat, null)
        renderer.setupViewport(view, target)
        caster.setupRenderState(device, sun)
        caster.submitCasters(visible, sun, view)
      } else {
        renderer.renderForwardLayer(view, target, layer, false, shader)
      }
    }
    const seen = new Set<string>()
    const items: MeshInstance[] = []
    let cursor = 0
    return {
      texture,
      add(item: MeshInstance, key: string) {
        if (seen.has(key)) return
        seen.add(key)
        items.push(item)
      },
      draw() {
        // The first mesh selects the shared vertex layout. Match the live driver
        // body before its head, and the distant traffic batch before close cars.
        const item = night ? items.pop() : items[cursor++]
        if (!item) return false
        const part = item.mesh?.primitive[item.renderStyle]
        if (!part) return true
        // This offscreen pass runs after all live cameras. Submit just the
        // first triangle of the original mesh, then restore its draw range.
        const count = part.count
        const previousDepth: unknown = sceneDepth?.getValue()
        sceneDepth?.setValue(depthInput)
        visible.push(item)
        part.count = Math.min(3, count)
        pipelines.precompile = compile
        try {
          pass.render()
        } finally {
          delete pipelines.precompile
          part.count = count
          visible.length = 0
          sceneDepth?.setValue(previousDepth)
          device.setDrawStates()
          device.setAlphaToCoverage(false)
        }
        return true
      },
      destroy() {
        pass.destroy()
        view.destroy()
        target.destroy()
        texture.destroy()
      },
    }
  }

  const depth = night && hdr ? stage(PIXELFORMAT_R32F, 1, unlit, SHADER_PREPASS) : null
  const main = stage(
    hdr ? PIXELFORMAT_RGBA16F : device.backBufferFormat,
    hdr ? 4 : device.samples,
    foreground,
    SHADER_FORWARD,
    depth?.texture,
  )
  const reflection = night || hdr ? stage(PIXELFORMAT_RGBA16F, 1, foreground) : null
  const mirror = stage(PIXELFORMAT_SRGBA8, 1, foreground)
  const lamp = night ? stage(PIXELFORMAT_RGBA8, 1, unlit, secondary.pass) : null
  const shadow = sun ? stage(PIXELFORMAT_DEPTH, 1, unlit) : null
  const stages = [main, reflection, depth, lamp, shadow, mirror]
  for (const component of root.findComponents('render') as RenderComponent[]) {
    // The disabled GLB originals were packed into the live coach meshes.
    if (!night && !component.enabled) continue
    for (const item of component.meshInstances) {
      if (!item.material || !item.mesh) continue
      const key = [
        item.material.id,
        item.mesh.vertexBuffer.format.renderingHash,
        item.instancingData?.vertexBuffer?.format.renderingHash,
        !!item.morphInstance,
        item.node.worldScaleSign,
      ].join(' ')
      if (night && component.layers.includes(secondary.layer)) {
        lamp?.add(item, key)
        if (component.layers.length === 1) continue
      }
      const worldLayer = component.layers.includes(LAYERID_WORLD)
      if (worldLayer || component.layers.includes(secondary.detail)) {
        main.add(item, key)
        if (item.material.depthWrite) depth?.add(item, key)
      }
      if (item.castShadows) shadow?.add(item, key)
      const reflected = night
        ? component.layers.some(
            (id) => id !== secondary.detail && id !== secondary.rear && id !== secondary.layer,
          )
        : secondary.reflected.meshInstancesSet.has(item)
      if (reflected) reflection?.add(item, key)
      if ((!night && worldLayer) || component.layers.includes(secondary.rear)) mirror.add(item, key)
    }
  }
  return new Promise<void>((resolve) => {
    let index = 0
    function stop() {
      app.off('frameupdate', request)
      app.off('postrender', advance)
      app.off('destroy', stop)
      for (const stage of stages) stage?.destroy()
      resolve()
    }
    function request() {
      if (!app.autoRender) app.renderNextFrame = true
    }
    function advance() {
      if (!root.enabled) {
        // A cancelled practice load can outlive the curtain and overlap a new harvest.
        if (resumed) schedule = world?.meshInstances.length ? resumed : undefined
        if (schedule && !schedule.ready(performance.now())) return
        const batch = schedule ? 1 : 12
        let remaining = batch
        while (index < stages.length && pending < batch && remaining > 0) {
          if (stages[index]?.draw()) remaining--
          else index++
        }
        if (pending || index < stages.length) return
      }
      stop()
    }
    if (!budget) app.on('frameupdate', request)
    app.on('postrender', advance)
    app.on('destroy', stop)
  })
}
