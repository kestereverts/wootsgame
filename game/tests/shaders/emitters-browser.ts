// GPU readback of the Bangkok emitter buffer as the production writer packs it.
//   bun tests/shaders/emitters-browser.ts   (WEBGPU_SOFTWARE=1 for SwiftShader)
// A kernel walks both 32-bit mask halves of each family with the shaders' index arithmetic and
// reads every field through the generated word and swizzle, plus the sign padding and the
// production paneAt. The page compares the results bit for bit with the CPU floats at the
// hand-checked offsets of tests/emitter-layout.ts.
import assert from 'node:assert/strict'
import { gridWGSL } from '../../src/bangkok/clusters.ts'
import * as sign from '../../src/bangkok/sign-light.generated.ts'
import * as vehicle from '../../src/bangkok/vehicle-light.generated.ts'
import { fullRig, records, sentinel } from '../emitter-layout.ts'
import { withBrowser } from '../preview.ts'
import { openBlank } from './library.ts'

// First, second, last two and first two of the upper half, and the final pair.
const slots = [0, 1, 30, 31, 32, 33, 62, 63]
const mask = slots.filter((slot) => slot < 32).reduce((bits, slot) => bits | (1 << slot), 0) >>> 0
assert.deepEqual(
  slots.filter((slot) => slot >= 32).map((slot) => slot - 32),
  slots.filter((slot) => slot < 32),
)
const panes = [-1, 0, 1, records.pane.count - 2, records.pane.count - 1, records.pane.count]

const paneAt = gridWGSL.match(/fn paneAt\(i: i32\) -> vec4f \{[\s\S]*?\n\}\n/)?.[0]
if (!paneAt) throw new Error('paneAt not found in gridWGSL')

const lane = (offset: number) => 'xyzw'[(offset % 16) / 4]
const v = vehicle
const s = sign
const vehicleReads = [
  `a.${v.placeX}`,
  `a.${v.placeZ}`,
  `a.${v.placeHeadingX}`,
  `a.${v.placeHeadingS}`,
  `b.${v.lampsHalfLength}`,
  `b.${v.lampsOffset}`,
  `b.${v.lampsBrake}`,
  `b.${v.lampsPower}`,
  `c.${v.bodyWidth}`,
  `c.${v.bodyHeight}`,
  `c.${v.bodyId}`,
  `c.${v.bodyPaint}`,
]
const signReads = [
  `a.${s.panelPositionX}`,
  `a.${s.panelPositionY}`,
  `a.${s.panelPositionZ}`,
  `a.${s.panelHalfWidth}`,
  `b.${s.glowRadianceX}`,
  `b.${s.glowRadianceY}`,
  `b.${s.glowRadianceZ}`,
  `b.${s.glowHalfHeight}`,
  `c.${s.sourceFrontage}`,
  ...records.sign.padding.map((offset) => `c.${lane(offset)}`),
]
const code = `
@group(0) @binding(0) var<storage, read> emitters: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> results: array<f32>;
${paneAt}
@compute @workgroup_size(1)
fn main() {
  var o = 0u;
  for (var k = 0u; k < 2u; k++) {
    var bits = ${mask}u;
    while (bits != 0u) {
      let i = ${v.start}u + ${v.stride}u * (32u*k + firstTrailingBit(bits));
      bits &= bits - 1u;
      let a = emitters[i+${v.place}u];
      let b = emitters[i+${v.lamps}u];
      let c = emitters[i+${v.body}u];
${vehicleReads.map((read) => `      results[o] = ${read}; o++;`).join('\n')}
    }
  }
  for (var k = 0u; k < 2u; k++) {
    var bits = ${mask}u;
    while (bits != 0u) {
      let i = ${s.start}u + ${s.stride}u * (32u*k + firstTrailingBit(bits));
      bits &= bits - 1u;
      let a = emitters[i+${s.panel}u];
      let b = emitters[i+${s.glow}u];
      let c = emitters[i+${s.source}u];
${signReads.map((read) => `      results[o] = ${read}; o++;`).join('\n')}
    }
  }
${panes.map((i) => `  let p${i < 0 ? 'm' : ''}${Math.abs(i)} = paneAt(${i}); results[o] = p${i < 0 ? 'm' : ''}${Math.abs(i)}.x; results[o+1u] = p${i < 0 ? 'm' : ''}${Math.abs(i)}.y; results[o+2u] = p${i < 0 ? 'm' : ''}${Math.abs(i)}.z; results[o+3u] = p${i < 0 ? 'm' : ''}${Math.abs(i)}.w; o += 4u;`).join('\n')}
}
`

// The same values read on the CPU at the independent byte offsets.
const { rig } = fullRig()
const floatAt = (byte: number) => rig.data[byte / 4] ?? Number.NaN
const expected: number[] = []
const at = (family: 'vehicle' | 'sign', slot: number, offset: number) =>
  floatAt(records[family].start + slot * records[family].stride + offset)
for (const slot of slots)
  for (const offset of Object.values(records.vehicle.fields)) expected.push(at('vehicle', slot, offset))
for (const slot of slots)
  for (const offset of [...Object.values(records.sign.fields), ...records.sign.padding])
    expected.push(at('sign', slot, offset))
const { paneRadianceX, paneRadianceY, paneRadianceZ, paneHalfWidth } = records.pane.fields
for (const i of panes)
  for (const offset of [paneRadianceX, paneRadianceY, paneRadianceZ, paneHalfWidth])
    expected.push(
      i < 0 || i >= records.pane.count ? 0 : floatAt(records.pane.start + i * records.pane.stride + offset),
    )
assert.equal(
  expected.filter((value) => value === sentinel).length,
  slots.length * records.sign.padding.length,
)
assert.ok(expected.every(Number.isFinite))

await withBrowser(async (page, url) => {
  await openBlank(page, url)
  const result = await page.evaluate(
    async ({ code, data, count }) => {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) throw new Error('No WebGPU adapter')
      const device = await adapter.requestDevice()
      device.pushErrorScope('validation')
      const module = device.createShaderModule({ code })
      const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error')
      if (errors.length) throw new Error(errors.map((m) => `${m.lineNum}: ${m.message}`).join('\n'))
      const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module } })
      // STORAGE | COPY_DST, STORAGE | COPY_SRC, MAP_READ | COPY_DST
      const input = device.createBuffer({ size: data.length * 4, usage: 0x80 | 0x08 })
      device.queue.writeBuffer(input, 0, new Float32Array(data))
      const output = device.createBuffer({ size: count * 4, usage: 0x80 | 0x04 })
      const read = device.createBuffer({ size: count * 4, usage: 0x01 | 0x08 })
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: input } },
          { binding: 1, resource: { buffer: output } },
        ],
      })
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(1)
      pass.end()
      encoder.copyBufferToBuffer(output, 0, read, 0, count * 4)
      device.queue.submit([encoder.finish()])
      await read.mapAsync(1)
      const values = Array.from(new Float32Array(read.getMappedRange()))
      const error = await device.popErrorScope()
      if (error) throw new Error(error.message)
      device.destroy()
      return {
        values,
        adapter: {
          vendor: adapter.info.vendor,
          architecture: adapter.info.architecture,
          fallback: adapter.info.isFallbackAdapter,
        },
      }
    },
    { code, data: Array.from(rig.data), count: expected.length },
  )
  const mismatches = expected
    .map((value, i) => ({ i, expected: value, read: result.values[i] }))
    .filter(({ expected, read }) => !Object.is(Math.fround(expected), read))
  assert.equal(
    mismatches.length,
    0,
    `${mismatches.length} values differ, first ${JSON.stringify(mismatches.slice(0, 4))}`,
  )
  console.log(
    `Emitter records on ${JSON.stringify(result.adapter)}: ${expected.length} values bit-identical ` +
      `(vehicle and sign slots ${slots.join(', ')}, sign padding, panes ${panes.join(', ')})`,
  )
})
