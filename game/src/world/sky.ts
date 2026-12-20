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

export const dawnGLSL = {
  vertexGLSL: `
    attribute vec3 aPosition;
    uniform mat4 matrix_model;
    uniform mat4 matrix_viewProjection;
    varying vec3 ray;
    void main() {
      ray = aPosition;
      gl_Position = (matrix_viewProjection * matrix_model * vec4(aPosition,1.)).xyww;
    }`,
  fragmentGLSL: `
    varying vec3 ray;
    uniform sampler2D dawnMap;
    uniform vec3 sunVector;
    void main() {
      vec3 d = normalize(ray);
      vec2 h = normalize(sunVector.xz);
      float a = atan(dot(d.xz,vec2(-h.y,h.x)),dot(d.xz,h));
      float u = 0.5 + a*(0.245-0.0088*a*a);
      float v = 0.164 + 0.91*(asin(clamp(d.y,-1.,1.))-asin(sunVector.y));
      vec3 sky = texture2D(dawnMap,vec2(u,1.-clamp(v,0.005,0.995))).rgb;
      vec3 horizon = vec3(0.93,0.73,0.55);
      sky = mix(horizon,sky,smoothstep(-0.02,0.105,d.y));
      sky = mix(sky,vec3(0.16,0.29,0.45),smoothstep(0.7,1.15,v));
      float r = length(d-sunVector);
      sky += vec3(1.,0.62,0.26)*(0.35*exp(-r*5.)+0.7*exp(-r*21.));
      gl_FragColor = vec4(mix(vec3(1.,1.,0.91),sky,smoothstep(0.017,0.021,r)),1.);
    }`,
}

export const morningGLSL = `
  vec3 day = combineColor(litArgs_albedo, litArgs_sheen_specularity, litArgs_clearcoat_specularity) + litArgs_emission;
  float mist = 1. - exp(-0.0028 / gl_FragCoord.w);
  day = mix(day, vec3(0.75,0.54,0.41), mist);
  gl_FragColor.rgb = gammaCorrectOutput(toneMap(day));
`
