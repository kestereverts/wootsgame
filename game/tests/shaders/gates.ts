import { isRecord, type Stage } from './corpus.ts'
import type { SerializedValue } from './hooks.ts'

/** WebGPU defaults: what every adapter must support without requesting higher limits. */
export const baselineLimits = {
  maxBindGroups: 4,
  maxBindingsPerBindGroup: 1000,
  maxDynamicUniformBuffersPerPipelineLayout: 8,
  maxDynamicStorageBuffersPerPipelineLayout: 4,
  maxSampledTexturesPerShaderStage: 16,
  maxSamplersPerShaderStage: 16,
  maxStorageBuffersPerShaderStage: 8,
  maxStorageTexturesPerShaderStage: 4,
  maxUniformBuffersPerShaderStage: 12,
  maxUniformBufferBindingSize: 65536,
  maxVertexBuffers: 8,
  maxVertexAttributes: 16,
  maxVertexBufferArrayStride: 2048,
  maxInterStageShaderVariables: 16,
  maxColorAttachments: 8,
  maxColorAttachmentBytesPerSample: 32,
  maxComputeWorkgroupStorageSize: 16384,
  maxComputeInvocationsPerWorkgroup: 256,
  maxComputeWorkgroupSizeX: 256,
  maxComputeWorkgroupSizeY: 256,
  maxComputeWorkgroupSizeZ: 64,
} as const

// D3D12 optional capabilities. Anything outside this list fails until it is reviewed.
// UHD 770 class hardware lacks FP64 shader ops in D3D12, so doubles are never allowed.
const dxilAllowed = new Set([
  'Raw and Structured buffers',
  'UAVs at every shader stage',
  'Typed UAV Load Additional Formats',
  '64 UAV slots',
])
const dxilWithF16 = new Set(['Use native low precision', 'Minimum-precision data types'])

export interface Finding {
  gate: string
  message: string
  line?: number
}

/** Optional features listed in a DXC disassembly header, plus any double-typed IR. */
export function dxilFeatures(disassembly: string) {
  const features: string[] = []
  const lines = disassembly.split('\n')
  const start = lines.findIndex((line) => line.includes('shader requires additional functionality'))
  if (start >= 0) {
    for (const line of lines.slice(start + 1)) {
      const feature = line.replace(/^;\s*/, '').trim()
      if (!feature) break
      features.push(feature)
    }
  }
  const doubles = lines.filter((line) => !line.startsWith(';') && /\bdouble\b/.test(line)).length
  return { features, doubles }
}

export function checkDxil(disassembly: string, shaderF16: boolean): Finding[] {
  const findings: Finding[] = []
  const { features, doubles } = dxilFeatures(disassembly)
  for (const feature of features) {
    if (/double/i.test(feature)) findings.push({ gate: 'fp64', message: `DXIL requires ${feature}` })
    else if (/64-bit integer|int64/i.test(feature))
      findings.push({ gate: 'int64', message: `DXIL requires ${feature}` })
    else if (!dxilAllowed.has(feature) && !(shaderF16 && dxilWithF16.has(feature)))
      findings.push({ gate: 'dxil-feature', message: `DXIL requires unreviewed feature: ${feature}` })
  }
  if (doubles && !findings.some((f) => f.gate === 'fp64'))
    findings.push({ gate: 'fp64', message: `${doubles} DXIL instructions use double` })
  return findings
}

const spirvCapabilities: Record<number, string> = {
  9: 'Float16',
  10: 'Float64',
  11: 'Int64',
  12: 'Int64Atomics',
  22: 'Int16',
  39: 'Int8',
  4423: 'SubgroupBallotKHR',
  61: 'GroupNonUniform',
}

/** OpCapability operands from a SPIR-V binary. */
export function spirvCapabilityNames(binary: Uint8Array) {
  if (binary.byteLength < 20 || binary.byteLength % 4) throw new Error('Not a SPIR-V binary')
  const words = new Uint32Array(binary.buffer, binary.byteOffset, binary.byteLength / 4)
  if (words[0] !== 0x07230203) throw new Error('Bad SPIR-V magic')
  const names: string[] = []
  for (let i = 5; i < words.length; ) {
    const word = words[i] ?? 0
    const count = word >>> 16
    const opcode = word & 0xffff
    if (!count) throw new Error(`Malformed SPIR-V at word ${i}`)
    if (opcode === 17) {
      const capability = words[i + 1] ?? -1
      names.push(spirvCapabilities[capability] ?? `Capability${capability}`)
    }
    i += count
  }
  return names
}

export function checkSpirv(binary: Uint8Array, shaderF16: boolean): Finding[] {
  const findings: Finding[] = []
  for (const name of spirvCapabilityNames(binary)) {
    if (name === 'Float64') findings.push({ gate: 'fp64', message: 'SPIR-V declares Float64' })
    if (name === 'Int64' || name === 'Int64Atomics')
      findings.push({ gate: 'int64', message: `SPIR-V declares ${name}` })
    if ((name === 'Float16' || name === 'Int16') && !shaderF16)
      findings.push({ gate: 'feature', message: `SPIR-V declares ${name} without shader-f16` })
  }
  return findings
}

export interface ReflectedBinding {
  group: number
  binding: number
  type: string
  dim: string
  sampledKind: string
  samplerType: string
  format: string
}

/** Parse tint --dump-inspector-bindings output into entry points and bindings. */
export function parseTintBindings(output: string) {
  const entries = new Map<string, ReflectedBinding[]>()
  let current: ReflectedBinding[] | undefined
  let binding: ReflectedBinding | undefined
  for (const line of output.split('\n')) {
    const entry = /^Entry Point = (\w+)/.exec(line)
    if (entry?.[1]) {
      current = []
      entries.set(entry[1], current)
      continue
    }
    const slot = /^\s*\[(\d+)\]\[(\d+)\]:/.exec(line)
    if (slot && current) {
      binding = {
        group: Number(slot[1]),
        binding: Number(slot[2]),
        type: '',
        dim: '',
        sampledKind: '',
        samplerType: '',
        format: '',
      }
      current.push(binding)
      continue
    }
    const field = /^\s*(resource_type|dim|sampled_kind|sampler_type|image_format) = (\S+)/.exec(line)
    if (field && binding) {
      const value = field[2] ?? ''
      if (field[1] === 'resource_type') binding.type = value
      else if (field[1] === 'dim') binding.dim = value
      else if (field[1] === 'sampled_kind') binding.sampledKind = value
      else if (field[1] === 'sampler_type') binding.samplerType = value
      else binding.format = value
    }
  }
  return entries
}

const stageBits: Record<Stage, number> = { vertex: 1, fragment: 2, compute: 4 }
const viewDimensions: Record<string, string> = {
  '1d': '1d',
  '2d': '2d',
  '2d-array': '2d-array',
  '2darray': '2d-array',
  cube: 'cube',
  'cube-array': 'cube-array',
  cubearray: 'cube-array',
  '3d': '3d',
}

function field(entry: SerializedValue | undefined, key: string) {
  return isRecord(entry) ? entry[key] : undefined
}

const storageFormat = (format: string) => format.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Check one reflected binding against its bind group layout entry, as WebGPU does at pipeline creation. */
export function bindingProblem(binding: ReflectedBinding, entry: SerializedValue | undefined, stage: Stage) {
  if (!isRecord(entry)) return 'missing from the pipeline layout'
  const visibility = typeof entry.visibility === 'number' ? entry.visibility : 0
  if (!(visibility & stageBits[stage])) return `not visible to the ${stage} stage`
  const buffer = field(entry, 'buffer')
  const sampler = field(entry, 'sampler')
  const texture = field(entry, 'texture')
  const storage = field(entry, 'storageTexture')
  const dimension = (layout: SerializedValue | undefined) => {
    const declared = viewDimensions[binding.dim.toLowerCase()] ?? binding.dim
    const expected = typeof layout === 'string' ? layout : '2d'
    return declared === expected ? '' : `declares ${declared} but the layout has ${expected}`
  }
  switch (binding.type) {
    case 'UniformBuffer':
    case 'StorageBuffer':
    case 'ReadOnlyStorageBuffer': {
      if (!isRecord(buffer)) return `${binding.type} bound to a non-buffer entry`
      const type = typeof buffer.type === 'string' ? buffer.type : 'uniform'
      const want =
        binding.type === 'UniformBuffer'
          ? 'uniform'
          : binding.type === 'StorageBuffer'
            ? 'storage'
            : 'read-only-storage'
      return type === want ? '' : `${binding.type} needs buffer type ${want}, layout has ${type}`
    }
    case 'Sampler':
    case 'ComparisonSampler': {
      if (!isRecord(sampler)) return 'sampler bound to a non-sampler entry'
      const type = typeof sampler.type === 'string' ? sampler.type : 'filtering'
      const comparison = binding.type === 'ComparisonSampler' || binding.samplerType === 'comparison'
      if (comparison !== (type === 'comparison'))
        return `sampler kind ${binding.samplerType} against layout ${type}`
      return ''
    }
    case 'SampledTexture':
    case 'MultisampledTexture':
    case 'DepthTexture':
    case 'DepthMultisampledTexture': {
      if (!isRecord(texture)) return 'texture bound to a non-texture entry'
      const sampleType = typeof texture.sampleType === 'string' ? texture.sampleType : 'float'
      const multisampled = texture.multisampled === true
      if (multisampled !== binding.type.includes('Multisampled'))
        return `multisampling differs from the layout (${binding.type})`
      const depth = binding.type.startsWith('Depth')
      const kind = binding.sampledKind.toLowerCase()
      const allowed = depth
        ? ['depth', 'unfilterable-float']
        : kind === 'uint'
          ? ['uint']
          : kind === 'sint'
            ? ['sint']
            : ['float', 'unfilterable-float', 'depth']
      if (!allowed.includes(sampleType)) return `${binding.type} ${kind} against sample type ${sampleType}`
      return dimension(texture.viewDimension)
    }
    case 'WriteOnlyStorageTexture':
    case 'ReadOnlyStorageTexture':
    case 'ReadWriteStorageTexture': {
      if (!isRecord(storage)) return 'storage texture bound to a non-storage-texture entry'
      const access = typeof storage.access === 'string' ? storage.access : 'write-only'
      const want = binding.type.startsWith('WriteOnly')
        ? 'write-only'
        : binding.type.startsWith('ReadOnly')
          ? 'read-only'
          : 'read-write'
      if (access !== want) return `storage access ${want} against layout ${access}`
      // Tint prints the WGSL texel format in Pascal case (Rgba16Float); WebGPU uses rgba16float.
      const declared = storageFormat(binding.format)
      const format = typeof storage.format === 'string' ? storageFormat(storage.format) : ''
      if (!declared || declared === 'none')
        return `storage texture format not reflected (${binding.format || 'empty'})`
      if (!format) return 'storage texture layout entry has no format'
      if (declared !== format) return `storage format ${declared} against layout ${format}`
      return dimension(storage.viewDimension)
    }
    default:
      return `unreviewed resource type ${binding.type}`
  }
}

/** Per-stage resource counts against the baseline limits. */
export function stageResourceProblems(bindings: ReflectedBinding[]) {
  const count = (types: string[]) => bindings.filter((b) => types.includes(b.type)).length
  const problems: string[] = []
  const check = (name: keyof typeof baselineLimits, value: number) => {
    if (value > baselineLimits[name]) problems.push(`${value} exceeds ${name} ${baselineLimits[name]}`)
  }
  check('maxUniformBuffersPerShaderStage', count(['UniformBuffer']))
  check('maxStorageBuffersPerShaderStage', count(['StorageBuffer', 'ReadOnlyStorageBuffer']))
  check(
    'maxSampledTexturesPerShaderStage',
    count(['SampledTexture', 'MultisampledTexture', 'DepthTexture', 'DepthMultisampledTexture']),
  )
  check('maxSamplersPerShaderStage', count(['Sampler', 'ComparisonSampler']))
  check(
    'maxStorageTexturesPerShaderStage',
    count(['WriteOnlyStorageTexture', 'ReadOnlyStorageTexture', 'ReadWriteStorageTexture']),
  )
  for (const b of bindings)
    if (b.group >= baselineLimits.maxBindGroups) problems.push(`group ${b.group} >= 4`)
  return problems
}

type StageCounts = Record<
  | 'maxUniformBuffersPerShaderStage'
  | 'maxStorageBuffersPerShaderStage'
  | 'maxSampledTexturesPerShaderStage'
  | 'maxSamplersPerShaderStage'
  | 'maxStorageTexturesPerShaderStage',
  number
>

/**
 * Per-stage resource counts of an explicit pipeline layout, as createPipelineLayout validates them:
 * every entry visible to a stage counts, across all groups, whether or not a shader uses it.
 */
export function layoutStageProblems(groups: SerializedValue[], layouts: Record<string, SerializedValue>) {
  const problems: string[] = []
  const counts: Record<Stage, StageCounts> = {
    vertex: emptyCounts(),
    fragment: emptyCounts(),
    compute: emptyCounts(),
  }
  groups.forEach((group, index) => {
    const entries = typeof group === 'string' ? layouts[group] : undefined
    if (!Array.isArray(entries)) {
      problems.push(`bind group ${index} has no recorded layout (${JSON.stringify(group)})`)
      return
    }
    for (const entry of entries) {
      if (!isRecord(entry)) {
        problems.push(`bind group ${index} has a malformed entry`)
        continue
      }
      const slot = typeof entry.binding === 'number' ? entry.binding : -1
      if (slot < 0 || slot >= baselineLimits.maxBindingsPerBindGroup)
        problems.push(`bind group ${index} binding ${slot} is outside maxBindingsPerBindGroup`)
      const visibility = typeof entry.visibility === 'number' ? entry.visibility : 0
      const kind = isRecord(entry.buffer)
        ? entry.buffer.type === 'storage' || entry.buffer.type === 'read-only-storage'
          ? 'maxStorageBuffersPerShaderStage'
          : 'maxUniformBuffersPerShaderStage'
        : isRecord(entry.texture)
          ? 'maxSampledTexturesPerShaderStage'
          : isRecord(entry.sampler)
            ? 'maxSamplersPerShaderStage'
            : isRecord(entry.storageTexture)
              ? 'maxStorageTexturesPerShaderStage'
              : null
      if (!kind) {
        problems.push(`bind group ${index} binding ${slot} has an unreviewed resource kind`)
        continue
      }
      for (const stage of ['vertex', 'fragment', 'compute'] as const)
        if (visibility & stageBits[stage]) counts[stage][kind]++
    }
  })
  for (const stage of ['vertex', 'fragment', 'compute'] as const)
    for (const [name, value] of Object.entries(counts[stage]) as [keyof StageCounts, number][])
      if (value > baselineLimits[name])
        problems.push(`${value} entries visible to the ${stage} stage exceed ${name} ${baselineLimits[name]}`)
  return problems
}

function emptyCounts(): StageCounts {
  return {
    maxUniformBuffersPerShaderStage: 0,
    maxStorageBuffersPerShaderStage: 0,
    maxSampledTexturesPerShaderStage: 0,
    maxSamplersPerShaderStage: 0,
    maxStorageTexturesPerShaderStage: 0,
  }
}

function stripComments(code: string) {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
}

function structs(code: string) {
  const result = new Map<string, string>()
  for (const match of stripComments(code).matchAll(/\bstruct\s+(\w+)\s*\{([^}]*)\}/g))
    if (match[1]) result.set(match[1], match[2] ?? '')
  return result
}

/** An entry point's parameter list and return type, with nested attribute parentheses intact. */
export function signature(code: string, entryPoint: string) {
  const clean = stripComments(code)
  const head = new RegExp(`\\bfn\\s+${entryPoint}\\s*\\(`).exec(clean)
  if (!head) return undefined
  let depth = 1
  let i = head.index + head[0].length
  const open = i
  while (i < clean.length && depth) {
    const c = clean[i]
    if (c === '(') depth++
    else if (c === ')') depth--
    i++
  }
  const params = clean.slice(open, i - 1)
  const body = clean.indexOf('{', i)
  const result = clean.slice(i, body < 0 ? undefined : body).replace(/^\s*->\s*/, '')
  return { params, result }
}

/** User-defined inter-stage variables: @location members of an entry's output or input structures. */
export function interStageVariables(code: string, entryPoint: string, stage: 'vertex' | 'fragment') {
  const found = signature(code, entryPoint)
  if (!found) return undefined
  const types = structs(stripComments(code))
  const locations = new Set<number>()
  const builtins = new Set<string>()
  const scan = (text: string) => {
    for (const m of text.matchAll(/@location\s*\(\s*(\d+)\s*\)/g)) locations.add(Number(m[1]))
    for (const m of text.matchAll(/@builtin\s*\(\s*(\w+)\s*\)/g)) if (m[1]) builtins.add(m[1])
  }
  const text = stage === 'vertex' ? found.result : found.params
  scan(text)
  for (const word of text.match(/\b\w+\b/g) ?? []) {
    const body = types.get(word)
    if (body) scan(body)
  }
  return { locations: [...locations].sort((a, b) => a - b), builtins: [...builtins] }
}

/** Fragment builtins that consume inter-stage slots in the WebGPU limit. */
const countedBuiltins = new Set(['front_facing', 'sample_index', 'sample_mask', 'primitive_index'])

export function interStageProblems(code: string, entryPoint: string, stage: 'vertex' | 'fragment') {
  const variables = interStageVariables(code, entryPoint, stage)
  if (!variables) return [`entry point ${entryPoint} not found for inter-stage analysis`]
  const { locations, builtins } = variables
  const limit = baselineLimits.maxInterStageShaderVariables
  const problems: string[] = []
  const highest = locations.at(-1) ?? -1
  if (highest >= limit) problems.push(`@location(${highest}) is beyond maxInterStageShaderVariables ${limit}`)
  const extra = stage === 'fragment' ? builtins.filter((b) => countedBuiltins.has(b)).length : 0
  if (locations.length + extra > limit)
    problems.push(
      `${locations.length} locations and ${extra} builtins exceed maxInterStageShaderVariables ${limit}`,
    )
  return problems
}

const formatBytes: Record<string, number> = {
  r8unorm: 1,
  r8uint: 1,
  r8sint: 1,
  rg8unorm: 2,
  r16float: 2,
  r16uint: 2,
  r16sint: 2,
  rgba8unorm: 8,
  'rgba8unorm-srgb': 8,
  bgra8unorm: 8,
  'bgra8unorm-srgb': 8,
  rgb10a2unorm: 8,
  rg11b10ufloat: 8,
  rg16float: 4,
  r32float: 4,
  r32uint: 4,
  r32sint: 4,
  rgba16float: 8,
  rg32float: 8,
  rgba32float: 16,
  rgba32uint: 16,
}

/** Render pipeline descriptor checks that depend on baseline limits rather than a shader. */
export function descriptorProblems(descriptor: SerializedValue, layouts: Record<string, SerializedValue>) {
  const problems: string[] = []
  if (!isRecord(descriptor)) return ['descriptor is not an object']
  const fragment = descriptor.fragment
  if (isRecord(fragment) && Array.isArray(fragment.targets)) {
    const targets = fragment.targets.filter(isRecord)
    if (targets.length > baselineLimits.maxColorAttachments) problems.push(`${targets.length} color targets`)
    let bytes = 0
    for (const target of targets) {
      const format = typeof target.format === 'string' ? target.format : ''
      const size = formatBytes[format]
      if (size === undefined) problems.push(`unreviewed color format ${format}`)
      else bytes += size
    }
    if (bytes > baselineLimits.maxColorAttachmentBytesPerSample)
      problems.push(
        `${bytes} color bytes per sample exceed ${baselineLimits.maxColorAttachmentBytesPerSample}`,
      )
  }
  const vertex = descriptor.vertex
  if (isRecord(vertex) && Array.isArray(vertex.buffers)) {
    const buffers = vertex.buffers.filter(isRecord)
    if (buffers.length > baselineLimits.maxVertexBuffers) problems.push(`${buffers.length} vertex buffers`)
    let attributes = 0
    for (const buffer of buffers) {
      if (
        typeof buffer.arrayStride === 'number' &&
        buffer.arrayStride > baselineLimits.maxVertexBufferArrayStride
      )
        problems.push(`vertex stride ${buffer.arrayStride}`)
      if (Array.isArray(buffer.attributes)) attributes += buffer.attributes.length
    }
    if (attributes > baselineLimits.maxVertexAttributes) problems.push(`${attributes} vertex attributes`)
  }
  // 'auto' derives the layout from the shader, whose own use the bindings gate counts.
  const layout = descriptor.layout
  if (Array.isArray(layout)) {
    if (layout.length > baselineLimits.maxBindGroups) problems.push(`${layout.length} bind groups`)
    problems.push(...layoutStageProblems(layout, layouts))
    let dynamicUniform = 0,
      dynamicStorage = 0
    for (const group of layout) {
      const entries = typeof group === 'string' ? layouts[group] : undefined
      if (!Array.isArray(entries)) continue
      for (const entry of entries) {
        const buffer = field(entry, 'buffer')
        if (!isRecord(buffer) || buffer.hasDynamicOffset !== true) continue
        if (buffer.type === 'storage' || buffer.type === 'read-only-storage') dynamicStorage++
        else dynamicUniform++
      }
    }
    if (dynamicUniform > baselineLimits.maxDynamicUniformBuffersPerPipelineLayout)
      problems.push(`${dynamicUniform} dynamic uniform buffers`)
    if (dynamicStorage > baselineLimits.maxDynamicStorageBuffersPerPipelineLayout)
      problems.push(`${dynamicStorage} dynamic storage buffers`)
  } else if (layout !== 'auto')
    problems.push(`pipeline layout ${JSON.stringify(layout)} is neither auto nor recorded`)
  return problems
}

/** Compute workgroup size limits for an entry point. */
export function workgroupProblems(code: string, entryPoint: string) {
  const clean = stripComments(code)
  const match = new RegExp(`@workgroup_size\\(([^)]*)\\)[^{]*?\\bfn\\s+${entryPoint}\\b`).exec(clean)
  if (!match) return [`no literal @workgroup_size found for ${entryPoint}`]
  const sizes = (match[1] ?? '').split(',').map((part) => Number(part.trim().replace(/u$/, '')))
  if (sizes.some((size) => !Number.isFinite(size))) return [`non-literal workgroup size ${match[1]}`]
  const [x = 1, y = 1, z = 1] = sizes
  const problems: string[] = []
  if (x > baselineLimits.maxComputeWorkgroupSizeX) problems.push(`workgroup x ${x}`)
  if (y > baselineLimits.maxComputeWorkgroupSizeY) problems.push(`workgroup y ${y}`)
  if (z > baselineLimits.maxComputeWorkgroupSizeZ) problems.push(`workgroup z ${z}`)
  if (x * y * z > baselineLimits.maxComputeInvocationsPerWorkgroup) problems.push(`${x * y * z} invocations`)
  return problems
}

/** Features a module needs from the device, from its enable directives. */
export function requiredFeatures(code: string) {
  const features: string[] = []
  for (const match of stripComments(code).matchAll(/^\s*enable\s+([\w,\s]+);/gm)) {
    for (const name of (match[1] ?? '').split(',').map((s) => s.trim())) {
      if (name === 'f16') features.push('shader-f16')
      else if (name === 'subgroups') features.push('subgroups')
      else if (name === 'clip_distances') features.push('clip-distances')
      else if (name === 'dual_source_blending') features.push('dual-source-blending')
      else if (name === 'primitive_index') features.push('primitive-index')
      else if (name) features.push(name)
    }
  }
  return features
}
