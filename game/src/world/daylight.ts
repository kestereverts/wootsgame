import { lines } from '../shaders/filtering.ts'
import { painted } from '../shaders/numerics.ts'
import { length, width } from '../simulation/field.ts'
import { fieldAirWGSL } from './daylight.generated.ts'
import { enabled } from './exposure.ts'
import { declarations as shared } from './sky.ts'

export const cloudField = `
uniform cloudClock: f32;
var cloudLight: texture_2d<f32>;
var cloudLightSampler: sampler;
fn cloudStep(p: vec3f) -> vec2f {
  return (p.xz-p.y*uniform.sunVector.xz/uniform.sunVector.y)*vec2f(0.0078,0.0039);
}
fn cloudUV(p: vec3f) -> vec2f {
  return 0.5+cloudStep(p)-uniform.cloudClock*vec2f(0.0097,0.0025);
}
fn opening(p: vec3f) -> f32 {
  return textureSampleLevel(cloudLight, cloudLightSampler, cloudUV(p), 0.0).r;
}
`

export const ambient = enabled('indirect')
  ? `
fn addAmbient(n: vec3f) {
  let up = n.y * 0.5 + 0.5;
  let sky = vec3f(0.31, 0.41, 0.62) * up;
  let ground = vec3f(0.255, 0.205, 0.117) * (1.0 - up);
  dDiffuseLight += sky + ground + vec3f(0.044, 0.033, 0.026);
}
`
  : undefined

export const declarations =
  shared +
  fieldAirWGSL +
  painted +
  lines +
  cloudField +
  `
var<private> sunlight: f32 = 1.0;
uniform mist: f32;
`

const machineLight = `
var cropMap: texture_2d<f32>;
var cropMapSampler: sampler;
fn surroundings(p: vec2f, h: f32) -> vec3f {
  let edge = abs(p) - vec2f(${width / 2}.0,${length / 2}.0);
  let verge = smoothstep(-h, h, max(edge.x, edge.y));
  let harvested = textureSampleLevel(cropMap, cropMapSampler, clamp(p / vec2f(${width}.0,${length}.0) + 0.5, vec2f(0.0), vec2f(1.0)), log2(8.0 * h)).r;
  return mix(mix(vec3f(0.94, 0.49, 0.108), vec3f(0.245, 0.126, 0.061), harvested), vec3f(0.265, 0.306, 0.092), verge);
}
`
export const vehicleAmbient =
  machineLight +
  (enabled('indirect')
    ? `
fn addAmbient(n: vec3f) {
  let h = clamp(vPositionW.y, 0.0, 5.0);
  let reach = 0.68 + h * 0.78;
  let ground = surroundings(vPositionW.xz + n.xz * reach, reach);
  let up = clamp(0.49 + 0.51 * n.y, 0.0, 1.0);
  let sky = vec3f(0.52, 0.61, 0.8) * (0.88 + 0.12 * dot(n, uniform.sunVector));
  let occlusion = 0.65 + 0.35 * smoothstep(-0.05, 1.1, h);
  let bounce = ground * (1.0 - up) * (0.96 - 0.1 * h);
  dDiffuseLight += (sky * up + bounce + vec3f(0.086, 0.064, 0.046)) * occlusion;
}
`
    : 'fn addAmbient(n: vec3f) {dDiffuseLight+=uniform.light_globalAmbient;}')

// A single bounded directional PCF map is shared by the three views.
export const air = enabled('air')
  ? `
  let haze = fieldHaze(distanceToEye, world.y);
  let path = haze.x;
  var lightPath = 0.63;
  #if defined(LIGHT0CASTSHADOW) && defined(LIGHT0SHADOW_PCF)
  if (uniform.mist > 0.5 && path > 6.0 && sunward > 0.68) {
    let reach = min(94.0, path);
    let stride = (uniform.light0_shadowMatrix * vec4f(rayToPoint * reach * 0.1, 0.0)).xyz;
    let origin = (uniform.light0_shadowMatrix * vec4f(uniform.view_position + rayToPoint * 6.0, 1.0)).xyz;
    let cloudStart = cloudUV(uniform.view_position + rayToPoint * 6.0);
    let cloudStride = cloudStep(rayToPoint * reach * 0.1);
    var sum = 0.0;
    for (var i = 0;i < 10;i++) {
      let uvw = origin + stride * (f32(i) + 0.5);
      var visibility = textureSampleCompareLevel(light0_shadowMap, light0_shadowMapSampler, uvw.xy, uvw.z);
      let skyLight = textureSampleLevel(cloudLight, cloudLightSampler, cloudStart + cloudStride * (f32(i) + 0.5), 0.0).r;
      sum += visibility * (0.09 + 0.91 * skyLight);
    }
    lightPath = sum * 0.1;
  }
  #endif
  let folds = noiseAt(world.xz * 0.021 - uniform.cloudClock*vec2f(0.004,0.001));
  color = fieldAir(color, sunward, haze, world.y, folds, lightPath);
  if (path>26.0 && world.y<14.0) {
    let edge = smoothstep(25.0,66.0,path);
    let pool = smoothstep(0.34,0.76,folds)*(1.0-smoothstep(0.61,8.0,world.y));
    let bank = vec3f(0.35,0.399,0.425)+vec3f(0.87,0.48,0.15)*sunward*sunward*lightPath;
    color = mix(color,bank,0.24*pool*edge);
  }
`
  : ''
