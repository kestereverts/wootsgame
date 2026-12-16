import {
  ADDRESS_CLAMP_TO_EDGE,
  type AppBase,
  FILTER_LINEAR,
  PIXELFORMAT_RG8,
  PIXELFORMAT_RGBA8,
  Texture,
} from 'playcanvas'
import { grid } from './daylight.ts'

export function volumes(app: AppBase, street: ArrayBuffer, seats: ArrayBuffer) {
  function atlas(name: string, width: number, height: number, channels: 2 | 4, bytes: ArrayBuffer) {
    if (bytes.byteLength !== width * height * channels) throw new Error(`Invalid ${name} volume`)
    const texture = new Texture(app.graphicsDevice, {
      name,
      width,
      height,
      format: channels === 2 ? PIXELFORMAT_RG8 : PIXELFORMAT_RGBA8,
      minFilter: FILTER_LINEAR,
      magFilter: FILTER_LINEAR,
      mipmaps: false,
      addressU: ADDRESS_CLAMP_TO_EDGE,
      addressV: ADDRESS_CLAMP_TO_EDGE,
      levels: [new Uint8Array(bytes)],
    })
    app.on('destroy', () => texture.destroy())
    return texture
  }
  return {
    street: atlas('Luxembourg skylight', grid.side, grid.side * grid.layers, 4, street),
    seats: atlas('317 diffusers', 16, 108 * 16, 2, seats),
  }
}

export const indirect = `
var streetLightMap: texture_2d<f32>;
var streetLightMapSampler: sampler;
fn streetLight(p: vec3f) -> vec4f {
  let cell = clamp((p.xz - vec2f(${grid.x}.0,${grid.z}.0))/${grid.step}.0, vec2f(0.0), vec2f(${grid.side - 1}.0));
  let level = clamp((p.y - (${grid.y}.0))/${grid.rise}.0,0.0,${grid.layers - 1}.0);
  var uv = (cell + 0.5)/${grid.side}.0;
  uv.y = (uv.y + floor(level))/${grid.layers}.0;
  return mix(textureSampleLevel(streetLightMap, streetLightMapSampler, uv, 0.0), textureSampleLevel(streetLightMap, streetLightMapSampler, uv + vec2f(0.0, 1.0/${grid.layers}.0), 0.0), fract(level));
}
fn addAmbient(n: vec3f) {
  var light = streetLight(vPositionW + n * 1.12);
  let sky = 0.5 + 0.5 * n.y;
  let fill = mix(vec3f(0.171, 0.119, 0.092), vec3f(0.362, 0.461, 0.629), sky);
  let bounced = max(0.0, light.g + 1.65 * dot(n.xz, light.ba - 128.0 / 255.0));
  dDiffuseLight += fill * (0.38 + 0.62 * light.r) + vec3f(0.028, 0.036, 0.048)
    +vec3f(0.254, 0.132, 0.052) * bounced * (0.74 - 0.19 * n.y);
}
`

export const cabin = `
var saloonMap: texture_2d<f32>;
var saloonMapSampler: sampler;
uniform frontSpace: mat4x4f;
uniform rearSpace: mat4x4f;
fn lightCabin(baseColor: vec3f, world: vec3f, normal: vec3f, pigment: vec3f) -> vec3f {
  var color = baseColor;
  var p = (uniform.frontSpace * vec4f(world, 1.0)).xyz;
  if (p.z > 0.0) { p = (uniform.rearSpace * vec4f(world, 1.0)).xyz; }
  if (abs(p.x) > 1.24 || p.z< -10.26 || p.z > 7.23 || p.y< -0.025 || p.y > 2.42) { return color; }
  let cell = clamp((p + vec3f(1.333333, 0.0, 10.45)) * 6.0 - 0.5, vec3f(0.0), vec3f(15.0, 15.0, 107.0));
  var uv = (cell.xz + 0.5) / vec2f(16.0, 108.0);
  uv.y = (uv.y + floor(cell.y)) / 16.0;
  var light = mix(textureSampleLevel(saloonMap, saloonMapSampler, uv, 0.0).rg, textureSampleLevel(saloonMap, saloonMapSampler, uv + vec2f(0.0, 1.0 / 16.0), 0.0).rg, fract(cell.y));
  let inside = (1.0 - smoothstep(1.14, 1.24, abs(p.x))) * smoothstep(-0.025, 0.0, p.y)
    *(1.0 - smoothstep(2.35, 2.42, p.y)) * smoothstep(-10.26, -10.13, p.z) * (1.0 - smoothstep(7.10, 7.23, p.z));
  let open = light.x;
  let ceiling = smoothstep(2.08, 2.39, p.y);
  let across = exp(-abs(abs(p.x) - 0.91) * 3.0);
  let warm = vec3f(1.0, 0.668, 0.367) * (light.y * (0.51 + 0.50 * normal.y) + ceiling * (0.079 + 0.42 * across));
  color = mix(color, color * (0.32 + 0.52 * open) + warm * (pigment + 0.039) * (0.35 + open), inside);
  return color;
}
`

export const shopLight = `
uniform shelter: vec3f;
uniform shelterAxis: vec2f;
fn shelterShadow(world: vec3f, normal: vec3f) -> f32 {
  let rel = world.xz - uniform.shelter.xz;
  if (dot(rel, rel) > 23.0 || abs(world.y - uniform.shelter.y) > 0.24 || normal.y < 0.85) { return 1.0; }
  let x = abs(dot(rel, vec2f(-uniform.shelterAxis.y, uniform.shelterAxis.x)));
  let z = -dot(rel, uniform.shelterAxis);
  let post = length(vec2f(min(abs(x - 0.92), abs(x - 2.84)), z + 0.61));
  let seat = length(max(vec2f(0.0), vec2f(x - 2.03, abs(z - 0.05) - 0.19)));
  return 1.0 - 0.61 * exp(-post * 6.4) - 0.49 * exp(-seat * 3.1);
}
fn windowLight(world: vec3f, normal: vec3f) -> vec3f {
  var p = world - uniform.bakery;
  if (abs(p.z) > 7.0 || abs(p.x) > 6.0 || p.y > 3.9 || p.y< -0.3) { return vec3f(0.0); }
  let row = abs(p.z);
  let bay = min(abs(row - 2.248), abs(row - 4.354));
  let delta = vec3f(1.446 - p.x, 2.46 - p.y, bay);
  let falloff = 1.0 / (0.65 + dot(delta, delta));
  let pool = 1.0 - smoothstep(0.42, 1.58, bay / (1.0 + 0.39 * abs(delta.y)));
  let inside = smoothstep(-0.44, 0.24, p.x);
  let fade = (1.0 - smoothstep(5.52, 6.99, row)) * (1.0 - smoothstep(3.0, 3.9, p.y));
  let spill = exp(-0.51 * abs(p.x)) * (1.0 - smoothstep(4.0, 6.0, abs(p.x)));
  var light = mix(spill * max(0.0, normal.x + normal.y * 0.74) * 0.62, falloff * (1.0 + max(0.0, normal.y)), inside);
  return vec3f(1.0, 0.452, 0.121) * light * fade * (0.41 + 1.23 * pool);
}
`
