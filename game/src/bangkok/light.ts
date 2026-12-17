import {
  type AppBase,
  CULLFACE_NONE,
  Entity,
  SEMANTIC_POSITION,
  ShaderMaterial,
  type Texture,
} from 'playcanvas'
import type { RideView } from '../simulation/bangkok.ts'
import { hz } from '../simulation/harvest.ts'
import { output } from '../world/exposure.ts'
import { projection } from '../world/projection.ts'
import { coverWGSL } from './canopies.ts'
import { clusters, gridWGSL, volumeWGSL } from './clusters.ts'
import type { Kernel } from './compute.ts'
import { elevated } from './guideway.ts'
import { practicals } from './practicals.ts'
import { beamWGSL, projector } from './projector.ts'
import type { reflections } from './reflections.ts'

export type Maps = {
  sky: Texture
  asphalt: Texture
  normal: Texture
  fracture: Texture
  aggregate: Texture
  aggregateNormal: Texture
  height: Texture
  cement: Texture
  cementNormal: Texture
  plaster: Texture
  leatherNormal: Texture
  leatherRoughness: Texture
  shops: Texture
  flats: Texture
  posters: Texture
  signs: Texture
}
// The perspective player's MSAA frame needs a depth prepass for fog and AO.
// The custom vertex programs (including spinning wheels) must run in both passes.
export function withDepth(fragment: string, coverage = '') {
  return `
#ifdef HEADLAMP_PASS
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let d = 4.0 / pcPosition.w;
  output.color = vec4f(floor(d) / 255.0, fract(d), 0.0, 1.0);
  return output;
}
#elif defined(PREPASS_PASS)
#include "floatAsUintPS"
${coverage}
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  ${coverage ? 'cutout();' : ''}
  output.color = float2vec4(1.0 / pcPosition.w);
  return output;
}
#else
${fragment}
#endif
`
}

export const rainPattern = `
fn hash(p: vec2f) -> f32 {
  var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
uniform railRoof: vec3f;
fn skytrainRoof(road: vec2f) -> f32 {
  let s = -road.y;
  let bend = max(0.0, max(uniform.railRoof.x-s,s-uniform.railRoof.y));
  let track = 1.0-smoothstep(4.36,5.46,abs(road.x-0.0061*bend*bend));
  let station = 1.0-smoothstep(47.0,51.0,abs(s-uniform.railRoof.z));
  return max(track,station*(1.0-smoothstep(11.0,12.4,abs(road.x))));
}
fn strike(cell: vec2f, t: f32, incoming: bool) -> vec4f {
  let phase = hash(cell);
  let rate = 1.53 + 0.8*phase;
  let clock = t*rate + phase;
  let next = incoming && fract(clock) > 0.068*rate;
  let cycle = floor(clock) + select(0.0,1.0,next);
  let offset = fract(vec2f(phase, hash(cell+73.0)) + cycle*vec2f(0.75488,0.56984));
  return vec4f(0.39*(offset-0.5),fract(clock),rate);
}
`

export const common =
  rainPattern +
  output +
  coverWGSL +
  beamWGSL +
  gridWGSL +
  volumeWGSL +
  practicals +
  `
uniform view_position: vec3f;
uniform ridePose: vec4f;
uniform weather: vec4f;
var monsoon: texture_2d<f32>;
var monsoonSampler: sampler;
const ice: vec3f = vec3f(0.098, 0.638, 0.89);
const orchid: vec3f = vec3f(0.952, 0.053, 0.27);
const amber: vec3f = vec3f(1.0, 0.417, 0.12);
const midnight: vec3f = vec3f(0.004, 0.01, 0.024);
fn noise2d(p: vec2f) -> f32 {
  let a = floor(p);
  var f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(a), hash(a + vec2f(1.0, 0.0)), f.x), mix(hash(a + vec2f(0.0, 1.0)), hash(a + 1.0), f.x), f.y);
}
fn sky(d: vec3f) -> vec3f {
  let u = atan2(d.x, -d.z) * 0.15915494 + 0.57;
  let v = clamp(0.957 - 1.11 * asin(clamp(d.y, -1.0, 1.0)), 0.015, 0.993);
  var c = textureSampleLevel(monsoon, monsoonSampler, vec2f(u, v), 0.0).rgb;
  c = c * c * vec3f(0.335, 0.339, 0.396);
  return mix(c, midnight, smoothstep(0.86, 1.0, d.y));
}
fn haze(c: vec3f, p: vec3f, distanceToEye: f32) -> vec3f {
  let air = 1.0 - exp2(-max(0.0, distanceToEye - 3.0) * (0.0079 - 0.0043 * smoothstep(12.0, 97.0, p.y)));
  let low = 1.0 - smoothstep(0.2, 15.0, p.y);
  let veil = exp2(-distanceToEye * 0.012);
  let red = smoothstep(4610.0, 4820.0, -p.z) * (1.0 - smoothstep(5740.0, 6050.0, -p.z));
  let gold = viaductCover(-p.z);
  var fog = mix(vec3f(0.021, 0.048, 0.077), vec3f(0.019, 0.032, 0.056), smoothstep(10.0, 62.0, p.y));
  fog += low * (0.67 + 0.33 * sin(p.z * 0.039 + p.x * 0.082)) * mix(vec3f(0.014, 0.019, 0.023), vec3f(0.067, 0.009, 0.005), red);
  fog = mix(fog, vec3f(0.085, 0.044, 0.026), gold);
  var scatter = vec3f(0);
  if (uniform.view_position.y > 0.0 && distanceToEye > 0.5 && min(uniform.view_position.y, p.y) < 5.1) {
    let count = min(distanceToEye,26.0);
    let march = (p-uniform.view_position) * (count / (3.0*distanceToEye));
#ifdef LOW_LIGHTING
    scatter = 3.0 * glowAt(uniform.view_position + march * 1.5);
#else
    for (var i = 0; i<3; i++) {
      scatter += glowAt(uniform.view_position + march*(0.5+f32(i)));
    }
#endif
    scatter *= 0.0018*count;
  }
  return scatter + mix(max(c, vec3f(0)), fog, air) + vec3f(0.012, 0.021, 0.022) * low * (1.0 - veil) * veil;
}
fn centre(x: f32, period: f32) -> f32 {
  return x - period * floor(x / period + 0.5);
}
fn neon(p: vec3f) -> vec3f {
  let k = sin(p.z * 0.066 + sin(p.z * 0.117) * 1.3 + p.x * 0.15);
  let old = smoothstep(4650.0, 4920.0, -p.z) * (1.0 - smoothstep(5770.0, 6160.0, -p.z));
  let sign = mix(orchid, ice, smoothstep(-0.4, 0.4, k));
  let fashion = smoothstep(3550.0, 3820.0, -p.z) * (1.0 - smoothstep(4320.0, 4540.0, -p.z));
  var tone = mix(sign, mix(amber, orchid, 0.34 + 0.21 * k), old);
  tone = mix(tone, mix(vec3f(0.29, 0.094, 1.0), orchid, 0.5 + 0.31 * k), fashion);
  return mix(tone, vec3f(1.0, 0.303, 0.086), viaductCover(-p.z));
}
fn overhead(p: vec3f) -> vec3f {
  let pole = floor(-p.z / 30.0 + 0.5);
  var lamp = mix(vec3f(1.0, 0.62, 0.327), vec3f(0.544, 0.821, 1.0), 2.0 * fract(pole * 0.5));
  lamp = mix(lamp, vec3f(1.0, 0.537, 0.231), viaductCover(-p.z));
  if (-p.z > 6120.0 && -p.z < 6660.0) { lamp = vec3f(0.56, 0.709, 1.0); }
  return lamp;
}
fn toLamp(p: vec3f) -> vec3f {
  let under = viaductCover(-p.z);
  var z = centre(p.z, 30.0);
  if (under > 0.5) { z = centre(p.z + (select(2890.0, 2530.0, -p.z < 2840.0)), 8.0); }
  let x = select(9.56, (select(11.47, 2.33, abs(p.x) < 6.9)), under > 0.5);
  return vec3f(sign(p.x) * x - p.x, 8.41 - under * 0.81 - p.y, -z);
}
fn pools(p: vec3f, n: vec3f, rail: vec4f) -> vec3f {
  let l = toLamp(p);
  let r2 = dot(l, l);
  let dir = l * inverseSqrt(max(0.01, r2));
  let shape = smoothstep(-0.09, 0.92, dir.y);
  let level = (0.045 + max(0.0, dot(n, dir)) * shape) * (0.065 + 64.0 / (13.0 + r2));
  let shelter = viaductCover(-p.z);
  let fringe = 1.0 - smoothstep(5.0, 18.0, abs(l.z));
  let key = overhead(p) * level * fringe;
#ifdef LOW_LIGHTING
  let fill = vec3f(0.10, 0.12, 0.17) + bridgeTint(-p.z) * 0.38;
  return key + fill * (0.8 + 0.4 * n.y) + glowAt(p) * (0.45 + 0.27 * n.y);
#else
  let spill = vec3f(sign(p.x) * 16.42 - p.x, 4.2 - p.y, -centre(p.z + 1.0, 12.0));
  let side = 0.33 * vec3f(1.0, 0.615, 0.376) + neon(p) * (0.34 + 0.22 * cos(p.z * 0.54));
  let wrap = 0.24 + 0.76 * max(0.0, dot(n, normalize(spill)));
  var bounce = side * wrap / (1.0 + 0.059 * dot(spill, spill));
  let zone = 1.0 - smoothstep(14.0, 21.0, abs(centre(-p.z - 150.0, 300.0)));
  bounce *= mix(0.12, 1.0, 1.0 - zone);
  if (-p.z > 6180.0 && -p.z < 6660.0) { bounce = vec3f(0.038, 0.055, 0.107) * wrap; }
  let skyFill = mix(vec3f(0.085, 0.139, 0.209), vec3f(0.078, 0.045, 0.023), shelter);
  let indirect = mix(vec3f(0.031, 0.029, 0.037), skyFill, 0.45 + 0.44 * n.y);
  return key + bounce * (1.0 - 0.86 * shelter) + indirect + practicalLight(p, n, shelter, rail);
#endif
}
`

export async function lights(
  app: AppBase,
  root: Entity,
  kernel: Kernel,
  maps: Maps,
  street: ReturnType<typeof reflections>,
  low: boolean,
) {
  const pose = new Float32Array(4),
    weather = new Float32Array(4)
  const roof = new Float32Array(3)
  const materials: ShaderMaterial[] = []
  const field = await clusters(app, root, kernel)
  const beam = projector(app)
  function bind(mat: ShaderMaterial) {
    field.bind(mat)
    beam.bind(mat)
    mat.setParameter('railRoof', roof)
    mat.setParameter('ridePose', pose)
    mat.setParameter('weather', weather)
    mat.setParameter('monsoon', maps.sky)
    mat.cull = CULLFACE_NONE
    mat.setDefine('LOW_LIGHTING', low)
    mat.update()
    materials.push(mat)
    return mat
  }
  app.on('destroy', () => {
    for (const mat of materials) mat.destroy()
  })
  function update(run: RideView, time: number, simple: boolean) {
    if (low !== simple) {
      low = simple
      for (const mat of materials) {
        mat.setDefine('LOW_LIGHTING', low)
        mat.update()
      }
    }
    field.update(run)
    roof.fill(10000)
    for (const line of elevated) {
      if (run.s < line.start || run.s > line.end) continue
      roof[0] = line.start + 115
      roof[1] = line.end - 115
      roof[2] = line.station
    }
    pose[0] = run.x
    pose[1] = -run.s
    pose[2] = run.bike.heading
    pose[3] = run.bike.pitch
    weather[0] = time
    weather[1] = run.bike.speed
    weather[2] = Number(run.bike.braking)
    weather[3] = run.ticks / hz
  }
  return { bind, update, app, maps, street, beam, shops: field.shops, track: field.track }
}
export type Lights = Awaited<ReturnType<typeof lights>>

export function backdrop(light: Lights, root: Entity) {
  const mat = light.bind(
    new ShaderMaterial({
      uniqueName: 'Chao Phraya night sky',
      attributes: { aPosition: SEMANTIC_POSITION },
      vertexWGSL: `
      attribute aPosition: vec3f;
${projection}
      varying ray: vec3f;
      @vertex
      fn vertexMain(input: VertexInput) -> VertexOutput {
        var output: VertexOutput;
        output.ray = aPosition;
        let p = projectRelative(aPosition);
        output.position = p.xyww;
        return output;
      }`,
      fragmentWGSL:
        common +
        `
      varying ray: vec3f;
      @fragment
      fn fragmentMain(input: FragmentInput) -> FragmentOutput {
        var output: FragmentOutput;
        let dir = normalize(ray);
        var color = sky(dir);
        let horizon = 1.0 - smoothstep(-0.03, 0.22, dir.y);
        color += vec3f(0.016, 0.029, 0.045) * horizon;
        output.color = vec4f(displayLight(color), 1.0);
        return output;
      }`,
    }),
  )
  mat.depthWrite = false
  const sky = new Entity('Gulf storm')
  sky.addComponent('render', { type: 'sphere', material: mat, castShadows: false })
  if (sky.render) for (const m of sky.render.meshInstances) m.cull = false
  root.addChild(sky)
}
