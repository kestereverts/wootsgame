// Parity of the shared TypeGPU wind helpers with the inline Gutland expressions they replaced.
//   bun tests/shaders/wind-browser.ts   (WEBGPU_SOFTWARE=1 for SwiftShader)
// Each generated export runs unmodified beside its reference on identical inputs, bit for bit.
import assert from 'node:assert/strict'
import { grassSwayWGSL, vergeSwayWGSL, wheatWindWGSL } from '../../src/world/sway.generated.ts'
import { linear, runKernels } from './gpu-harness.ts'

// Test-only references: the inline expressions from the Gutland chunks before the shared
// helpers. Each generated export runs unmodified in its own kernel beside its reference.
const kernels = {
  verge: {
    helper: vergeSwayWGSL,
    reference: `fn reference(posW: vec4f, y: f32, time: f32) -> vec4f {
  let wave = sin(dot(posW.xz, vec2f(0.73, 0.429)) - time * 2.39);
  return posW + vec4f(0.094, 0.0, 0.043, 0.0) * y * y * wave;
}`,
    before: 'reference(posW, y, time)',
    after: 'posW + vec4f(vergeSway(posW.xyz, y, time), 0.0)',
  },
  grass: {
    helper: grassSwayWGSL,
    reference: `fn reference(posW: vec4f, p: vec2f, t: f32, fade: f32, time: f32) -> vec4f {
  let wind = sin(dot(p, vec2f(0.73, 0.429)) - time * 2.39) + 0.45 * sin(dot(posW.xz, vec2f(4.12, -2.62)) - time * 3.71);
  return posW + vec4f(0.039, 0.0, 0.032, 0.0) * t * t * (0.26 + wind) * fade;
}`,
    before: 'reference(posW, c.root.xy, y, fade, time)',
    after: 'posW + vec4f(grassSway(c.root.xy, posW.xz, y, fade, time), 0.0)',
  },
  wheat: {
    helper: wheatWindWGSL,
    reference: `fn reference(root: vec2f, seed: f32, forward: vec2f, feeding: f32, t: f32, time: f32) -> vec4f {
  let wave = sin(dot(root, vec2f(0.73, 0.429)) - time * 2.39);
  let gust = wave + 0.55 * sin(dot(root, vec2f(1.37, -0.63)) - time * 3.71);
  let twitch = sin(6.28 * seed + time * 4.31);
  let wind = vec2f(0.096, 0.049) * (0.58 + gust + 0.38 * twitch) + vec2f(0.028, -0.04) * sin(time * 1.52 + root.y * 0.65);
  let bend = (wind + vec2f(0.145, -0.113) * (seed - 0.5) - forward * feeding * 0.28) * t * t;
  return vec4f(gust, twitch, bend);
}`,
    before: 'reference(c.root.xy, seed, c.root.zw, feeding, y, time)',
    after: 'candidate(c.root.xy, seed, c.root.zw, feeding, y, time)',
    extra: `fn candidate(root: vec2f, seed: f32, forward: vec2f, feeding: f32, t: f32, time: f32) -> vec4f {
  let breeze = wheatWind(root, seed, time);
  return vec4f(breeze.gust, breeze.twitch, wheatBend(breeze.wind, seed, forward, feeding, t));
}`,
  },
}

function kernel({
  helper,
  reference,
  before,
  after,
  extra = '',
}: (typeof kernels)[keyof typeof kernels] & { extra?: string }) {
  return `
struct Case { position: vec4f, root: vec4f, shape: vec4f, time: vec4f }
@group(0) @binding(0) var<storage, read> cases: array<Case>;
@group(0) @binding(1) var<storage, read_write> results: array<vec4f>;
${helper}
${reference}
${extra}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&cases)) { return; }
  let c = cases[i];
  let posW = vec4f(c.position.xyz, 1.0);
  let time = c.time.x;
  let y = c.shape.x;
  let fade = c.shape.y;
  let seed = c.shape.z;
  let feeding = c.shape.w;
  results[i * 2u] = ${before};
  results[i * 2u + 1u] = ${after};
}
`
}

let state = 0x2545f491
const random = () => {
  state ^= state << 13
  state ^= state >>> 17
  state ^= state << 5
  return (state >>> 0) / 2 ** 32
}
const times = [0, 0.5, 37.3, 400, 3600]
const shapes = [0, 0.37, 1, 1.2]
const cases: number[] = []
for (let i = 0; i < 4096; i++) {
  const angle = random() * 2 * Math.PI
  const height = i < 64 ? (shapes[i % shapes.length] ?? 0) : random() * 1.2
  cases.push(
    (random() - 0.5) * 400,
    random() * 3,
    (random() - 0.5) * 400,
    0,
    (random() - 0.5) * 400,
    (random() - 0.5) * 400,
    Math.cos(angle),
    Math.sin(angle),
    height,
    i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : random(),
    i % 5 === 0 ? 0 : i % 5 === 1 ? 0.999 : random(),
    i % 2,
    times[i % times.length] ?? 0,
    0,
    0,
    0,
  )
}

const count = cases.length / 16
const { adapter, output } = await runKernels(
  new Float32Array(cases),
  Object.entries(kernels).map(([name, parts]) => ({
    name,
    code: kernel(parts),
    workgroups: linear(count),
    output: { bytes: count * 2 * 16 },
  })),
)
const differing: Record<string, number> = {}
let nonFinite = 0
for (const name of Object.keys(kernels)) {
  const bits = output(name).u32
  let mismatches = 0
  for (let i = 0; i < count; i++)
    for (let c = 0; c < 4; c++) {
      const a = bits[i * 8 + c] ?? 0
      const b = bits[i * 8 + 4 + c] ?? 0
      if (a !== b) mismatches++
      if ((b & 0x7f800000) === 0x7f800000) nonFinite++
    }
  differing[name] = mismatches
}
assert.equal(nonFinite, 0, 'non-finite wind output')
assert.deepEqual(differing, { verge: 0, grass: 0, wheat: 0 }, 'shared helpers differ from the originals')
console.log(`Gutland wind on ${JSON.stringify(adapter)}: ${count} cases bit-identical`)
