// Runs in the page before PlayCanvas loads. Records every WGSL module and
// pipeline descriptor the browser receives, so the offline compilers see
// exactly the production code after PlayCanvas preprocessing.

export type SerializedValue =
  | null
  | boolean
  | number
  | string
  | SerializedValue[]
  | { [key: string]: SerializedValue }

export interface CapturedModule {
  code: string
  names: string[]
  phases: string[]
}

export interface CapturedPipeline {
  kind: 'render' | 'compute'
  async: boolean
  descriptor: SerializedValue
  phases: string[]
  count: number
  failure?: string
}

export interface Capture {
  modules: CapturedModule[]
  bindGroupLayouts: SerializedValue[]
  pipelineLayouts: number[][]
  pipelines: CapturedPipeline[]
  device: {
    features: string[]
    limits: Record<string, number>
    adapter: Record<string, SerializedValue>
    wgslLanguageFeatures: string[]
  } | null
}

export interface Activity {
  pending: number
  requests: number
  warmRequests: number
  lastRequest: number
  warmTargets: number
}

declare global {
  interface Window {
    shaderCapture?: { phase: string; drain: () => Capture; activity: () => Activity }
  }
}

export interface FeatureSet {
  features: string[]
  languageFeatures: string[]
}

/**
 * With a reference feature set, the device requests only those features and exposes only those
 * WGSL language features, so PlayCanvas emits the WGSL another browser receives.
 */
export function installCaptureHooks(reference: FeatureSet | null) {
  // Firefox runs init scripts in the initial insecure about:blank, which has no WebGPU.
  if (!isSecureContext || typeof GPUDevice === 'undefined') return
  const allowedFeatures = reference?.features ?? null
  if (reference) {
    const native = navigator.gpu.wgslLanguageFeatures
    const shared = new Set(Array.from(native).filter((name) => reference.languageFeatures.includes(name)))
    Object.defineProperty(navigator.gpu, 'wgslLanguageFeatures', { get: () => shared })
  }
  const modules: CapturedModule[] = []
  const moduleIds = new Map<GPUShaderModule, number>()
  const codeIds = new Map<string, number>()
  const bindGroupLayouts: SerializedValue[] = []
  const layoutIds = new Map<GPUBindGroupLayout, number>()
  const pipelineLayouts: number[][] = []
  const pipelineLayoutIds = new Map<GPUPipelineLayout, number>()
  const pipelines: CapturedPipeline[] = []
  const pipelineKeys = new Map<string, number>()
  let device: Capture['device'] = null
  let pending = 0,
    requests = 0,
    warmRequests = 0,
    lastRequest = 0
  const control = { phase: 'boot', drain, activity }

  function warming() {
    const target = window.landscape?.graphicsDevice.renderTarget
    return (target?.colorBuffer ?? target?.depthBuffer)?.name === 'Pipeline warm-up'
  }

  function activity(): Activity {
    let warmTargets = 0
    for (const texture of window.landscape?.graphicsDevice.textures ?? [])
      if (texture.name === 'Pipeline warm-up') warmTargets++
    return { pending, requests, warmRequests, lastRequest, warmTargets }
  }
  window.shaderCapture = control

  function serialize(value: unknown): SerializedValue {
    if (value === null || value === undefined) return null
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return value
    if (value instanceof GPUShaderModule) return { module: moduleIds.get(value) ?? -1 }
    if (value instanceof GPUPipelineLayout) return { pipelineLayout: pipelineLayoutIds.get(value) ?? -1 }
    if (value instanceof GPUBindGroupLayout) return { bindGroupLayout: layoutIds.get(value) ?? -1 }
    if (Array.isArray(value) || (typeof value === 'object' && Symbol.iterator in value)) {
      return Array.from(value as Iterable<unknown>, serialize)
    }
    if (typeof value === 'object') {
      const out: { [key: string]: SerializedValue } = {}
      for (const key of Object.keys(value).sort()) {
        if (key === 'label') continue
        const field: unknown = Reflect.get(value, key)
        if (field !== undefined) out[key] = serialize(field)
      }
      return out
    }
    return String(value)
  }

  function note(list: string[], value: string) {
    if (!list.includes(value)) list.push(value)
  }

  function shaderNames(code: string) {
    const app = window.landscape
    const names: string[] = []
    for (const shader of app?.graphicsDevice.shaders ?? []) {
      const impl: unknown = shader.impl
      if (!impl || typeof impl !== 'object') continue
      for (const field of ['_vertexCode', '_fragmentCode', '_computeCode']) {
        if (Reflect.get(impl, field) === code) names.push(shader.name)
      }
    }
    return names
  }

  function refreshNames() {
    const app = window.landscape
    for (const shader of app?.graphicsDevice.shaders ?? []) {
      const impl: unknown = shader.impl
      if (!impl || typeof impl !== 'object') continue
      for (const field of ['_vertexCode', '_fragmentCode', '_computeCode']) {
        const code: unknown = Reflect.get(impl, field)
        if (typeof code !== 'string') continue
        const id = codeIds.get(code)
        const entry = id === undefined ? undefined : modules[id]
        if (entry) note(entry.names, shader.name)
      }
    }
  }

  function drain(): Capture {
    refreshNames()
    return { modules, bindGroupLayouts, pipelineLayouts, pipelines, device }
  }

  function record(kind: CapturedPipeline['kind'], async: boolean, descriptor: unknown) {
    requests++
    lastRequest = performance.now()
    if (warming()) warmRequests++
    const serialized = serialize(descriptor)
    const key = `${kind}:${JSON.stringify(serialized)}`
    const existing = pipelineKeys.get(key)
    const entry = existing === undefined ? undefined : pipelines[existing]
    if (entry) {
      entry.count++
      if (!async) entry.async = false
      note(entry.phases, control.phase)
      return entry
    }
    const created: CapturedPipeline = {
      kind,
      async,
      descriptor: serialized,
      phases: [control.phase],
      count: 1,
    }
    pipelineKeys.set(key, pipelines.length)
    pipelines.push(created)
    return created
  }

  const proto = GPUDevice.prototype
  const createShaderModule = proto.createShaderModule
  proto.createShaderModule = function (descriptor) {
    const module = createShaderModule.call(this, descriptor)
    let id = codeIds.get(descriptor.code)
    if (id === undefined) {
      id = modules.length
      codeIds.set(descriptor.code, id)
      modules.push({ code: descriptor.code, names: shaderNames(descriptor.code), phases: [] })
    }
    const entry = modules[id]
    if (entry) note(entry.phases, control.phase)
    moduleIds.set(module, id)
    return module
  }
  const createBindGroupLayout = proto.createBindGroupLayout
  proto.createBindGroupLayout = function (descriptor) {
    const layout = createBindGroupLayout.call(this, descriptor)
    const serialized = serialize(descriptor.entries)
    const text = JSON.stringify(serialized)
    let id = bindGroupLayouts.findIndex((entry) => JSON.stringify(entry) === text)
    if (id < 0) {
      id = bindGroupLayouts.length
      bindGroupLayouts.push(serialized)
    }
    layoutIds.set(layout, id)
    return layout
  }
  const createPipelineLayout = proto.createPipelineLayout
  proto.createPipelineLayout = function (descriptor) {
    const layout = createPipelineLayout.call(this, descriptor)
    const groups = Array.from(descriptor.bindGroupLayouts, (group) =>
      group ? (layoutIds.get(group) ?? -1) : -1,
    )
    const text = JSON.stringify(groups)
    let id = pipelineLayouts.findIndex((entry) => JSON.stringify(entry) === text)
    if (id < 0) {
      id = pipelineLayouts.length
      pipelineLayouts.push(groups)
    }
    pipelineLayoutIds.set(layout, id)
    return layout
  }
  const createRenderPipeline = proto.createRenderPipeline
  proto.createRenderPipeline = function (descriptor) {
    record('render', false, descriptor)
    return createRenderPipeline.call(this, descriptor)
  }
  const createRenderPipelineAsync = proto.createRenderPipelineAsync
  proto.createRenderPipelineAsync = async function (descriptor) {
    const entry = record('render', true, descriptor)
    pending++
    try {
      return await createRenderPipelineAsync.call(this, descriptor)
    } catch (error) {
      entry.failure = String(error)
      throw error
    } finally {
      pending--
      lastRequest = performance.now()
    }
  }
  const createComputePipeline = proto.createComputePipeline
  proto.createComputePipeline = function (descriptor) {
    record('compute', false, descriptor)
    return createComputePipeline.call(this, descriptor)
  }
  const createComputePipelineAsync = proto.createComputePipelineAsync
  proto.createComputePipelineAsync = async function (descriptor) {
    const entry = record('compute', true, descriptor)
    pending++
    try {
      return await createComputePipelineAsync.call(this, descriptor)
    } catch (error) {
      entry.failure = String(error)
      throw error
    } finally {
      pending--
      lastRequest = performance.now()
    }
  }
  const requestDevice = GPUAdapter.prototype.requestDevice
  GPUAdapter.prototype.requestDevice = async function (descriptor) {
    const requested =
      allowedFeatures && descriptor
        ? {
            ...descriptor,
            requiredFeatures: Array.from(descriptor.requiredFeatures ?? []).filter((f) =>
              allowedFeatures.includes(f),
            ),
          }
        : descriptor
    const result = await requestDevice.call(this, requested)
    const limits: Record<string, number> = {}
    for (const key in result.limits) {
      const value: unknown = Reflect.get(result.limits, key)
      if (typeof value === 'number') limits[key] = value
    }
    const adapter: Record<string, SerializedValue> = {}
    for (const key of ['vendor', 'architecture', 'device', 'description', 'isFallbackAdapter']) {
      adapter[key] = serialize(Reflect.get(this.info, key))
    }
    device = {
      features: Array.from(result.features).sort(),
      limits,
      adapter,
      wgslLanguageFeatures: Array.from(navigator.gpu.wgslLanguageFeatures).sort(),
    }
    return result
  }
}
