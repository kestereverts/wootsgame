// Run the shared WGSL library on the GPU and check its numerical and filtering semantics
// against an independent CPU reference.
//   bun tests/shaders/library-browser.ts   (WEBGPU_SOFTWARE=1 for SwiftShader)
import assert from 'node:assert/strict'
import { withBrowser } from '../preview.ts'
import { libraryModule, openBlank, referenceCoverage } from './library.ts'

type Case = [number, number, number, number, number, number, number, number]
const cases: Case[] = []
const lineCase = (x: number, width: number, footprint: number) =>
  cases.push([x, width, footprint, 0, 0, 0, 0, 0]) - 1

const widths = [0, 0.02, 0.1, 0.35, 1]
const footprints = [0, 0.001, 0.013, 0.1, 0.37, 1, 2, 3.7, 12]
const grid: { index: number; x: number; width: number; footprint: number }[] = []
for (const width of widths)
  for (const footprint of footprints)
    for (let k = 0; k < 64; k++) {
      const x = -1.5 + (k + 0.37) / 21.3
      grid.push({ index: lineCase(x, width, footprint), x, width, footprint })
    }
// One period sampled densely, to check that box filtering preserves the mean density.
const means: { width: number; footprint: number; indices: number[] }[] = []
for (const width of [0.02, 0.1, 0.35])
  for (const footprint of [0.004, 0.05, 0.31, 0.9, 2.5]) {
    const indices: number[] = []
    for (let k = 0; k < 512; k++) indices.push(lineCase((k + 0.5) / 512, width, footprint))
    means.push({ width, footprint, indices })
  }
// World coordinates hundreds of periods from the origin keep the local result.
// The input itself rounds to f32 there, so compare with the reference at the rounded position.
const far: [number, number][] = []
for (let k = 0; k < 32; k++) {
  const x = (k + 0.21) / 13.7
  far.push([lineCase(x + 4096, 0.07, 0.03), x + 4096])
}
const negative = [lineCase(0.03, 0.1, 0.2), lineCase(0.03, 0.1, -0.2)]
// A thin seam moving under the camera: a box filter changes by at most step / footprint per
// frame, so the seam cannot pop between frames.
const moving = [0.25, 0.02].map((footprint) => ({
  footprint,
  step: 0.004,
  indices: Array.from({ length: 200 }, (_, k) => lineCase(0.3 + k * 0.004, 0.02, footprint)),
}))
// Grids with very different footprints on each axis, as on a receding wall.
const asymmetric = (
  [
    [0.007, 0.41, 0.01, 3, 0.039, 0.09],
    [0.33, -0.004, 2, 0.003, 0.045, 0.02],
    [1.5, 2.5, 0, 0.6, 0.05, 0.05],
  ] as const
).map(([x, y, fx, fy, wx, wy]) => ({
  args: [x, y, fx, fy, wx, wy] as const,
  index: cases.push([x, y, fx, fy, wx, wy, 0, 1]) - 1,
}))
// A zero footprint uses the 1e-4 minimum: inside and outside a line stay within f32 rounding.
const zeroInside = lineCase(0.005, 0.02, 0)
const zeroOutside = lineCase(0.3, 0.02, 0)
const gridIndex = cases.push([0.02, 0.4, 0.01, 0.05, 0.1, 0.1, 0, 1]) - 1
const paintedIndex = cases.push([-0.4, 0.5, 1.7, -0.01, 0, 0, 0, 2]) - 1
const radianceIndex = cases.push([-0.125, 0.25, -0.0011, 0, 0, 0, 0, 3]) - 1
const zeroIndex = cases.push([0, 0, 0, 0, 0, 1, 0, 4]) - 1
const tinyIndex = cases.push([1e-7, 0, 0, 0, 1, 0, 0, 4]) - 1
const unitIndex = cases.push([3, 4, 0, 0, 0, 1, 0, 4]) - 1
// Edge cases: MSAA-extrapolated bike occlusion, HDR above 1, and directions near the threshold.
const bikeLow = cases.push([-0.2, 0.5, 1.3, -0.3, 0, 0, 0, 5]) - 1
const bikeHigh = cases.push([0.25, 0.25, 0.25, 1.7, 0, 0, 0, 5]) - 1
const bikeQuarter = cases.push([0, 0, 0, 0.25, 0, 0, 0, 5]) - 1
const hdrIndex = cases.push([7.5, 65000, -0.001, 0, 0, 0, 0, 3]) - 1
const belowIndex = cases.push([5e-7, 0, 0, 0, 0, 0, -1, 4]) - 1
const aboveIndex = cases.push([0, 2e-6, 0, 0, 0, 0, -1, 4]) - 1
const largeIndex = cases.push([0, 0, 1000, 0, 0, 1, 0, 4]) - 1
const longFallback = cases.push([0, 0, 0, 0, 3, 0, 0, 4]) - 1

const code = libraryModule()
await withBrowser(async (page, url) => {
  await openBlank(page, url)
  const results = await page.evaluate(
    async ({ code, cases }) => {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) throw new Error('No WebGPU adapter')
      const device = await adapter.requestDevice()
      device.pushErrorScope('validation')
      const module = device.createShaderModule({ code })
      const info = await module.getCompilationInfo()
      const errors = info.messages.filter((m) => m.type === 'error').map((m) => `${m.lineNum}: ${m.message}`)
      if (errors.length) throw new Error(errors.join('\n'))
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'main' },
      })
      const input = new Float32Array(cases.flat())
      const caseBuffer = device.createBuffer({ size: input.byteLength, usage: 0x80 | 0x08 })
      device.queue.writeBuffer(caseBuffer, 0, input)
      const size = cases.length * 16
      const output = device.createBuffer({ size, usage: 0x80 | 0x04 })
      const read = device.createBuffer({ size, usage: 0x01 | 0x08 })
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: caseBuffer } },
          { binding: 1, resource: { buffer: output } },
        ],
      })
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(Math.ceil(cases.length / 64))
      pass.end()
      encoder.copyBufferToBuffer(output, 0, read, 0, size)
      device.queue.submit([encoder.finish()])
      await read.mapAsync(1)
      const values = Array.from(new Float32Array(read.getMappedRange()))
      const error = await device.popErrorScope()
      if (error) throw new Error(error.message)
      device.destroy()
      return { values, adapter: adapter.info.architecture || adapter.info.vendor || 'undisclosed' }
    },
    { code, cases },
  )
  const out = (i: number, c = 0) => results.values[i * 4 + c] ?? Number.NaN
  let worst = 0
  for (const { index, x, width, footprint } of grid) {
    const value = out(index)
    assert.ok(
      Number.isFinite(value) && value >= 0 && value <= 1,
      `coverage ${value} at ${x},${width},${footprint}`,
    )
    // The reference integrates numerically; allow its sampling error plus f32 rounding.
    const expected = referenceCoverage(x, width, footprint)
    const edge = footprint < 0.002 && Math.abs(Math.abs(x - Math.round(x)) - width / 2) < 2e-3
    if (!edge) worst = Math.max(worst, Math.abs(value - expected))
    if (footprint >= 1 && Number.isInteger(footprint))
      assert.ok(Math.abs(value - width) < 1e-4, `integer footprint ${footprint} gives ${value}, not ${width}`)
  }
  assert.ok(worst < 2e-3, `GPU coverage differs from the reference by ${worst}`)
  for (const { width, footprint, indices } of means) {
    const mean = indices.reduce((sum, i) => sum + out(i), 0) / indices.length
    assert.ok(
      Math.abs(mean - width) < 2e-3,
      `mean coverage ${mean} for width ${width}, footprint ${footprint}`,
    )
  }
  for (const [index, x] of far) {
    const expected = referenceCoverage(Math.fround(x) - 4096, 0.07, 0.03)
    assert.ok(
      Math.abs(out(index) - expected) < 2e-3,
      `precision lost near ${x}: ${out(index)} vs ${expected}`,
    )
  }
  assert.equal(out(negative[0] ?? 0), out(negative[1] ?? 0), 'footprint sign must not matter')
  const a = referenceCoverage(0.02, 0.1, 0.05)
  const b = referenceCoverage(0.4, 0.1, 0.1)
  assert.ok(Math.abs(out(gridIndex) - (a + b - a * b)) < 3e-3, `grid coverage ${out(gridIndex)}`)
  assert.deepEqual(
    [0, 1, 2, 3].map((c) => out(paintedIndex, c)),
    [0, 0.5, 1, 0],
  )
  assert.deepEqual(
    [0, 1, 2].map((c) => out(radianceIndex, c)),
    [0, 0.25, 0],
  )
  assert.deepEqual(
    [0, 1, 2].map((c) => out(zeroIndex, c)),
    [0, 1, 0],
  )
  assert.deepEqual(
    [0, 1, 2].map((c) => out(tinyIndex, c)),
    [1, 0, 0],
  )
  assert.ok(Math.abs(out(unitIndex) - 0.6) < 1e-6 && Math.abs(out(unitIndex, 1) - 0.8) < 1e-6)
  for (const { footprint, step, indices } of moving) {
    let largest = 0
    for (let k = 1; k < indices.length; k++)
      largest = Math.max(largest, Math.abs(out(indices[k] ?? 0) - out(indices[k - 1] ?? 0)))
    assert.ok(largest <= step / footprint + 1e-4, `seam jumps ${largest} per step at footprint ${footprint}`)
    // The sweep crosses the seam at x = 1, so it must also show at its full filtered strength.
    const peak = Math.max(...indices.map((i) => out(i)))
    const expected = Math.min(1, 0.02 / footprint)
    assert.ok(
      Math.abs(peak - expected) < 5e-3,
      `seam peak ${peak} instead of ${expected} at footprint ${footprint}`,
    )
  }
  for (const { args, index } of asymmetric) {
    const [x, y, fx, fy, wx, wy] = args
    const a = referenceCoverage(x, wx, fx)
    const b = referenceCoverage(y, wy, fy)
    assert.ok(Math.abs(out(index) - (a + b - a * b)) < 3e-3, `asymmetric grid ${args}: ${out(index)}`)
  }
  assert.ok(Math.abs(out(zeroInside) - 1) < 1e-4 && Math.abs(out(zeroOutside)) < 1e-4, 'zero footprint')
  const read = (index: number, channels = 4) => Array.from({ length: channels }, (_, c) => out(index, c))
  // Extrapolated occlusion never reaches sqrt below 0 or above 1.
  assert.deepEqual(read(bikeLow), [0, 0.5, 1, Math.fround(0.085)])
  assert.ok(Math.abs(out(bikeHigh, 3) - 1) < 1e-6, `bike visibility ${out(bikeHigh, 3)} above 1`)
  assert.ok(Math.abs(out(bikeQuarter, 3) - 0.5425) < 1e-6, `bike visibility ${out(bikeQuarter, 3)}`)
  // HDR light above 1 passes through; only negative light is removed.
  assert.deepEqual(read(hdrIndex, 3), [7.5, 65000, 0])
  assert.deepEqual(read(belowIndex, 3), [0, 0, -1], 'a 5e-7 vector must use the fallback')
  const near = (index: number, want: number[]) =>
    read(index, 3).every((v, c) => Math.abs(v - (want[c] ?? 0)) < 1e-6)
  assert.ok(near(aboveIndex, [0, 1, 0]), `a 2e-6 vector must still normalise: ${read(aboveIndex, 3)}`)
  assert.ok(near(largeIndex, [0, 0, 1]), `large vector ${read(largeIndex, 3)}`)
  assert.deepEqual(read(longFallback, 3), [3, 0, 0], 'the fallback is returned as given')
  console.log(
    `Shader library on ${results.adapter}: ${cases.length} cases, largest coverage error ${worst.toExponential(2)}`,
  )
})
