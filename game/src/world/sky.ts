import { skyWGSL } from './daylight.generated.ts'

// The generated panorama covers the upper hemisphere. Its cloud banks get more space near the
// sun, with the back seam and the pole feathered (gpu/daylight.ts). Sampling stays here.
export const skyFunctions = `
var dawnMap: texture_2d<f32>;
var dawnMapSampler: sampler;
uniform sunVector: vec3f;
uniform dawnTime: f32;
${skyWGSL}
fn heavens(dir: vec3f) -> vec3f {
  let sky = skyCoordinates(dir, uniform.sunVector);
  let clouds = textureSampleLevel(dawnMap, dawnMapSampler, vec2f(sky.x, 1.0 - clamp(sky.y, 0.005, 0.995)), 0.0).rgb;
  return heavensColour(clouds, dir, uniform.sunVector, sky.y, sky.z);
}

// Angular bands through gaps in the clouds. Distinct from the depth haze:
// the rays converge on the same sun as the sky and the directional light.
fn rays(dir: vec3f) -> f32 {
  return sunRays(dir, uniform.sunVector, uniform.dawnTime);
}
`

export const vertexWGSL = `
attribute aPosition: vec3f;
uniform matrix_model: mat4x4f;
uniform matrix_viewProjection: mat4x4f;
varying ray: vec3f;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.ray = aPosition;
  let p = uniform.matrix_viewProjection * uniform.matrix_model * vec4f(aPosition, 1.0);
  output.position = p.xyww;
  return output;
}`

export const declarations = `
${skyFunctions}
fn speckle(p: vec2f) -> f32 {
  var v = fract(p.xyx * vec3f(0.1031, 0.103, 0.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
fn noiseAt(p: vec2f) -> f32 {
  let i = floor(p);
  var f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(speckle(i), speckle(i + vec2f(1, 0)), f.x),
             mix(speckle(i + vec2f(0, 1)), speckle(i + vec2f(1, 1)), f.x), f.y);
}
`
