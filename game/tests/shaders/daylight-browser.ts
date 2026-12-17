// Parity of the shipped TypeGPU daylight helpers (sky, Gutland air, Line 10 air) with the
// expressions they replaced, and finite results where the old angles were undefined.
//   bun tests/shaders/daylight-browser.ts   (WEBGPU_SOFTWARE=1 for SwiftShader)
import assert from 'node:assert/strict'
import { cityAirWGSL, fieldAirWGSL, skyWGSL } from '../../src/world/daylight.generated.ts'
import { withBrowser } from '../preview.ts'
import { openBlank } from './library.ts'

// Test-only references: the expressions from world/sky.ts, world/daylight.ts and city/sun.ts
// before the migration, with uniforms passed as parameters. Texture samples and marches are inputs.
const kernels = {
  sky: {
    helper: skyWGSL,
    reference: `
fn referenceCoordinates(dir: vec3f, sun: vec3f) -> vec3f {
  let heading = normalize(sun.xz);
  let azimuth = atan2(dot(dir.xz, vec2f(-heading.y, heading.x)), dot(dir.xz, heading));
  let u = 0.5 + azimuth * (0.245 - 0.0088 * azimuth * azimuth);
  var v = 0.164 + (asin(clamp(dir.y, -1.0, 1.0)) - asin(sun.y)) * 0.91;
  let edge = smoothstep(2.5, 3.14, abs(azimuth));
  return vec3f(u, v, edge);
}
fn referenceColour(sampled: vec3f, dir: vec3f, sun: vec3f, v: f32, edge: f32) -> vec3f {
  var clouds = sampled;
  let horizon = mix(vec3f(0.79, 0.62, 0.53), vec3f(0.99, 0.74, 0.46), pow(max(dot(dir, sun), 0.0), 6.0));
  let zenith = vec3f(0.16, 0.29, 0.45);
  clouds = mix(clouds, zenith, smoothstep(0.70, 1.15, v));
  clouds = mix(clouds, mix(horizon, zenith, smoothstep(0.0, 0.78, dir.y)), edge);
  return mix(horizon, clouds, smoothstep(-0.02, 0.105, dir.y));
}
fn referenceRays(dir: vec3f, sun: vec3f, time: f32) -> f32 {
  let side = dot(dir.xz, normalize(vec2f(-sun.z, sun.x)));
  let theta = atan2(side, sun.y - dir.y);
  let phase = theta + 0.023 * sin(time * 0.12);
  let bands = 0.52 + 0.19 * sin(phase * 17.0) + 0.13 * cos(phase * 31.0) + 0.10 * sin(phase * 47.0) + 0.06 * sin(phase * 103.0);
  return smoothstep(0.18, 1.0, bands) * smoothstep(0.72, 0.99, dot(dir, sun))
       * (1.0 - smoothstep(sun.y - 0.08, sun.y + 0.05, dir.y));
}
fn reference(c: Case) -> vec4f {
  let sky = referenceCoordinates(c.dir.xyz, c.sun.xyz);
  return vec4f(referenceColour(c.color.xyz, c.dir.xyz, c.sun.xyz, sky.y, sky.z), referenceRays(c.dir.xyz, c.sun.xyz, c.sun.w));
}
fn referenceExtra(c: Case) -> vec4f {
  return vec4f(referenceCoordinates(c.dir.xyz, c.sun.xyz), 0.0);
}`,
    candidate: `
fn candidate(c: Case) -> vec4f {
  let sky = skyCoordinates(c.dir.xyz, c.sun.xyz);
  return vec4f(heavensColour(c.color.xyz, c.dir.xyz, c.sun.xyz, sky.y, sky.z), sunRays(c.dir.xyz, c.sun.xyz, c.sun.w));
}
fn candidateExtra(c: Case) -> vec4f {
  return vec4f(skyCoordinates(c.dir.xyz, c.sun.xyz), 0.0);
}`,
  },
  field: {
    helper: fieldAirWGSL,
    reference: `
fn reference(c: Case) -> vec4f {
  let distanceToEye = c.color.w;
  let sunward = c.params.y;
  let lightPath = c.params.w;
  var color = c.color.xyz;
  let path = max(0.0, distanceToEye - 11.0);
  let low = exp(-max(c.params.x, 0.0) * 0.078);
  let facingSun = pow(sunward, 9.0);
  let valley = smoothstep(82.0, 230.0, path);
  let veil = 1.0 - exp(-path * (0.00151 + 0.00214 * low + 0.00127 * valley));
  var distanceColor = mix(vec3f(0.146, 0.211, 0.321), vec3f(0.283, 0.273, 0.285), facingSun);
  var pool = valley * (1.0 - smoothstep(11.0, 46.0, c.params.x));
  pool *= 0.52 + 0.72 * c.params.z;
  distanceColor += vec3f(0.37, 0.302, 0.211) * pool;
  color = mix(color, distanceColor, veil);
  let amber = vec3f(1.0, 0.549, 0.179);
  let forwardScatter = (0.14 * facingSun + 0.88 * pow(sunward, 29.0)) * smoothstep(2.0, 123.0, path);
  color += amber * forwardScatter * (0.055 + 0.945 * lightPath * lightPath);
  color += vec3f(0.002, 0.003, 0.006);
  return vec4f(color, path);
}
fn referenceExtra(c: Case) -> vec4f { return vec4f(0.0); }`,
    candidate: `
fn candidate(c: Case) -> vec4f {
  let haze = fieldHaze(c.color.w, c.params.x);
  return vec4f(fieldAir(c.color.xyz, c.params.y, haze, c.params.x, c.params.z, c.params.w), haze.x);
}
fn candidateExtra(c: Case) -> vec4f { return vec4f(0.0); }`,
  },
  city: {
    helper: cityAirWGSL,
    reference: `
fn reference(c: Case) -> vec4f {
  let rangeToEye = c.color.w;
  let ray = c.dir.xyz;
  let sun = c.sun.xyz;
  let pier = c.params.y;
  let shafts = c.params.z;
  let sunPath = c.params.w;
  var color = c.color.xyz;
  let depth = max(0.0, rangeToEye - 8.0);
  let intoSun = pow(max(0.0, dot(ray, sun)), 6.0);
  let layers = smoothstep(56.0, 305.0, depth);
  let mist = (1.0 - exp(-depth * (0.00076 + layers * 0.00093 + 0.00029 * intoSun))) * (1.0 - 0.62 * pier);
  let low = 1.0 - smoothstep(-66.0, -21.0, c.params.x);
  let pool = low * (1.0 - exp(-depth * 0.009)) * (1.0 - 0.49 * pier);
  var veil = mix(vec3f(0.128, 0.182, 0.276), vec3f(0.475, 0.358, 0.269), intoSun);
  veil += vec3f(0.13, 0.135, 0.17) * pool;
  color = mix(color, veil, clamp(mist + 0.49 * pool, 0.0, 0.94));
  let glow = pow(max(0.0, dot(ray, sun)), 49.0);
  color += vec3f(1.0, 0.51, 0.224) * (0.06 * intoSun + glow * 0.113 + intoSun * 0.176 * shafts) * smoothstep(1.0, 92.0, depth) * sunPath * (1.0 - 0.62 * pier);
  color += vec3f(0.002, 0.003, 0.006);
  return vec4f(color, depth);
}
fn referenceExtra(c: Case) -> vec4f { return vec4f(0.0); }`,
    candidate: `
fn candidate(c: Case) -> vec4f {
  let haze = cityHaze(c.color.xyz, c.color.w, c.dir.xyz, c.sun.xyz, c.params.x, c.params.y);
  return vec4f(citySunlight(haze.color, c.dir.xyz, c.sun.xyz, haze.intoSun, c.params.z, haze.depth, c.params.w, c.params.y), haze.depth);
}
fn candidateExtra(c: Case) -> vec4f { return vec4f(0.0); }`,
  },
}

function kernel({ helper, reference, candidate }: (typeof kernels)[keyof typeof kernels]) {
  return `
struct Case { dir: vec4f, sun: vec4f, color: vec4f, params: vec4f }
@group(0) @binding(0) var<storage, read> cases: array<Case>;
@group(0) @binding(1) var<storage, read_write> results: array<vec4f>;
${helper}
${reference}
${candidate}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&cases)) { return; }
  let c = cases[i];
  // dir.w marks undefined angles (pole, aligned with the sun or a vertical sun): skip the reference.
  if (c.dir.w > 0.5) {
    results[i * 4u] = vec4f(0.0);
    results[i * 4u + 2u] = vec4f(0.0);
  } else {
    results[i * 4u] = reference(c);
    results[i * 4u + 2u] = referenceExtra(c);
  }
  results[i * 4u + 1u] = candidate(c);
  results[i * 4u + 3u] = candidateExtra(c);
}
`
}

let state = 0x3c6ef372
const random = () => {
  state ^= state << 13
  state ^= state >>> 17
  state ^= state << 5
  return (state >>> 0) / 2 ** 32
}
const unit = (x: number, y: number, z: number) => {
  const r = Math.hypot(x, y, z)
  return [x / r, y / r, z / r]
}
const suns = [unit(0.6, 0.12, -0.79), unit(-0.3, 0.25, 0.9), unit(0.05, 0.04, 1)]
const cases: number[] = []
const add = (dir: number[], sun: number[], guarded: boolean) => {
  const time = [0, 37.3, 3600][cases.length % 3] ?? 0
  const hdr = random() < 0.2 ? 40 : 1.5
  cases.push(
    ...dir,
    guarded ? 1 : 0,
    ...sun,
    time,
    random() * hdr,
    random() * hdr,
    random() * hdr,
    random() < 0.1 ? random() * 15 : random() * 3000,
    random() * 400 - 100,
    random() < 0.5 ? (random() < 0.5 ? 0 : 1) : random(),
    random(),
    random(),
  )
}
let guarded = 0
const seam: { index: number; side: number }[] = []
for (let i = 0; i < 3000; i++) {
  const sun = suns[i % suns.length] ?? [0, 1, 0]
  const heading = unit(sun[0] ?? 0, 0, sun[2] ?? 0)
  const kind = i % 6
  if (kind === 0) {
    // The back seam: rotate the sun's heading by ±a with a just inside π, so the direction
    // points away from the sun on either side of the seam.
    // Every 24 cases, one sample per side sits at the seam itself (|azimuth| > 3.14, full blend).
    const a = i % 24 === 0 || i % 24 === 6 ? Math.PI - 1e-4 : Math.PI - (random() * 0.6 + 1e-4)
    const sign = i % 12 === 0 ? 1 : -1
    const hx = heading[0] ?? 0
    const hz = heading[2] ?? 0
    const x = hx * Math.cos(sign * a) - hz * Math.sin(sign * a)
    const z = hx * Math.sin(sign * a) + hz * Math.cos(sign * a)
    seam.push({ index: cases.length / 16, side: sign })
    add(unit(x, random() * 0.4, z), sun, false)
  } else if (kind === 1) add(unit(random() * 2e-3 - 1e-3, 1, random() * 2e-3 - 1e-3), sun, false)
  else if (kind === 2) add(unit(random() * 2 - 1, random() * 0.2 - 0.1, random() * 2 - 1), sun, false)
  else add(unit(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1), sun, false)
}
// Undefined in the old code: the exact pole, a ray straight at the sun and a vertical sun.
for (const sun of suns) {
  add([0, 1, 0], sun, true)
  add(sun, sun, true)
  guarded += 2
}
add(unit(0.3, 0.5, -0.8), [0, 1, 0], true)
add([0, 1, 0], [0, 1, 0], true)
guarded += 2

await withBrowser(async (page, url) => {
  await openBlank(page, url)
  const result = await page.evaluate(
    async ({ modules, data, seamCases }) => {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) throw new Error('No WebGPU adapter')
      const device = await adapter.requestDevice()
      device.pushErrorScope('validation')
      const count = data.length / 16
      const input = device.createBuffer({ size: data.length * 4, usage: 0x80 | 0x08 })
      device.queue.writeBuffer(input, 0, new Float32Array(data))
      const report: Record<
        string,
        { compared: number; differing: number; guardedFinite: boolean; seamFull: number[] }
      > = {}
      let nonFinite = 0
      for (const [name, code] of Object.entries(modules)) {
        const module = device.createShaderModule({ code })
        const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error')
        if (errors.length) throw new Error(errors.map((m) => `${name} ${m.lineNum}: ${m.message}`).join('\n'))
        const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module } })
        const size = count * 4 * 16
        const output = device.createBuffer({ size, usage: 0x80 | 0x04 })
        const read = device.createBuffer({ size, usage: 0x01 | 0x08 })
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
        pass.dispatchWorkgroups(Math.ceil(count / 64))
        pass.end()
        encoder.copyBufferToBuffer(output, 0, read, 0, size)
        device.queue.submit([encoder.finish()])
        await read.mapAsync(1)
        const buffer = read.getMappedRange().slice(0)
        const bits = new Uint32Array(buffer)
        const values = new Float32Array(buffer)
        let compared = 0,
          differing = 0,
          guardedFinite = true
        for (let i = 0; i < count; i++) {
          const flagged = (data[i * 16 + 3] ?? 0) > 0.5
          for (const row of [1, 3])
            for (let c = 0; c < 4; c++) {
              const v = values[(i * 4 + row) * 4 + c] ?? Number.NaN
              if (!Number.isFinite(v)) {
                nonFinite++
                if (flagged) guardedFinite = false
              }
            }
          if (flagged) continue
          compared++
          for (const row of [0, 2])
            for (let c = 0; c < 4; c++)
              if (bits[(i * 4 + row) * 4 + c] !== bits[(i * 4 + row + 1) * 4 + c]) differing++
        }
        let seamFull = [0, 0]
        if (name === 'sky')
          for (const { index, side } of seamCases) {
            const edge = values[(index * 4 + 3) * 4 + 2] ?? 0
            const u = values[(index * 4 + 3) * 4] ?? 0
            if (edge > 0.999)
              seamFull =
                side > 0
                  ? [seamFull[0] ?? 0, (seamFull[1] ?? 0) + Number(u > 0.5)]
                  : [(seamFull[0] ?? 0) + Number(u < 0.5), seamFull[1] ?? 0]
          }
        report[name] = { compared, differing, guardedFinite, seamFull }
      }
      const error = await device.popErrorScope()
      if (error) throw new Error(error.message)
      device.destroy()
      return {
        count,
        report,
        nonFinite,
        adapter: {
          vendor: adapter.info.vendor,
          architecture: adapter.info.architecture,
          fallback: adapter.info.isFallbackAdapter,
        },
      }
    },
    {
      modules: Object.fromEntries(Object.entries(kernels).map(([name, parts]) => [name, kernel(parts)])),
      data: cases,
      seamCases: seam,
    },
  )
  assert.equal(result.nonFinite, 0, 'non-finite daylight output')
  for (const [name, entry] of Object.entries(result.report)) {
    assert.equal(entry.differing, 0, `${name} differs from the previous expressions`)
    assert.ok(entry.guardedFinite, `${name} is not finite where the old angles were undefined`)
  }
  // Both sides of the back seam reach the full blend (edge = 1), on their own side of the panorama.
  const [negative = 0, positive = 0] = result.report.sky?.seamFull ?? []
  assert.ok(
    negative > 0 && positive > 0,
    `back seam fully blended on ${negative} and ${positive} samples per side`,
  )
  const summary = Object.entries(result.report)
    .map(([name, entry]) => `${name} ${entry.compared} compared`)
    .join(', ')
  console.log(
    `Daylight on ${JSON.stringify(result.adapter)}: ${summary}, all bit-identical; ${guarded} undefined-angle cases finite; ` +
      `back seam fully blended on ${negative} and ${positive} samples per side`,
  )
})
