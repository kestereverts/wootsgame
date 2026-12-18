import {
  BLEND_NORMAL,
  BLEND_PREMULTIPLIED,
  type Entity,
  Mesh,
  SEMANTIC_ATTR12,
  SEMANTIC_POSITION,
  ShaderMaterial,
  TYPE_FLOAT32,
  VertexBuffer,
  VertexFormat,
} from 'playcanvas'
import type { BusCamera } from '../city/cameras.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import type { Quality } from '../world/light.ts'
import { coverWGSL } from './canopies.ts'
import type { Kernel } from './compute.ts'
import { instance } from './geometry.ts'
import { common, type Lights, rainPattern } from './light.ts'
import { beamWGSL } from './projector.ts'
import { RainMotion } from './rain-motion.ts'
import { ripples } from './ripples.ts'
import { streaks, thrown } from './spray.ts'
import { slots, Wake } from './wake.ts'

const drops =
  streaks +
  rainPattern +
  beamWGSL +
  coverWGSL +
  `
uniform rainOrigin: vec2f;
uniform eyeVelocity: vec3f;
uniform eyeTurn: vec4f;
varying glints: vec4f;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.position = vec4f(2,2,2,1);
  let t = uniform.weather.x;
  let linked = seed.w < 0.0;
  let size = select(seed.w, 0.31+0.69*seed.x, linked);
  let diameter = 0.62 + 2.15 * size * size;
  var fall = vec3f(-0.93, 10.3 * exp(-0.6*diameter) - 9.65, 0.34);
  let far = !linked && fract(seed.x*79.17) > 0.77;
  let span = select(vec3f(26,12,28), vec3f(50,17,50), far);
  let eye = uniform.view_position;
  let origin = uniform.rainOrigin + select(0.0,1.6,far)*(uniform.rainOrigin-eye.xz);
  var p: vec3f;
  var fade: f32;
  if (linked) {
    let n = -seed.w-1.0;
    let base = floor(origin*2.35)-30.0;
    let grid = vec2f(n%60.0,floor(n/60.0));
    let cell = grid + 60.0*ceil((base-grid)/60.0);
    let hit = strike(cell,t,true);
    let landing = (cell+hit.xy+0.5)/2.35;
    let rim = max(abs(landing.x-origin.x),abs(landing.y-origin.y));
    if (rim >= 12.6) { return output; }
    let age = hit.z/hit.w;
    fade = 1.0-smoothstep(10.0,12.6,rim);
    if (age < 0.068) {
      let v = vec3f(seed.y-0.5, 0.55+seed.x*0.73, seed.z-0.5);
      p = vec3f(landing.x,0.008,landing.y) + age*(v-vec3f(0,7.0*age,0));
      fall = v-vec3f(0,14.0*age,0);
      fade *= 1.0-smoothstep(0.018,0.068,age);
    } else {
      p = vec3f(landing.x,0,landing.y) - fall*((1.0-hit.z)/hit.w);
      fade *= smoothstep(0.068,0.131,age);
    }
  } else {
    let centre = vec3f(origin.x, 0, origin.y);
    let offset = fract(seed.xyz + (fall*t-centre)/span) - vec3f(0.5,0,0.5);
    p = centre + offset*span;
    let edge = max(abs(offset.x),abs(offset.z));
    fade = (1.0-smoothstep(0.42,0.5,edge)) * (1.0-smoothstep(0.85,1.0,offset.y));
  }
  let delta = p - eye;
  let view = uniform.matrix_view3 * delta;
  let depth = -view.z;
  let py = abs(uniform.matrix_projection[1].y);
  let pad = depth*0.05 + 0.015;
  if (depth < 0.27 || fade <= 0.0 || (abs(view.x)-pad)*abs(uniform.matrix_projection[0].x) > depth*1.02 || (abs(view.y)-pad)*py > depth*1.02) { return output; }
  let d = length(delta);
  if (d <= 0.35 || d >= span.z) { return output; }
  let ray = delta/d;
  fade *= smoothstep(0.35,1.2,d)*(1.0-smoothstep(0.65,1.0,d/span.z));
  fade *= 1.0 - skytrainRoof(p.xz);
  fade *= 1.0 - viaductCover(-p.z) * (1.0 - smoothstep(12.2, 13.4, abs(p.x)));
  if (fade <= 0.0) { return output; }
  let pole = round(-p.z/30.0);
  let lampS = pole*30.0;
  let lamp = vec3f(select(-9.56,9.56,p.x>=0.0)-p.x,8.398-p.y,-lampS-p.z);
  let lampR2 = dot(lamp,lamp);
  let bridge = lampS >= 6120.0 && lampS < 6660.0;
  let lit = select((1.0-smoothstep(7.5,15.0,abs(lamp.z)))/(1.0+0.052*lampR2),0.0,bridge);
  let facing = max(0.0,dot(ray,lamp*inverseSqrt(max(0.01,lampR2))));
  let f2 = facing*facing;
  let warm = mix(vec3f(1,0.48,0.135),vec3f(0.24,0.71,1),2.0*fract(pole*0.5));
  let beam = headlight(p);
  let air = irradiance(p,2.0);
  fade *= air.w;
  let local = air.rgb;
  let rose = 0.5 + 0.5*sin(p.z*0.066+p.x*0.15);
  let sky = mix(vec3f(0.09,0.26,0.54),vec3f(0.56,0.116,0.275),rose);
  let cables = mix(vec3f(1,0.51,0.12),vec3f(0.08,0.78,1),smoothstep(6350.0,6503.0,-p.z));
  let light = sky*0.34 + warm*lit*(1.96 + 12.0*f2*f2) + select(vec3f(0),cables*0.49,bridge)
    + vec3f(0.47,0.75,1)*beam*1.35 + local*(0.52+1.25*abs(ray.z));
  let motion = uniform.matrix_view3 * (fall-uniform.eyeVelocity-cross(uniform.eyeTurn.xyz,delta));
  let slip = motion.xy + view.xy * (motion.z/depth);
  let slipLen = length(slip);
  let axis = select(vec2f(0.0,-1.0),slip/max(slipLen,0.0001),slipLen>0.0001);
  let pixel = depth * uniform.eyeTurn.w / py;
  let radius = diameter*0.00063;
  let blur = 0.0071*(1.0-smoothstep(0.4,4.2,d));
  let width = radius + blur + 1.02*pixel;
  let travel = min(depth*0.046,slipLen*mix(0.0118,0.0029,smoothstep(0.0,40.0,abs(uniform.weather.y))));
  let strip = vec2f(-axis.y,axis.x)*corner.x*width + axis*corner.y*(travel+width);
  output.position = uniform.matrix_projection*vec4f(view.xy+strip, view.z, 1);
  output.particle = corner.xy;
  let phase = fract(seed.z*49.7 + size*31.4);
  let stretch = travel/(width+travel);
  output.glints = vec4f(phase*1.04-0.60+facing*0.16, stretch*(0.71+1.62*facing), blur/width, 0.14+0.43*stretch);
  let gain = fade*sqrt(radius/width)*(0.24+0.72*size*size);
  output.tint = vec4f(light, gain);
  return output;
}`

const fragment =
  common +
  `
varying particle: vec2f;
varying tint: vec4f;
#ifdef RAIN
  varying glints: vec4f;
#endif
#ifdef MIST
  varying curl: vec2f;
#endif
#ifdef SCENE_DEPTHMAP_LINEAR
  #include "screenDepthPS"
#endif
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  #ifdef MIST
    let r2 = dot(particle, particle);
    if (r2 >= 0.986) { discard; }
    let p = curl + particle * 0.111;
    let fold = noise2d(p * 4.14);
    let eddy = 0.16 + fold * 0.51 + noise2d(p * 9.62 + fold) * 0.81 + noise2d(p * 28.4 - fold) * 0.42;
    let envelope = exp(-3.8 * r2) * (1.0 - smoothstep(0.54, 0.986, r2));
    var power = envelope * eddy * eddy;
  #elif defined(RAIN)
    let q = abs(particle);
    if (max(q.x,q.y) >= 1.0) { discard; }
    let core = exp2(-mix(6.5,4.1,glints.z)*q.x*q.x);
    let envelope = 1.0 - smoothstep(glints.w,1.0,q.y);
    let spike = (particle.y-glints.x) * mix(7.0,2.6,glints.z);
    let echo = (particle.y+glints.x*0.8-0.2)*5.0;
    let sparks = exp2(-spike*spike)+0.4*exp2(-echo*echo);
    var power = envelope * (core*(0.32+glints.y*sparks) + 0.11*(1.0-q.x));
  #else
    let q = abs(particle);
    if (max(q.x, q.y) >= 1.0) { discard; }
    var power = (1.0 - smoothstep(0.08, 1.0, q.x)) * (1.0 - smoothstep(0.2, 1.0, q.y));
  #endif
  #ifdef SCENE_DEPTHMAP_LINEAR
    let gap = getLinearScreenDepthFrag() - 1.0 / pcPosition.w;
    power *= smoothstep(0.0, 0.046, gap);
  #endif
  #ifdef RAIN
    let amount = power*tint.a;
    output.color = vec4f(displayLight(tint.rgb)*amount,min(0.12,amount*0.24));
  #else
    var opacity = power * tint.a;
    #ifdef MIST
      opacity *= 2.0 - opacity;
    #endif
    output.color = vec4f(displayLight(tint.rgb), opacity);
  #endif
  return output;
}
`
function particles(
  lights: Lights,
  root: Entity,
  layer: number,
  name: string,
  count: number,
  vertexWGSL: string,
  kind: 'rain' | 'spray' | 'mist',
) {
  const mist = kind === 'mist'
  const random = stream(speedrunSeed, name)
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    seeds[4 * i] = random()
    seeds[4 * i + 1] = random()
    seeds[4 * i + 2] = random()
    // A coprime stride spreads the 60 × 60 impact cells across every preset.
    if (kind === 'rain')
      seeds[4 * i + 3] = i % 4 === 0 && i < 14400 ? -1 - (((i / 4) * 1289) % 3600) : random()
    else seeds[4 * i + 3] = Math.max(0, (i % (slots + 16)) - 16)
  }
  const device = lights.app.graphicsDevice
  const mesh = new Mesh(device)
  mesh.setPositions(mist ? [0, 2, 0, -1.7320508, -1, 0, 1.7320508, -1, 0] : [-1, -1, 0, 3, -1, 0, -1, 3, 0])
  mesh.setIndices([0, 1, 2])
  mesh.update()
  const mat = lights.bind(
    new ShaderMaterial({
      uniqueName: name,
      attributes: { corner: SEMANTIC_POSITION, seed: SEMANTIC_ATTR12 },
      vertexWGSL: mist ? `#define MIST\n${vertexWGSL}` : vertexWGSL,
      fragmentWGSL: mist
        ? `#define MIST\n${fragment}`
        : kind === 'rain'
          ? `#define RAIN\n${fragment}`
          : fragment,
    }),
  )
  mat.depthWrite = false
  mat.blendType = kind === 'rain' ? BLEND_PREMULTIPLIED : BLEND_NORMAL
  mat.update()
  const node = instance(root, name, mesh, mat, layer)
  const item = node.render?.meshInstances[0]
  if (!item) throw new Error('Empty water mesh')
  const format = new VertexFormat(device, [{ semantic: SEMANTIC_ATTR12, components: 4, type: TYPE_FLOAT32 }])
  const buffer = new VertexBuffer(device, format, count, { data: seeds })
  item.setInstancing(buffer)
  lights.app.on('destroy', () => buffer.destroy())
  const group = item
  function density(multiplier: number) {
    group.instancingCount = Math.max(1, Math.floor(count * multiplier))
  }
  return { mat, density }
}

export async function rain(lights: Lights, root: Entity, detail: number, camera: Entity, kernel: Kernel) {
  const shower = particles(lights, root, detail, 'Monsoon streaks', 14500, drops, 'rain')
  const spray = particles(lights, root, detail, 'Tyre spray', 27600, thrown, 'spray')
  // Halve the overlapping wisps. Each now uses the combined opacity of
  // two layers, 1 - (1 - a)², after the soft depth fade.
  const mist = particles(lights, root, detail, 'Suspended spray', 3525, thrown, 'mist')
  const motion = new RainMotion()
  shower.mat.setParameter('eyeVelocity', motion.velocity)
  shower.mat.setParameter('eyeTurn', motion.turn)
  const rainOrigin = new Float32Array(2)
  shower.mat.setParameter('rainOrigin', rainOrigin)
  const wake = new Wake()
  const { map, wiped } = wake.texture(lights)
  const waves = await ripples(lights.app, root, map, kernel)
  for (const { mat } of [spray, mist]) {
    mat.setParameter('contacts', map)
    mat.setParameter('emissionTick', 0)
  }
  function update(run: RideView, q: Quality, mode: BusCamera, time: number, scale: number) {
    const eye = camera.getPosition()
    motion.sample(
      eye,
      camera.getRotation(),
      mode,
      time,
      run.bike.heading,
      run.bike.speed,
      lights.app.graphicsDevice.height * scale,
    )
    const ahead = camera.forward
    rainOrigin[0] = eye.x + ahead.x * 9
    rainOrigin[1] = eye.z + ahead.z * 9
    wake.upload(map, wiped, run)
    waves.update(run.s, run.ticks, q !== 'low')
    shower.density(q === 'high' ? 1 : q === 'low' ? 0.38 : 0.66)
    spray.mat.setParameter('emissionTick', run.ticks)
    mist.mat.setParameter('emissionTick', run.ticks)
    // Keep an empty instance at rest to warm the first moving frame.
    spray.density(!run.ticks ? 0 : q === 'low' ? 0.32 : q === 'medium' ? 0.61 : 1)
    mist.density(!run.ticks ? 0 : q === 'low' ? 0.51 : 1)
  }
  return { update, wiped, waves, trace: (run: RideView) => wake.trace(run) }
}
