// Parity of the shipped TypeGPU BRDF (oneMinus5, fresnel, highlight) with the hand-written
// functions it replaced, and the guard for opposite view and light directions.
//   bun tests/shaders/brdf-browser.ts   (WEBGPU_SOFTWARE=1 for SwiftShader)
import assert from 'node:assert/strict'
import { brdfWGSL } from '../../src/bangkok/brdf.generated.ts'
import { linear, runKernels } from './gpu-harness.ts'

// Test-only reference: src/bangkok/brdf.ts before the TypeGPU migration, renamed.
const reference = `
fn referenceOneMinus5(u: f32) -> f32 {
  let x = clamp(1.0 - u, 0.0, 1.0);
  return x * x * x * x * x;
}
fn referenceFresnel(f0: vec3f, cosTheta: f32) -> vec3f {
  return f0 + (1.0 - f0) * referenceOneMinus5(cosTheta);
}
fn referenceHighlight(n: vec3f, v: vec3f, l: vec3f, f0: vec3f, roughness: f32, angular: f32) -> vec3f {
  let h = normalize(v + l);
  let vn = max(0.003, dot(n, v));
  let ln = clamp(dot(n, l), 0.0, 1.0);
  let hn = clamp(dot(n, h), 0.0, 1.0);
  let a = roughness * roughness;
  let a2 = min(1.0, a * a + angular * angular);
  let d = 1.0 - hn * hn * (1.0 - a2);
  let distribution = a2 / (3.141593 * d * d + 0.0000001);
  let smith = 0.5 / max(0.0001, ln * sqrt(vn * vn * (1.0 - a2) + a2) + vn * sqrt(ln * ln * (1.0 - a2) + a2));
  return referenceFresnel(f0, dot(h, v)) * distribution * smith * ln;
}
`
const kernel = `
struct Case { n: vec4f, v: vec4f, l: vec4f, f0: vec4f }
@group(0) @binding(0) var<storage, read> cases: array<Case>;
@group(0) @binding(1) var<storage, read_write> results: array<vec4f>;
${brdfWGSL}
${reference}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&cases)) { return; }
  let c = cases[i];
  let roughness = c.n.w;
  let angular = c.v.w;
  let u = c.l.w;
  // f0.w marks exactly opposite directions: normalize(0) is undefined, so skip the reference.
  if (c.f0.w > 0.5) {
    results[i * 4u] = vec4f(0.0);
  } else {
    results[i * 4u] = vec4f(referenceHighlight(c.n.xyz, c.v.xyz, c.l.xyz, c.f0.xyz, roughness, angular), referenceOneMinus5(u));
  }
  results[i * 4u + 1u] = vec4f(highlight(c.n.xyz, c.v.xyz, c.l.xyz, c.f0.xyz, roughness, angular), oneMinus5(u));
  results[i * 4u + 2u] = vec4f(referenceFresnel(c.f0.xyz, u), 0.0);
  results[i * 4u + 3u] = vec4f(fresnel(c.f0.xyz, u), 0.0);
}
`

let state = 0x6a09e667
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
const hemisphere = (minimumY: number) => {
  for (;;) {
    const v = unit(random() * 2 - 1, random(), random() * 2 - 1)
    if ((v[1] ?? 0) >= minimumY) return v
  }
}
const cases: number[] = []
const add = (
  n: number[],
  v: number[],
  l: number[],
  f0: number[],
  roughness: number,
  angular: number,
  u: number,
  guarded = 0,
) => cases.push(...n, roughness, ...v, angular, ...l, u, ...f0, guarded) / 16 - 1
const up = [0, 1, 0]
// Rough and polished paint, wet asphalt and glass; head-on and grazing; point and finite sources.
for (let i = 0; i < 2048; i++) {
  const roughness = [0.03, 0.075, 0.11, 0.3, 0.6, 1][i % 6] ?? 0.3
  const angular = [0, 0.004, 0.05, 0.48][i % 4] ?? 0
  const grazing = i % 3 === 0
  const v = grazing ? unit(random() * 2 - 1, 0.002 + random() * 0.01, random() * 2 - 1) : hemisphere(0.05)
  const l = i % 5 === 0 ? unit(-(v[0] ?? 0), v[1] ?? 0, -(v[2] ?? 0)) : hemisphere(-0.2)
  const f0 = i % 7 === 0 ? [0.95, 0.64, 0.54] : [0.028, 0.028, 0.028]
  add(
    i % 2 ? up : unit(random() - 0.5, 1, random() - 0.5),
    v,
    l,
    f0,
    roughness,
    angular,
    random() * 1.4 - 0.2,
  )
}
const view = unit(0.3, 0.6, 0.74)
const opposite = add(
  up,
  view,
  view.map((x) => -x),
  [0.04, 0.04, 0.04],
  0.1,
  0.01,
  0.5,
  1,
)
// Just outside the guard: opposite x, both slightly above the surface, so n·l > 0 and |v + l| = 2e-3.
const nearlyOpposite = add(up, unit(1, 1e-3, 0), unit(-1, 1e-3, 0), [0.04, 0.04, 0.04], 0.1, 0.01, 0.5)
const mirror = add(
  up,
  view,
  unit(-(view[0] ?? 0), view[1] ?? 0, -(view[2] ?? 0)),
  [0.04, 0.04, 0.04],
  0.11,
  0,
  1,
)

const count = cases.length / 16
const { adapter, output } = await runKernels(new Float32Array(cases), [
  { name: 'brdf', code: kernel, workgroups: linear(count), output: { bytes: count * 4 * 16 } },
])
const bits = output('brdf').u32
const values = output('brdf').f32
let compared = 0,
  highlights = 0,
  fresnels = 0,
  nonFinite = 0,
  peak = 0
for (let i = 0; i < count; i++) {
  if (i === opposite) continue
  compared++
  for (let c = 0; c < 4; c++) {
    if (bits[i * 16 + c] !== bits[i * 16 + 4 + c]) highlights++
    if (bits[i * 16 + 8 + c] !== bits[i * 16 + 12 + c]) fresnels++
    if (!Number.isFinite(values[i * 16 + 4 + c] ?? Number.NaN)) nonFinite++
  }
  peak = Math.max(peak, values[i * 16 + 4] ?? 0)
}
const pick = (i: number, row: number) => Array.from(values.slice(i * 16 + row * 4, i * 16 + row * 4 + 3))
const oppositeHighlight = pick(opposite, 1)
const nearlyOppositeHighlight = pick(nearlyOpposite, 1)
const mirrorHighlight = pick(mirror, 1)
assert.equal(highlights, 0, 'highlight or oneMinus5 differ from the hand-written functions')
assert.equal(fresnels, 0, 'fresnel differs from the hand-written function')
assert.equal(nonFinite, 0, 'non-finite highlight')
// Exactly opposite directions: the half vector is undefined and the guard reflects nothing.
assert.deepEqual(oppositeHighlight, [0, 0, 0])
// Just outside the guard the light still reaches the surface: non-zero, finite and bit-identical.
assert.ok(
  nearlyOppositeHighlight.every(Number.isFinite) && nearlyOppositeHighlight.some((v) => v > 0),
  `nearly opposite highlight ${nearlyOppositeHighlight}`,
)
// A mirror reflection on wet paint (roughness 0.11) of a point source is an HDR peak, finite and above 1.
assert.ok(
  mirrorHighlight.every((v) => Number.isFinite(v) && v > 1),
  `mirror peak ${mirrorHighlight}`,
)
console.log(
  `Bangkok BRDF on ${JSON.stringify(adapter)}: ${compared} of ${count} cases compared, ` +
    `all bit-identical; 1 guarded opposite case reflects 0; peak ${peak.toExponential(2)}`,
)
