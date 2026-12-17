// Parity of the TypeGPU-generated water normal encoding with the original hand-written kernel.
//   bun tests/shaders/water-normals-browser.ts   (WEBGPU_SOFTWARE=1 for SwiftShader)
// Both kernels run on identical crest data and their rgba8unorm outputs must match byte for byte.
import assert from 'node:assert/strict'
import { rows, size, waterNormalsMain } from '../../src/bangkok/ripples.ts'
import { waterNormalWGSL } from '../../src/bangkok/water-normal.generated.ts'
import { withBrowser } from '../preview.ts'
import { openBlank } from './library.ts'

// Test-only reference: the Water normals kernel as written before the TypeGPU pilot (8559388).
const original = `
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) tile: vec3u) {
  let p = vec2i(tile.xy);
  let i = clamp(p.x,1,${size - 2}) + clamp(p.y,1,${rows - 2})*${size};
  let h = f32(crest[i])/4096.0;
  let slope = vec2f(f32(crest[i-1]-crest[i+1]),f32(crest[i+${size}]-crest[i-${size}])) / 4096.0;
  textureStore(waves,p,vec4f(vec2f(128.0/255.0) + slope*0.164,abs(h),max(h,0.0)));
}
`
// PlayCanvas supplies these declarations in the game. Here they need explicit bindings.
const declarations = `
@group(0) @binding(0) var<storage, read> crest: array<i32>;
@group(0) @binding(1) var waves: texture_storage_2d<rgba8unorm, write>;
`

const crest = new Int32Array(size * rows)
let seed = 0x9e3779b9
const random = () => {
  seed ^= seed << 13
  seed ^= seed >>> 17
  seed ^= seed << 5
  return seed | 0
}
for (let y = 0; y < rows; y++)
  for (let x = 0; x < size; x++) {
    const i = y * size + x
    if (y < 96) crest[i] = 0
    else if (y < 192) crest[i] = (x % 7 === 0 ? 1 : -1) * ((x * 4096) % 65536)
    else if (y < 288) crest[i] = Math.round(4096 * Math.sin(x * 0.37) * Math.cos(y * 0.21))
    else if (y < 384) crest[i] = random() >> 11
    else if (y < 400) crest[i] = random() & 1 ? 2147483647 : -2147483648
    else crest[i] = random() >> (x % 24)
  }
for (let x = 0; x < size; x++) {
  crest[x] = 40960 - x * 160
  crest[(rows - 1) * size + x] = x * 160 - 40960
}

await withBrowser(async (page, url) => {
  await openBlank(page, url)
  const result = await page.evaluate(
    async ({ modules, data, size, rows }) => {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) throw new Error('No WebGPU adapter')
      const device = await adapter.requestDevice()
      device.pushErrorScope('validation')
      const input = device.createBuffer({ size: data.length * 4, usage: 0x80 | 0x08 })
      device.queue.writeBuffer(input, 0, new Int32Array(data))
      const outputs: Uint8Array[] = []
      for (const code of modules) {
        const module = device.createShaderModule({ code })
        const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error')
        if (errors.length) throw new Error(errors.map((m) => `${m.lineNum}: ${m.message}`).join('\n'))
        const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module } })
        // TEXTURE_BINDING | STORAGE_BINDING | COPY_SRC
        const waves = device.createTexture({
          size: [size, rows],
          format: 'rgba8unorm',
          usage: 0x04 | 0x08 | 0x01,
        })
        const read = device.createBuffer({ size: size * rows * 4, usage: 0x01 | 0x08 })
        const group = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: input } },
            { binding: 1, resource: waves.createView() },
          ],
        })
        const encoder = device.createCommandEncoder()
        const pass = encoder.beginComputePass()
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, group)
        // The game's dispatch: 64 × 96 × 1 workgroups of 8 × 8.
        pass.dispatchWorkgroups(size / 8, rows / 8, 1)
        pass.end()
        encoder.copyTextureToBuffer({ texture: waves }, { buffer: read, bytesPerRow: size * 4 }, [size, rows])
        device.queue.submit([encoder.finish()])
        await read.mapAsync(1)
        outputs.push(new Uint8Array(read.getMappedRange()).slice())
      }
      const error = await device.popErrorScope()
      if (error) throw new Error(error.message)
      device.destroy()
      const [before, after] = outputs
      if (!before || !after) throw new Error('Missing output')
      let differing = 0,
        first = -1
      const texels = new Set<number>()
      for (let i = 0; i < before.length; i += 4) {
        texels.add(new DataView(before.buffer).getUint32(i))
        for (let c = i; c < i + 4; c++)
          if (before[c] !== after[c]) {
            differing++
            if (first < 0) first = c
          }
      }
      return {
        bytes: before.length,
        differing,
        first: first < 0 ? null : { byte: first, before: before[first], after: after[first] },
        distinct: texels.size,
        adapter: {
          vendor: adapter.info.vendor,
          architecture: adapter.info.architecture,
          fallback: adapter.info.isFallbackAdapter,
        },
      }
    },
    {
      modules: [declarations + original, declarations + waterNormalWGSL + waterNormalsMain],
      data: Array.from(crest),
      size,
      rows,
    },
  )
  assert.equal(result.bytes, size * rows * 4)
  assert.ok(result.distinct > 1000, `only ${result.distinct} distinct texels exercised`)
  assert.equal(result.differing, 0, `${result.differing} bytes differ, first ${JSON.stringify(result.first)}`)
  console.log(
    `Water normals on ${JSON.stringify(result.adapter)}: ${size}x${rows} texels byte-identical, ` +
      `${result.distinct} distinct values`,
  )
})
