import { length, width } from '../simulation/field.ts'
import { enabled } from './exposure.ts'
import { declarations as shared } from './sky.ts'

export const declarations =
  shared +
  `
var<private> sunlight: f32 = 1.0;
uniform mist: f32;
var cloudLight: texture_2d<f32>;
var cloudLightSampler: sampler;
fn cloudUV(p: vec3f) -> vec2f {
  return 0.5 + (p.xz - p.y * uniform.sunVector.xz / uniform.sunVector.y) * vec2f(0.0078, 0.0039);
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
  let path = max(0.0, distanceToEye - 11.0);
  let low = exp(-max(world.y, 0.0) * 0.078);
  let facingSun = pow(sunward, 9.0);
  let valley = smoothstep(82.0, 230.0, path);
  let veil = 1.0 - exp(-path * (0.00151 + 0.00214 * low + 0.00127 * valley));
  var lightPath = 0.63;
  #if defined(LIGHT0CASTSHADOW) && defined(LIGHT0SHADOW_PCF)
  if (uniform.mist > 0.5 && path > 6.0 && sunward > 0.68) {
    let reach = min(94.0, path);
    let stride = (uniform.light0_shadowMatrix * vec4f(rayToPoint * reach * 0.1, 0.0)).xyz;
    let origin = (uniform.light0_shadowMatrix * vec4f(uniform.view_position + rayToPoint * 6.0, 1.0)).xyz;
    let cloudStart = cloudUV(uniform.view_position + rayToPoint * 6.0);
    let cloudStride = cloudUV(rayToPoint * reach * 0.1) - 0.5;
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
  var distanceColor = mix(vec3f(0.146, 0.211, 0.321), vec3f(0.283, 0.273, 0.285), facingSun);
  var pool = valley * (1.0 - smoothstep(11.0, 46.0, world.y));
  pool *= 0.52 + 0.72 * noiseAt(world.xz * 0.021);
  distanceColor += vec3f(0.37, 0.302, 0.211) * pool;
  color = mix(color, distanceColor, veil);
  let amber = vec3f(1.0, 0.549, 0.179);
  let forwardScatter = (0.14 * facingSun + 0.88 * pow(sunward, 29.0)) * smoothstep(2.0, 123.0, path);
  color += amber * forwardScatter * (0.055 + 0.945 * lightPath * lightPath);
  color += vec3f(0.002, 0.003, 0.006);
`
  : ''
