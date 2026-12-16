// The generated panorama covers the upper hemisphere. Give its cloud banks
// more space near the sun and feather the back seam and the pole.
export const skyFunctions = `
var dawnMap: texture_2d<f32>;
var dawnMapSampler: sampler;
uniform sunVector: vec3f;
uniform dawnTime: f32;
fn heavens(dir: vec3f) -> vec3f {
  let heading = normalize(uniform.sunVector.xz);
  let azimuth = atan2(dot(dir.xz, vec2f(-heading.y, heading.x)), dot(dir.xz, heading));
  let u = 0.5 + azimuth * (0.245 - 0.0088 * azimuth * azimuth);
  var v = 0.164 + (asin(clamp(dir.y, -1.0, 1.0)) - asin(uniform.sunVector.y)) * 0.91;
  let edge = smoothstep(2.5, 3.14, abs(azimuth));
  var clouds = textureSampleLevel(dawnMap, dawnMapSampler, vec2f(u, 1.0 - clamp(v, 0.005, 0.995)), 0.0).rgb;
  let horizon = mix(vec3f(0.79, 0.62, 0.53), vec3f(0.99, 0.74, 0.46), pow(max(dot(dir, uniform.sunVector), 0.0), 6.0));
  let zenith = vec3f(0.16, 0.29, 0.45);
  clouds = mix(clouds, zenith, smoothstep(0.70, 1.15, v));
  clouds = mix(clouds, mix(horizon, zenith, smoothstep(0.0, 0.78, dir.y)), edge);
  return mix(horizon, clouds, smoothstep(-0.02, 0.105, dir.y));
}

// Angular bands through gaps in the clouds. Distinct from the depth haze:
// the rays converge on the same sun as the sky and the directional light.
fn rays(dir: vec3f) -> f32 {
  let side = dot(dir.xz, normalize(vec2f(-uniform.sunVector.z, uniform.sunVector.x)));
  let theta = atan2(side, uniform.sunVector.y - dir.y);
  let phase = theta + 0.023 * sin(uniform.dawnTime * 0.12);
  let bands = 0.52 + 0.19 * sin(phase * 17.0) + 0.13 * cos(phase * 31.0) + 0.10 * sin(phase * 47.0) + 0.06 * sin(phase * 103.0);
  return smoothstep(0.18, 1.0, bands) * smoothstep(0.72, 0.99, dot(dir, uniform.sunVector))
       * (1.0 - smoothstep(uniform.sunVector.y - 0.08, uniform.sunVector.y + 0.05, dir.y));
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
