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
  MIPMAPFILTER_BOX,
  MIPMAPFILTER_GAUSSIAN,
  PIXELFORMAT_DEPTH,
  PIXELFORMAT_R32F,
  PIXELFORMAT_RGBA8,
  PIXELFORMAT_RGBA16F,
  PIXELFORMAT_SRGBA8,
  RENDERTARGET_ORIGIN_BOTTOM,
  type RenderComponent,
  RenderPass,
  type RenderPassShaderQuad,
  RenderTarget,
  SHADER_FORWARD,
  SHADER_PREPASS,
  Texture,
  TONEMAP_NEUTRAL,
  TONEMAP_NONE,
  WebgpuGraphicsDevice,
} from 'playcanvas'
import { isCompatible } from '../compatibility.ts'
import { CompilationBudget, compilationQueue } from '../world/compilation.ts'

// PlayCanvas creates a WebGPU pipeline on the first draw. Compiling a shader
// alone misses the vertex layout, depth, sample count and blend state.
// WebGL2 runs the same offscreen draws twice. The first run only requests the programs. The second
// draws with them once they have linked, because some drivers finish compiling on first use.
export function warm(
  app: AppBase,
  root: Entity,
  hdr: boolean,
  secondary: { detail: number; rear: number } & (
    | { pass: number; layer: number; effects: () => Iterable<RenderPassShaderQuad> }
    | { sun: Light; reflected: Layer }
  ),
  budget?: CompilationBudget,
) {
  const device = app.graphicsDevice
  const webgl = isCompatible(device) ? device : undefined
  const webgpu = device instanceof WebgpuGraphicsDevice ? device : undefined
  const queue = compilationQueue(device)
  const world = app.scene.layers.getLayerById(LAYERID_WORLD)
  if (!world) return Promise.resolve(false)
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
  const resumed = !budget ? new CompilationBudget() : undefined
  let schedule = budget
  let pending = 0
  async function compile(gpu: GPUDevice, descriptor: GPURenderPipelineDescriptor) {
    pending++
    const policy = schedule
    const start = performance.now()
    const frame = app.frame
    try {
      return await queue.track(gpu.createRenderPipelineAsync(descriptor))
    } catch (error) {
      if (!device.isContextLost()) console.warn('Pipeline warm-up failed', error)
      return null
    } finally {
      pending--
      policy?.completed(start, performance.now(), app.frame - frame, night)
    }
  }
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
    eye.sceneDepthMapPacked = eye.sceneDepthMapLinear && !device.textureFloatRenderable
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
      target,
      add(item: MeshInstance, key: string) {
        if (seen.has(key)) return
        seen.add(key)
        items.push(item)
      },
      rewind() {
        cursor = 0
      },
      draw() {
        // The first mesh selects the shared vertex layout. Match the live driver
        // body before its head, and the distant traffic batch before close cars.
        const item = items[night ? items.length - 1 - cursor : cursor]
        cursor++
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
        try {
          pass.render()
        } finally {
          part.count = count
          visible.length = 0
          sceneDepth?.setValue(previousDepth)
          device.setDrawStates()
          ;(webgl ?? webgpu)?.setAlphaToCoverage(false)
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

  const depth =
    night && hdr
      ? stage(device.textureFloatRenderable ? PIXELFORMAT_R32F : PIXELFORMAT_RGBA8, 1, unlit, SHADER_PREPASS)
      : null
  const main = stage(
    hdr ? PIXELFORMAT_RGBA16F : device.backBufferFormat,
    hdr ? 4 : device.samples,
    foreground,
    SHADER_FORWARD,
    depth?.texture,
  )
  const reflectedFormat = device.textureHalfFloatRenderable ? PIXELFORMAT_RGBA16F : PIXELFORMAT_SRGBA8
  const reflection = night || hdr ? stage(reflectedFormat, 1, foreground) : null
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
  function* prepare() {
    for (const stage of stages) while (stage?.draw()) yield
    if (!night || !reflection) return
    for (const filter of webgpu ? [MIPMAPFILTER_BOX, MIPMAPFILTER_GAUSSIAN] : []) {
      device.setRenderTarget(reflection.target)
      webgpu?.mipmapRenderer.prepare(reflection.texture, filter, compile)
      yield
    }
    if (!hdr) return
    for (const pass of secondary.effects()) {
      const target = pass.renderTarget
      if (!target?.colorBuffer) continue
      target.colorBuffer.name = 'Pipeline warm-up'
      if (webgl) pass.render()
      else {
        device.initRenderTarget(target)
        device.setRenderTarget(target)
        pass.quadRender?.prepare(pass)
      }
      yield
    }
  }
  return new Promise<boolean>((resolve) => {
    let steps = prepare()
    let done = false
    let requested = !webgl
    const restored = device.on('devicerestored', () => {
      steps.return()
      for (const stage of stages) stage?.rewind()
      steps = prepare()
      done = false
      requested = !webgl
    })
    function stop() {
      restored.off()
      app.off('frameupdate', request)
      app.off('postrender', advance)
      app.off('destroy', stop)
      steps.return()
      for (const stage of stages) stage?.destroy()
      // Seeking a replay can make the scene visible before every stage has run.
      resolve(done && !pending)
    }
    function request() {
      if (!app.autoRender && (!budget || budget.foreground)) app.renderNextFrame = true
    }
    function advance() {
      if (!root.enabled) {
        // A cancelled practice load can outlive the curtain and overlap a new harvest.
        schedule = budget?.foreground
          ? undefined
          : (budget ?? (world?.meshInstances.length ? resumed : undefined))
        if (schedule && !schedule.ready(performance.now())) return
        const limit = schedule ? 1 : 24
        const stepsPerFrame = schedule ? 1 : 64
        // Use the engine's exact cache keys. Live draws never wait for this hook.
        const previous = device.renderTarget
        if (webgl) {
          if (!requested && done) {
            if (!webgl.linked()) return
            requested = true
            for (const stage of stages) stage?.rewind()
            steps = prepare()
            done = false
          }
          const start = performance.now()
          webgl.preparing = !requested
          try {
            // Requests are cheap but translate and submit source. Bound them by time.
            do done = !!steps.next().done
            while (!done && !schedule && performance.now() - start < 12)
          } finally {
            webgl.preparing = false
            device.setRenderTarget(previous)
          }
          schedule?.completed(start, performance.now(), 0, night)
          if (!done || !requested) return
          stop()
          return
        }
        if (!webgpu) return
        const pipelines: typeof webgpu.renderPipeline & { precompile?: typeof compile } =
          webgpu.renderPipeline
        pipelines.precompile = compile
        try {
          for (let i = 0; i < stepsPerFrame && queue.pending < limit && !done; i++) done = !!steps.next().done
        } finally {
          delete pipelines.precompile
          device.setRenderTarget(previous)
        }
        if (pending || !done) return
      }
      stop()
    }
    app.on('frameupdate', request)
    app.on('postrender', advance)
    app.on('destroy', stop)
  })
}
