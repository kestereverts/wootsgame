import { type AppBase, type CameraFrame, CameraFrameEffect, COMPOSESLOT_SCENE } from 'playcanvas'
import type { RideView } from '../simulation/bangkok.ts'
import { shelter } from '../simulation/water.ts'

const wgsl = `
uniform visorWater: vec4f;
uniform visorOffset: vec2f;
uniform visorUp: f32;
fn beadSeed(cell: vec2f) -> vec3f {
  var p = fract(cell.xyx * vec3f(0.11369, 0.13787, 0.12813));
  p += dot(p, p.yzx + 19.19);
  return fract((p.xxy + p.yxx) * p.zyx);
}
fn wetLens(p: vec2f, clock: f32, speed: f32) -> vec4f {
  let id = floor(p);
  let seed = beadSeed(id);
  let t = clock * (0.69 + 0.36 * seed.z) + seed.x;
  let rand = beadSeed(id + floor(t) * 5.84);
  let age = fract(t);
  let slip = smoothstep(0.22, 0.96, age);
  let trail = vec2f(sign(p.x) * speed * 0.377 + uniform.visorWater.z * 0.183, mix(-0.42, 0.29, speed)) - vec2f(0.0, 0.034);
  let q = fract(p) - 0.5 - (rand.xy - 0.5) * 0.394 - trail * (slip - 0.34);
  let radius = (0.038 + 0.094 * rand.z * rand.z);
  var normal = q / radius;
  normal.x *= 0.76 + 0.56 * seed.y;
  normal.y *= 1.0 - 0.24 * rand.x;
  normal += vec2f(0.09, 0.127) * sin(normal.yx * 3.1 + 3.0 * seed.z);
  normal -= trail * dot(trail, normal) * smoothstep(0.21, 0.89, age) * 1.23;
  let r = length(normal);
  let life = smoothstep(0.0, 0.054, age) * (1.0 - smoothstep(0.56, 0.98, age));
  let mask = (1.0 - smoothstep(0.47, 1.26, r)) * life * step(0.553, seed.y);
  let shine = pow(max(0.0, dot(normal, vec2f(0.383, 0.74))), 2.0) * smoothstep(0.13, 0.74, r);
  return vec4f(mask * normal, mask, shine * mask);
}
fn applyVisor(inputColor: vec4f, uv: vec2f) -> vec4f {
  var scene = inputColor;
  if (uniform.visorWater.w < 0.001) { return scene; }
  let aspect = uniform.sceneTextureSize.x / uniform.sceneTextureSize.y;
  // Gravity acts in up-positive lens space. UVs start at the top on WebGPU and at the bottom on WebGL2.
  let p = vec2f((uv.x - 0.5) * aspect, (uv.y - 0.5) * uniform.visorUp) - uniform.visorOffset;
  let periphery = smoothstep(0.138, 0.52, length(p * vec2f(0.781, 1.23)));
  if (periphery < 0.01) { return scene; }
  let speed = uniform.visorWater.y;
  var drop = wetLens(p * 12.7 + vec2f(0.0, 0.319), uniform.visorWater.x, speed);
  drop += wetLens(p * 34.8 + vec2f(0.121, 0.216), uniform.visorWater.x * 0.67 + 13.0, speed) * 0.65;
  let strength = periphery * uniform.visorWater.w;
  let shift = drop.xy * vec2f(0.024 / aspect, 0.027 * uniform.visorUp);
  let crown = min(1.0, drop.z);
  if (crown > 0.006) {
    let sampleUv = uv + shift;
    let spread = uniform.sceneTextureSize.zw * vec2f(2.0, -2.0);
    var refracted = textureSampleLevel(sceneTexture, sceneTextureSampler, sampleUv, 0.0).rgb * 0.51;
    refracted += textureSampleLevel(sceneTexture, sceneTextureSampler, sampleUv + spread, 0.0).rgb * 0.29;
    refracted += textureSampleLevel(sceneTexture, sceneTextureSampler, sampleUv - spread, 0.0).rgb * 0.2;
    let glint = min(refracted + vec3f(0.11, 0.154, 0.212), vec3f(1.74)) * drop.w;
    scene = vec4f(mix(scene.rgb, refracted * 0.91, crown * strength * 0.78) + glint * 0.68 * strength, scene.w);
  }
  let shade = dot(p, p) * 0.117;
  scene = vec4f(scene.rgb * (max(0.779, 1.0 - shade)), scene.w);
  return scene;
}`

export function addVisor(frame: CameraFrame) {
  const mask = new CameraFrameEffect(frame.device, 'visor', { slot: COMPOSESLOT_SCENE, wgsl })
  mask.enabled = false
  mask.setUniform('visorUp', frame.device.isWebGPU ? -1 : 1)
  frame.addEffect(mask)
  return mask
}

export function visor(app: AppBase, frame: CameraFrame | null, offset: Float32Array) {
  const water = new Float32Array(4)
  if (frame) {
    const mask = addVisor(frame)
    mask.setUniform('visorWater', water)
    mask.setUniform('visorOffset', offset)
    app.on('destroy', () => mask.destroy())
  }
  return (run: RideView, inside: boolean, seconds: number) => {
    water[0] = seconds * 0.691 + run.s * 0.032
    water[1] = Math.min(1, run.bike.speed / 37)
    water[2] = run.bike.lean
    water[3] = inside ? 1 - 0.91 * shelter(run.s) : 0
  }
}
