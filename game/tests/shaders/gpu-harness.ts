// The compute harness every GPU parity suite shares. One blank page, a fresh adapter and device,
// one input buffer at @group(0) @binding(0), each kernel's output at @binding(1), one dispatch
// per kernel, readback and disposal. Suites keep their own kernels, references and assertions.
import { evidenceHoldMs, reportAdapter, withBrowser } from '../preview.ts'
import { openBlank } from './library.ts'

export interface Kernel {
  name: string
  /** A complete module with a `main` compute entry point. */
  code: string
  workgroups: readonly [number, number, number]
  /** A read_write storage buffer of this many bytes, or a write-only rgba8unorm storage texture. */
  output: { bytes: number } | { texture: { width: number; height: number } }
}

export interface Output {
  bytes: Uint8Array
  f32: Float32Array
  u32: Uint32Array
}

function output(bytes: Uint8Array): Output {
  return {
    bytes,
    f32: new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 2),
    u32: new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 2),
  }
}

/** Run kernels in order on one device. The input bytes are uploaded once and shared. */
export async function runKernels(input: Float32Array | Int32Array, kernels: Kernel[]) {
  const names = new Set(kernels.map((k) => k.name))
  if (!kernels.length || names.size !== kernels.length) throw new Error('Kernel names must be unique')
  for (const { name, output } of kernels)
    if ('texture' in output && (output.texture.width * 4) % 256)
      throw new Error(`${name}: texture rows must be a multiple of 256 bytes`)
  const encoded = Buffer.from(input.buffer, input.byteOffset, input.byteLength).toString('base64')
  let result: { outputs: Record<string, string>; adapter: Parameters<typeof reportAdapter>[0] } | undefined
  await withBrowser(async (page, url) => {
    await openBlank(page, url)
    result = await page.evaluate(
      async ({ input, kernels, hold }) => {
        const decode = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
        const encode = (bytes: Uint8Array) => {
          let text = ''
          for (let i = 0; i < bytes.length; i += 0x8000)
            text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
          return btoa(text)
        }
        // GPUBufferUsage, GPUTextureUsage and GPUMapMode are missing from the DOM types.
        const STORAGE = 0x80,
          COPY_DST = 0x08,
          COPY_SRC = 0x04,
          MAP_READ = 0x01,
          TEXTURE_STORAGE = 0x08,
          TEXTURE_COPY_SRC = 0x01,
          MAP_MODE_READ = 0x01
        const adapter = await navigator.gpu.requestAdapter()
        if (!adapter) throw new Error('No WebGPU adapter')
        const device = await adapter.requestDevice()
        const owned: (GPUBuffer | GPUTexture)[] = []
        const own = <T extends GPUBuffer | GPUTexture>(resource: T) => {
          owned.push(resource)
          return resource
        }
        try {
          device.pushErrorScope('internal')
          device.pushErrorScope('out-of-memory')
          device.pushErrorScope('validation')
          const data = decode(input)
          const source = own(
            device.createBuffer({
              size: data.byteLength,
              usage: STORAGE | COPY_DST,
            }),
          )
          device.queue.writeBuffer(source, 0, data)
          const outputs: Record<string, string> = {}
          for (const kernel of kernels) {
            const module = device.createShaderModule({ code: kernel.code, label: kernel.name })
            const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error')
            if (errors.length)
              throw new Error(errors.map((m) => `${kernel.name} ${m.lineNum}: ${m.message}`).join('\n'))
            const pipeline = await device.createComputePipelineAsync({
              layout: 'auto',
              compute: { module, entryPoint: 'main' },
            })
            const output = kernel.output
            const bytes =
              'texture' in output ? output.texture.width * output.texture.height * 4 : output.bytes
            const read = own(device.createBuffer({ size: bytes, usage: MAP_READ | COPY_DST }))
            const target =
              'texture' in output
                ? own(
                    device.createTexture({
                      size: [output.texture.width, output.texture.height],
                      format: 'rgba8unorm',
                      usage: TEXTURE_STORAGE | TEXTURE_COPY_SRC,
                    }),
                  )
                : own(
                    device.createBuffer({
                      size: bytes,
                      usage: STORAGE | COPY_SRC,
                    }),
                  )
            const group = device.createBindGroup({
              layout: pipeline.getBindGroupLayout(0),
              entries: [
                { binding: 0, resource: { buffer: source } },
                {
                  binding: 1,
                  resource: target instanceof GPUTexture ? target.createView() : { buffer: target },
                },
              ],
            })
            const encoder = device.createCommandEncoder()
            const pass = encoder.beginComputePass()
            pass.setPipeline(pipeline)
            pass.setBindGroup(0, group)
            pass.dispatchWorkgroups(...kernel.workgroups)
            pass.end()
            if (target instanceof GPUTexture && 'texture' in output)
              encoder.copyTextureToBuffer(
                { texture: target },
                { buffer: read, bytesPerRow: output.texture.width * 4 },
                [output.texture.width, output.texture.height],
              )
            else if (target instanceof GPUBuffer) encoder.copyBufferToBuffer(target, 0, read, 0, bytes)
            device.queue.submit([encoder.finish()])
            await read.mapAsync(MAP_MODE_READ)
            outputs[kernel.name] = encode(new Uint8Array(read.getMappedRange()))
            read.unmap()
          }
          const scopes = ['validation', 'out-of-memory', 'internal']
          const failures: string[] = []
          for (const scope of scopes) {
            const error = await device.popErrorScope()
            if (error) failures.push(`${scope}: ${error.message}`)
          }
          if (failures.length) throw new Error(failures.join('\n'))
          // Keep the device alive while the Windows matrix samples GPU memory.
          if (hold) await new Promise((done) => setTimeout(done, hold))
          const info = adapter.info
          return {
            outputs,
            adapter: {
              vendor: info.vendor,
              architecture: info.architecture,
              description: info.description,
              fallback: typeof info.isFallbackAdapter === 'boolean' ? info.isFallbackAdapter : null,
            },
          }
        } finally {
          for (const resource of owned) resource.destroy()
          device.destroy()
        }
      },
      { input: encoded, kernels, hold: evidenceHoldMs },
    )
  })
  if (!result) throw new Error('The GPU page returned nothing')
  const adapter = reportAdapter(result.adapter)
  const outputs = new Map<string, Output>()
  for (const { name } of kernels) {
    const text = result.outputs[name]
    if (text === undefined) throw new Error(`No output from ${name}`)
    // Copied into a fresh, aligned buffer: Buffer.from may return a slice of a shared pool.
    outputs.set(name, output(new Uint8Array(Buffer.from(text, 'base64'))))
  }
  return {
    adapter,
    output: (name: string) => {
      const found = outputs.get(name)
      if (!found) throw new Error(`Unknown kernel ${name}`)
      return found
    },
  }
}

/** Workgroups of 64 invocations covering `count` cases. */
export const linear = (count: number) => [Math.ceil(count / 64), 1, 1] as const
