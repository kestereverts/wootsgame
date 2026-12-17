// Parity of the shipped TypeGPU Bangkok night helpers (monsoon sky, district haze, neon colour)
// with the code they replaced, on both scattering paths, and finite skies at the poles.
//   bun tests/shaders/night-browser.ts   (WEBGPU_SOFTWARE=1 for SwiftShader)
import assert from 'node:assert/strict'
import { nightWGSL } from '../../src/bangkok/night.generated.ts'
import { withBrowser } from '../preview.ts'
import { openBlank } from './library.ts'

// Test-only stand-ins and references: src/bangkok/light.ts before the migration, with
// viaductCover passed in, a deterministic HDR glowAt and the palette constants copied.
const common = `
const ice: vec3f = vec3f(0.098, 0.638, 0.89);
const orchid: vec3f = vec3f(0.952, 0.053, 0.27);
const amber: vec3f = vec3f(1.0, 0.417, 0.12);
const midnight: vec3f = vec3f(0.004, 0.01, 0.024);
fn glowAt(p: vec3f) -> vec3f {
  return vec3f(abs(sin(p.x * 0.31)), abs(cos(p.z * 0.21)), 0.5 + 0.5 * sin(p.y)) * 3.0;
}
`
const hazeReference = (low: boolean) => `
fn referenceHaze(c: vec3f, p: vec3f, distanceToEye: f32, eye: vec3f, gold: f32) -> vec3f {
  let air = 1.0 - exp2(-max(0.0, distanceToEye - 3.0) * (0.0079 - 0.0043 * smoothstep(12.0, 97.0, p.y)));
  let low = 1.0 - smoothstep(0.2, 15.0, p.y);
  let veil = exp2(-distanceToEye * 0.012);
  let red = smoothstep(4610.0, 4820.0, -p.z) * (1.0 - smoothstep(5740.0, 6050.0, -p.z));
  var fog = mix(vec3f(0.021, 0.048, 0.077), vec3f(0.019, 0.032, 0.056), smoothstep(10.0, 62.0, p.y));
  fog += low * (0.67 + 0.33 * sin(p.z * 0.039 + p.x * 0.082)) * mix(vec3f(0.014, 0.019, 0.023), vec3f(0.067, 0.009, 0.005), red);
  fog = mix(fog, vec3f(0.085, 0.044, 0.026), gold);
  var scatter = vec3f(0);
  if (eye.y > 0.0 && distanceToEye > 0.5 && min(eye.y, p.y) < 5.1) {
    let count = min(distanceToEye,26.0);
    let march = (p-eye) * (count / (3.0*distanceToEye));
    ${
      low
        ? 'scatter = 3.0 * glowAt(eye + march * 1.5);'
        : 'for (var i = 0; i<3; i++) { scatter += glowAt(eye + march*(0.5+f32(i))); }'
    }
    scatter *= 0.0018*count;
  }
  return scatter + mix(max(c, vec3f(0)), fog, air) + vec3f(0.012, 0.021, 0.022) * low * (1.0 - veil) * veil;
}
fn candidateHaze(c: vec3f, p: vec3f, distanceToEye: f32, eye: vec3f, gold: f32) -> vec3f {
  let air = nightAir(p, distanceToEye, gold);
  var scatter = vec3f(0);
  if (eye.y > 0.0 && distanceToEye > 0.5 && min(eye.y, p.y) < 5.1) {
    let walk = scatterStep(p, eye, distanceToEye);
    let march = walk.xyz;
    ${
      low
        ? 'scatter = 3.0 * glowAt(eye + march * 1.5);'
        : 'for (var i = 0; i<3; i++) { scatter += glowAt(eye + march*(0.5+f32(i))); }'
    }
    scatter *= 0.0018*walk.w;
  }
  return nightHaze(c, air, scatter);
}
fn reference(c: Case) -> vec4f { return vec4f(referenceHaze(c.color.xyz, c.p.xyz, c.p.w, c.eye.xyz, c.eye.w), 0.0); }
fn candidate(c: Case) -> vec4f { return vec4f(candidateHaze(c.color.xyz, c.p.xyz, c.p.w, c.eye.xyz, c.eye.w), 0.0); }
`
const kernels: Record<string, string> = {
  sky: `
fn reference(c: Case) -> vec4f {
  let d = c.dir.xyz;
  var col = c.color.xyz;
  col = col * col * vec3f(0.335, 0.339, 0.396);
  return vec4f(mix(col, midnight, smoothstep(0.86, 1.0, d.y)), 0.0);
}
fn candidate(c: Case) -> vec4f { return vec4f(monsoonSkyColour(c.color.xyz, c.dir.xyz, midnight), 0.0); }`,
  skyCoordinates: `
fn reference(c: Case) -> vec4f {
  let d = c.dir.xyz;
  let u = atan2(d.x, -d.z) * 0.15915494 + 0.57;
  let v = clamp(0.957 - 1.11 * asin(clamp(d.y, -1.0, 1.0)), 0.015, 0.993);
  return vec4f(u, v, 0.0, 0.0);
}
fn candidate(c: Case) -> vec4f { return vec4f(monsoonSkyCoordinates(c.dir.xyz), 0.0, 0.0); }`,
  haze: hazeReference(false),
  hazeLow: hazeReference(true),
  neon: `
fn referenceNeon(p: vec3f, cover: f32) -> vec3f {
  let k = sin(p.z * 0.066 + sin(p.z * 0.117) * 1.3 + p.x * 0.15);
  let old = smoothstep(4650.0, 4920.0, -p.z) * (1.0 - smoothstep(5770.0, 6160.0, -p.z));
  let sign = mix(orchid, ice, smoothstep(-0.4, 0.4, k));
  let fashion = smoothstep(3550.0, 3820.0, -p.z) * (1.0 - smoothstep(4320.0, 4540.0, -p.z));
  var tone = mix(sign, mix(amber, orchid, 0.34 + 0.21 * k), old);
  tone = mix(tone, mix(vec3f(0.29, 0.094, 1.0), orchid, 0.5 + 0.31 * k), fashion);
  return mix(tone, vec3f(1.0, 0.303, 0.086), cover);
}
fn reference(c: Case) -> vec4f { return vec4f(referenceNeon(c.p.xyz, c.eye.w), 0.0); }
fn candidate(c: Case) -> vec4f { return vec4f(neonTone(c.p.xyz, c.eye.w, orchid, ice, amber), 0.0); }`,
}

function kernel(body: string) {
  return `
struct Case { p: vec4f, eye: vec4f, color: vec4f, flags: vec4f, dir: vec4f }
@group(0) @binding(0) var<storage, read> cases: array<Case>;
@group(0) @binding(1) var<storage, read_write> results: array<vec4f>;
${common}
${nightWGSL}
${body}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&cases)) { return; }
  let c = cases[i];
  // flags.x marks a pole, where the old atan2(0, 0) was undefined: skip the reference.
  if (c.flags.x > 0.5) { results[i * 2u] = vec4f(0.0); } else { results[i * 2u] = reference(c); }
  results[i * 2u + 1u] = candidate(c);
}
`
}

let state = 0x510e527f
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
const cases: number[] = []
const add = (
  dir: number[],
  p: number[],
  w: number,
  eye: number[],
  gold: number,
  color: number[],
  pole = false,
) => cases.push(...p, w, ...eye, gold, ...color, 0, pole ? 1 : 0, 0, 0, 0, ...dir, 0)
const poles: number[] = []
for (let i = 0; i < 3000; i++) {
  const kind = i % 5
  // Unit sky directions for every case: the atan2(d.x, -d.z) seam at +Z, near the poles and
  // anywhere else on the sphere.
  const dir =
    kind === 0
      ? unit((random() - 0.5) * 1e-3, random() * 0.6 - 0.1, 1)
      : kind === 1
        ? unit(random() * 2e-3 - 1e-3, random() < 0.5 ? 1 : -1, random() * 2e-3 - 1e-3)
        : unit(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1)
  // Haze and neon positions across the districts: fashion (3,550-4,540 m), the old town
  // (4,610-6,160 m) and the viaduct, near and far, at street level and high above it.
  const z = -(3300 + random() * 3200)
  const p = [(random() - 0.5) * 60, kind === 3 ? random() * 120 : random() * 8, z]
  const distance = kind === 2 ? random() * 3 : random() * 900
  const eye = [p[0] ?? 0, random() < 0.2 ? -1 : 1 + random() * 6, (p[2] ?? 0) + distance]
  const gold = kind === 4 ? random() : random() < 0.5 ? 0 : 1
  const hdr = random() < 0.2 ? 60 : 1.2
  add(dir, p, distance, eye, gold, [random() * hdr - 0.2, random() * hdr, random() * hdr])
}
for (const y of [1, -1]) {
  poles.push(cases.length / 20)
  add([0, y, 0], [0, 2, -4000], 10, [0, 1, -3990], 0, [0.5, 0.4, 0.3], true)
}

await withBrowser(async (page, url) => {
  await openBlank(page, url)
  const result = await page.evaluate(
    async ({ modules, data, poleIndices }) => {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) throw new Error('No WebGPU adapter')
      const device = await adapter.requestDevice()
      device.pushErrorScope('validation')
      const count = data.length / 20
      const input = device.createBuffer({ size: data.length * 4, usage: 0x80 | 0x08 })
      device.queue.writeBuffer(input, 0, new Float32Array(data))
      const report: Record<string, { compared: number; differing: number; poleFinite: boolean }> = {}
      let nonFinite = 0,
        peak = 0,
        poleU: number[] = []
      for (const [name, code] of Object.entries(modules)) {
        const module = device.createShaderModule({ code })
        const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error')
        if (errors.length) throw new Error(errors.map((m) => `${name} ${m.lineNum}: ${m.message}`).join('\n'))
        const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module } })
        const size = count * 2 * 16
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
          poleFinite = true
        for (let i = 0; i < count; i++) {
          const pole = (data[i * 20 + 12] ?? 0) > 0.5
          for (let c = 0; c < 4; c++) {
            const v = values[(i * 2 + 1) * 4 + c] ?? Number.NaN
            if (!Number.isFinite(v)) {
              nonFinite++
              if (pole) poleFinite = false
            } else peak = Math.max(peak, v)
          }
          if (pole) continue
          compared++
          for (let c = 0; c < 4; c++) if (bits[i * 8 + c] !== bits[i * 8 + 4 + c]) differing++
        }
        if (name === 'skyCoordinates') poleU = poleIndices.map((i) => values[(i * 2 + 1) * 4] ?? Number.NaN)
        report[name] = { compared, differing, poleFinite }
      }
      const error = await device.popErrorScope()
      if (error) throw new Error(error.message)
      device.destroy()
      return {
        report,
        poleU,
        nonFinite,
        peak,
        adapter: {
          vendor: adapter.info.vendor,
          architecture: adapter.info.architecture,
          fallback: adapter.info.isFallbackAdapter,
        },
      }
    },
    {
      modules: Object.fromEntries(Object.entries(kernels).map(([name, body]) => [name, kernel(body)])),
      data: cases,
      poleIndices: poles,
    },
  )
  assert.equal(result.nonFinite, 0, 'non-finite night output')
  for (const [name, entry] of Object.entries(result.report)) {
    assert.equal(entry.differing, 0, `${name} differs from the previous code`)
    assert.ok(entry.poleFinite, `${name} is not finite at a pole`)
  }
  // Both poles take the seam-centred column, u = 0.57.
  assert.deepEqual(result.poleU, [Math.fround(0.57), Math.fround(0.57)], `pole u ${result.poleU}`)
  const summary = Object.entries(result.report)
    .map(([name, entry]) => `${name} ${entry.compared}`)
    .join(', ')
  console.log(
    `Bangkok night on ${JSON.stringify(result.adapter)}: compared ${summary}, all bit-identical; ` +
      `${poles.length} pole cases finite at u = 0.57; peak ${result.peak.toExponential(2)}`,
  )
})
