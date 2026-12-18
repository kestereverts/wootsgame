import { ADDRESS_CLAMP_TO_EDGE, type AppBase, FILTER_LINEAR, PIXELFORMAT_RGBA8, Texture } from 'playcanvas'
import { doorZ, frontDoor, rearDoor } from '../simulation/passengers.ts'
import { grid, levels } from './daylight.ts'

export function volumes(app: AppBase, street: ArrayBuffer, seats: ArrayBuffer) {
  function atlas(name: string, width: number, height: number, bytes: ArrayBuffer) {
    if (bytes.byteLength !== width * height * 4) throw new Error(`Invalid ${name} volume`)
    const texture = new Texture(app.graphicsDevice, {
      name,
      width,
      height,
      format: PIXELFORMAT_RGBA8,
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
    street: atlas('Luxembourg skylight', grid.side, grid.side * grid.layers * 2, street),
    seats: atlas('317 diffusers', 16, 108 * 16, seats),
  }
}

// Summing each interval's clamped fraction gives the continuous index for uneven heights.
const layer = levels
  .slice(1)
  .map((top, i) => {
    const bottom = levels[i] ?? 0
    return `clamp((height - (${bottom.toFixed(2)})) / ${(top - bottom).toFixed(2)}, 0.0, 1.0)`
  })
  .join(' + ')

export const indirect = `
var streetLightMap: texture_2d<f32>;
var streetLightMapSampler: sampler;
fn streetPair(uv: vec2f, t: f32) -> vec4f {
  let stride = vec2f(0.0, 0.5/${grid.layers}.0);
  return mix(textureSampleLevel(streetLightMap,streetLightMapSampler,uv,0.0),
    textureSampleLevel(streetLightMap,streetLightMapSampler,uv+stride,0.0), t);
}
fn streetLight(p: vec3f, n: vec3f) -> vec3f {
  let cell = clamp((p.xz - vec2f(${grid.x}.0,${grid.z}.0))/${grid.step}.0, vec2f(0.0), vec2f(${grid.side - 1}.0));
  let base = (cell+0.5)/vec2f(${grid.side}.0,${grid.side * grid.layers * 2}.0);
  let compass = vec2f(0.0,0.5);
  let height = p.y + 2.0 - 21.25 * textureSampleLevel(streetLightMap,streetLightMapSampler,base+compass,0.0).b;
  let level = ${layer};
  let lower = min(floor(level), ${grid.layers - 2}.0);
  let uv = base + vec2f(0.0, lower * (0.5 / ${grid.layers}.0));
  let t = level - lower;
  let light = streetPair(uv,t);
  let moment = streetPair(uv + compass,t).rg - 128.0/255.0;
  let energy = dot(light.gba,vec3f(0.3,0.6,0.1));
  let facing = clamp(1.0 + 1.76 * dot(n.xz,moment) / max(energy,0.018),0.17,1.88);
  let fill = mix(vec3f(0.171,0.119,0.092),vec3f(0.362,0.461,0.629),0.5+0.5*n.y);
  let bounce = light.gba * vec3f(0.52,0.36,0.214) * facing * (0.82 - 0.18*n.y);
  return fill * (0.36 + 0.64*light.r) + vec3f(0.028,0.036,0.048) + bounce;
}
`

export const cabin = `
uniform doorOpening: vec2f;
var saloonMap: texture_2d<f32>;
var saloonMapSampler: sampler;
uniform frontSpace: mat4x4f;
uniform rearSpace: mat4x4f;
fn lightCabin(baseColor: vec3f, world: vec3f, normal: vec3f, pigment: vec3f) -> vec3f {
  var color = baseColor;
  let head = (uniform.frontSpace * vec4f(world,1.0)).xyz;
  let blend = smoothstep(-0.49,0.49,head.z);
  let p = mix(head,(uniform.rearSpace * vec4f(world,1.0)).xyz,blend);
  let axis = mix(vec3f(uniform.frontSpace[0].x,uniform.frontSpace[1].x,uniform.frontSpace[2].x),
                 vec3f(uniform.rearSpace[0].x,uniform.rearSpace[1].x,uniform.rearSpace[2].x),blend);
  if (abs(p.x) > 1.24 || p.z< -10.26 || p.z > 7.23 || p.y< -0.025 || p.y > 2.42) { return color; }
  let cell = clamp((p + vec3f(1.333333, 0.0, 10.45)) * 6.0 - 0.5, vec3f(0.0), vec3f(15.0, 15.0, 107.0));
  var uv = (cell.xz + 0.5) / vec2f(16.0, 108.0);
  uv.y = (uv.y + floor(cell.y)) / 16.0;
  let light = mix(textureSampleLevel(saloonMap,saloonMapSampler,uv,0.0),textureSampleLevel(saloonMap,saloonMapSampler,uv+vec2f(0.0,1.0/16.0),0.0),fract(cell.y));
  let inside = (1.0 - smoothstep(1.14, 1.24, abs(p.x))) * smoothstep(-0.025, 0.0, p.y)
    *(1.0 - smoothstep(2.35, 2.42, p.y)) * smoothstep(-10.26, -10.13, p.z) * (1.0 - smoothstep(7.10, 7.23, p.z));
  let open = light.x;
  let ceiling = smoothstep(2.08, 2.39, p.y);
  let across = exp(-abs(abs(p.x) - 0.91) * 3.0);
  let warm = vec3f(1.0, 0.668, 0.367) * (light.y * (0.51 + 0.50 * normal.y) + ceiling * (0.079 + 0.42 * across));
  let doorDistance = abs(p.z - vec2f(${-doorZ(frontDoor)}.0,${-doorZ(rearDoor)}.0));
  let portal = dot(uniform.doorOpening,1.0-smoothstep(vec2f(0.38),vec2f(1.35),doorDistance))
             * smoothstep(-0.85,1.22,p.x) * (1.0-smoothstep(1.57,2.13,p.y));
  let side = clamp(dot(axis,normal),-1.0,1.0);
  let sky = 0.5 + 0.5*normal.y;
  let centre = world - axis * p.x;
  let left = streetLight(centre - axis * 1.71, normal);
  let right = streetLight(centre + axis * 1.71, normal);
  let window = (light.b*left*(1.0-0.73*side)+light.a*right*(1.0+0.73*side)) * (0.127 + sky*0.19);
  let day = (window+right*portal*(0.78+0.26*side))*open;
  let shade = color * (0.29+0.38*open) + warm * (pigment+0.039) * (0.35+open);
  color = mix(color,shade+day*(pigment+0.031),inside);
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
