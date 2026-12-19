import {
  brushedWGSL,
  fabricWGSL,
  layersWGSL,
  oilWGSL,
  slopeVarianceWGSL,
  specularFilterWGSL,
  surfaceOcclusionWGSL,
} from './surfaces.generated.ts'

export const filterHighlights = !(
  import.meta.env.DEV && new URLSearchParams(location.search).get('specularAA') === '0'
)

const noFilter = `
fn normalVariance(n: vec3f) -> f32 { return 0.0; }
fn filteredRoughness(r: f32, variance: f32) -> f32 { return r; }
`

export const specularFilter = `
#ifndef WOOT_SPECULAR_FILTER
#define WOOT_SPECULAR_FILTER
${filterHighlights ? specularFilterWGSL : noFilter}
${slopeVarianceWGSL}
fn filteredGlint(cosine: f32, power: f32, variance: f32) -> f32 {
  let ratio = 1.0 / (1.0 + 4.0 * power * min(variance, 0.032));
  return ratio * pow(saturate(cosine), power * ratio);
}
#endif
`

export const occlusion = `
#ifndef WOOT_SURFACE_OCCLUSION
#define WOOT_SURFACE_OCCLUSION
${surfaceOcclusionWGSL}#endif
`

export const deposits = `
#ifndef WOOT_LAYERS
#define WOOT_LAYERS
${layersWGSL}#endif
`

export const brushed = `
#ifndef WOOT_BRUSHED
#define WOOT_BRUSHED
${brushedWGSL}
fn brushedReflection(n: vec3f, eye: vec3f, axis: vec3f, strength: f32, roughness: f32) -> vec3f {
  let across = cross(n, axis);
  let bend = strength * (1.0 - roughness) * dot(eye, across) / max(0.12, dot(across, across));
  return reflect(-eye, normalize(n + across * bend));
}
#endif
`

export const fibres = `
#ifndef WOOT_FIBRES
#define WOOT_FIBRES
${fabricWGSL}#endif
`

// Both daylight jobs use the same seated figure. The head has its own origin.
export const driverFinish = `
${fibres}
fn driverFinish(p: vec3f, n: vec3f, eye: vec3f, sun: vec3f, lit: f32, base: vec3f) -> vec3f {
  let skin = smoothstep(0.055, 0.15, base.r - base.b) * smoothstep(0.036, 0.135, base.g);
  let ear = smoothstep(0.073, 0.093, abs(p.x)) * (1.0 - smoothstep(0.024, 0.061, abs(p.y - 0.141)));
  let hand = smoothstep(0.86, 1.01, -p.z) * smoothstep(0.20, 0.25, abs(p.x)) * smoothstep(2.42, 2.54, p.y);
  let scatter = skin * max(ear, hand) * thinScatter(n, eye, sun);
  let fabric = (1.0 - skin) * smoothstep(1.86, 2.18, p.y) * (1.0 - smoothstep(3.0, 3.08, p.y));
  let edge = 1.0 - saturate(dot(n, eye));
  let sheen = fibreSheen(n, eye, sun, 0.76) * lit + 0.13 * edge * edge;
  return vec3f(0.33, 0.074, 0.027) * scatter * (0.27 + 0.73 * lit)
       + vec3f(0.17, 0.205, 0.224) * fabric * sheen;
}
`

export const iridescence = `
#ifndef WOOT_OIL
#define WOOT_OIL
${oilWGSL}#endif
`
