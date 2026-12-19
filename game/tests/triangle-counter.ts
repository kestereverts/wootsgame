declare global {
  interface Window {
    submitted: number
    countTriangles(
      device: GPUDevice,
      profileFieldMirrors: boolean,
    ): {
      sample(): void
      finish(): Promise<{
        triangles: number[]
        indirectDraws: number
        indirectTriangles: number
        peakMirrorTriangles: number
      }>
    }
  }
}

// Install before PlayCanvas creates its pipelines, including asynchronously warmed ones.
export function installTriangleCounter() {
  const topologies = new WeakMap<GPURenderPipeline, GPUPrimitiveTopology>()
  const gpu = GPUDevice.prototype
  const create = gpu.createRenderPipeline
  const compile = gpu.createRenderPipelineAsync
  gpu.createRenderPipeline = function (descriptor) {
    const pipeline = create.call(this, descriptor)
    topologies.set(pipeline, descriptor.primitive?.topology ?? 'triangle-list')
    return pipeline
  }
  gpu.createRenderPipelineAsync = async function (descriptor) {
    const pipeline = await compile.call(this, descriptor)
    topologies.set(pipeline, descriptor.primitive?.topology ?? 'triangle-list')
    return pipeline
  }

  window.submitted = 0
  window.countTriangles = (device, profileFieldMirrors) => {
    const triangles: number[] = []
    const mirrors: number[] = []
    let mirror = 0
    window.submitted = 0
    const active = new WeakMap<GPURenderPassEncoder, GPUPrimitiveTopology>()
    const encoders = new WeakMap<GPURenderPassEncoder, GPUCommandEncoder>()
    const command = GPUCommandEncoder.prototype
    const { beginRenderPass } = command
    command.beginRenderPass = function (descriptor) {
      const pass = beginRenderPass.call(this, descriptor)
      encoders.set(pass, this)
      return pass
    }
    const pass = GPURenderPassEncoder.prototype
    const { setPipeline, draw, drawIndexed, drawIndirect, drawIndexedIndirect, end } = pass
    pass.setPipeline = function (pipeline) {
      const topology = topologies.get(pipeline)
      if (!topology) throw new Error('Untracked WebGPU render pipeline')
      active.set(this, topology)
      setPipeline.call(this, pipeline)
    }
    function topologyOf(encoder: GPURenderPassEncoder) {
      const topology = active.get(encoder)
      if (!topology) throw new Error('Draw without a tracked WebGPU pipeline')
      return topology
    }
    function count(topology: GPUPrimitiveTopology, vertices: number, instances = 1) {
      if (topology === 'triangle-list') return instances * Math.floor(vertices / 3)
      if (topology === 'triangle-strip') return instances * Math.max(0, vertices - 2)
      return 0
    }
    function fieldMirror() {
      if (!profileFieldMirrors) return false
      const name = window.landscape.graphicsDevice.renderTarget?.name
      return name === 'Left mirror' || name === 'Right mirror'
    }
    function direct(encoder: GPURenderPassEncoder, vertices: number, instances?: number) {
      const n = count(topologyOf(encoder), vertices, instances)
      window.submitted += n
      if (fieldMirror()) mirror += n
    }
    pass.draw = function (vertices, instances, ...rest) {
      direct(this, vertices, instances)
      draw.call(this, vertices, instances, ...rest)
    }
    pass.drawIndexed = function (indices, instances, ...rest) {
      direct(this, indices, instances)
      drawIndexed.call(this, indices, instances, ...rest)
    }

    type Draw = {
      frame: number
      topology: GPUPrimitiveTopology
      mirror: boolean
      indexed: boolean
      source: GPUBuffer
      offset: number
    }
    const pending = new WeakMap<GPURenderPassEncoder, Draw[]>()
    const batches: { buffer: GPUBuffer; draws: Draw[] }[] = []
    const batchSize = 32768
    const stride = 20
    const firstInstance = device.features.has('indirect-first-instance')
    // GPUBufferUsage and GPUMapMode are absent from the DOM types.
    const copySrc = 0x04,
      copyDst = 0x08,
      mapRead = 0x01
    function indirect(encoder: GPURenderPassEncoder, source: GPUBuffer, offset: number, indexed: boolean) {
      if (!(source.usage & copySrc)) throw new Error('Indirect draw buffer needs COPY_SRC for measurement')
      let draws = pending.get(encoder)
      if (!draws) {
        draws = []
        pending.set(encoder, draws)
      }
      draws.push({
        frame: triangles.length,
        topology: topologyOf(encoder),
        mirror: fieldMirror(),
        indexed,
        source,
        offset,
      })
    }
    pass.drawIndirect = function (source, offset) {
      indirect(this, source, offset, false)
      drawIndirect.call(this, source, offset)
    }
    pass.drawIndexedIndirect = function (source, offset) {
      indirect(this, source, offset, true)
      drawIndexedIndirect.call(this, source, offset)
    }
    // Snapshot the actual arguments before another pass or frame can reuse the slots.
    // Use the same submission and defer all mapping until after the last timed frame.
    pass.end = function () {
      end.call(this)
      const draws = pending.get(this)
      if (!draws) return
      const encoder = encoders.get(this)
      if (!encoder) throw new Error('Missing indirect pass encoder')
      for (const draw of draws) {
        let batch = batches.at(-1)
        if (!batch || batch.draws.length === batchSize) {
          const buffer = device.createBuffer({ size: stride * batchSize, usage: mapRead | copyDst })
          batch = { buffer, draws: [] }
          batches.push(batch)
        }
        encoder.copyBufferToBuffer(
          draw.source,
          draw.offset,
          batch.buffer,
          batch.draws.length * stride,
          draw.indexed ? 20 : 16,
        )
        batch.draws.push(draw)
      }
      pending.delete(this)
    }

    return {
      sample() {
        triangles.push(window.submitted)
        mirrors.push(mirror)
        window.submitted = mirror = 0
      },
      async finish() {
        command.beginRenderPass = beginRenderPass
        Object.assign(pass, { setPipeline, draw, drawIndexed, drawIndirect, drawIndexedIndirect, end })
        let indirectDraws = 0,
          indirectTriangles = 0
        try {
          for (const { buffer, draws } of batches) {
            await buffer.mapAsync(mapRead, 0, draws.length * stride)
            const args = new Uint32Array(buffer.getMappedRange(0, draws.length * stride))
            for (const [i, draw] of draws.entries()) {
              const offset = (i * stride) / 4
              const vertices = args[offset]
              const instances = args[offset + 1]
              const direct = triangles[draw.frame]
              if (vertices === undefined || instances === undefined || direct === undefined)
                throw new Error('Missing indirect draw sample')
              indirectDraws++
              if (!firstInstance && args[offset + (draw.indexed ? 4 : 3)]) continue
              const n = count(draw.topology, vertices, instances)
              triangles[draw.frame] = direct + n
              if (draw.mirror) mirrors[draw.frame] = (mirrors[draw.frame] ?? 0) + n
              indirectTriangles += n
            }
            buffer.unmap()
          }
        } finally {
          for (const { buffer } of batches) buffer.destroy()
        }
        const peakMirrorTriangles = mirrors.reduce((peak, n) => Math.max(peak, n), 0)
        return { triangles, indirectDraws, indirectTriangles, peakMirrorTriangles }
      },
    }
  }
}
