import {
  BLEND_NORMAL,
  type Entity,
  Mesh,
  SEMANTIC_ATTR12,
  SEMANTIC_POSITION,
  ShaderMaterial,
  TYPE_FLOAT32,
  VertexBuffer,
  VertexFormat,
} from 'playcanvas'
import type { RideView } from '../simulation/bangkok.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import type { Quality } from '../world/light.ts'
import { coverWGSL } from './canopies.ts'
import { instance } from './geometry.ts'
import { common, type Lights } from './light.ts'
import { ripples } from './ripples.ts'
import { streaks, thrown } from './spray.ts'
import { slots, Wake } from './wake.ts'

const drops =
  streaks +
  coverWGSL +
  `
uniform roof: f32;
uniform rainOrigin: vec3f;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  let volume = vec3f(32.0, 13.0, 28.0);
  let t = uniform.weather.x;
  let fall = vec3f(-1.12, -6.8 - seed.x * 3.4, 0.63);
  let p = uniform.rainOrigin + (fract((seed.xyz * volume + fall * t - uniform.rainOrigin) / volume) * volume) - volume * 0.5;
  let delta = p - uniform.view_position;
  let flow = fall + uniform.weather.y * vec3f(-sin(uniform.ridePose.z), 0.0, cos(uniform.ridePose.z));
  let d = length(delta);
  let q = fract(seed.y * 984.0);
  var power = mix(0.049, 0.36, q * q);
  power *= smoothstep(0.88, 2.38, d) * (1.0 - smoothstep(15.0, 25.0, d));
  power *= 1.0 - uniform.roof * (1.0 - smoothstep(4.5, 5.6, abs(p.x)));
  power *= 1.0 - viaductCover(-p.z) * (1.0 - smoothstep(12.2, 13.4, abs(p.x)));
  let lane = abs(p.x) - 9.56;
  let dz = p.z - 30.0 * floor((p.z + 15.0) / 30.0);
  let lit = 1.0 / (1.0 + 0.147 * (lane * lane + dz * dz + (p.y - 6.0) * (p.y - 6.0) * 0.37));
  var head = 1.0 - smoothstep(0.0, 2.0, abs(p.x - uniform.ridePose.x) - 0.24 * abs(p.z - uniform.ridePose.y));
  head *= smoothstep(1.7, 3.8, uniform.ridePose.y - p.z) * (1.0 - smoothstep(0.81, 2.2, p.y));
  var light = mix(vec3f(0.47, 0.629, 0.74), vec3f(1.0, 0.839, 0.73), lit);
  let local = glowAt(p);
  output.tint = vec4f(light * (0.47 + lit * 1.59 + head) + local * 3.6,
                      power * (0.71 + lit * 1.75 + head + dot(local,vec3f(0.36))));
  output.particle = corner.xy;
  output.position = streak(delta, flow * (0.00287 + 0.00442 * q), max(0.00127, 0.00062 * d));
  return output;
}`

const fragment =
  common +
  `
varying particle: vec2f;
varying tint: vec4f;
#ifdef MIST
  varying curl: vec2f;
#endif
#ifdef SCENE_DEPTHMAP_LINEAR
  #include "screenDepthPS"
#endif
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let r2 = dot(particle, particle);
  #ifdef MIST
    if (r2 >= 0.986) { discard; }
    let p = curl + particle * 0.111;
    let fold = noise2d(p * 4.14);
    let eddy = 0.16 + fold * 0.51 + noise2d(p * 9.62 + fold) * 0.81 + noise2d(p * 28.4 - fold) * 0.42;
    let envelope = exp(-3.8 * r2) * (1.0 - smoothstep(0.54, 0.986, r2));
    var power = envelope * eddy * eddy;
  #else
    if (max(abs(particle.x), abs(particle.y)) >= 1.0) { discard; }
    var power = (1.0 - smoothstep(0.08, 1.0, abs(particle.x))) * (1.0 - smoothstep(0.2, 1.0, abs(particle.y)));
  #endif
  #ifdef SCENE_DEPTHMAP_LINEAR
    let gap = getLinearScreenDepthFrag() - 1.0 / pcPosition.w;
    power *= smoothstep(0.0, 0.046, gap);
  #endif
  output.color = vec4f(displayLight(tint.rgb), power * tint.a);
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
  mist = false,
) {
  const random = stream(speedrunSeed, name)
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    seeds[4 * i] = random()
    seeds[4 * i + 1] = random()
    seeds[4 * i + 2] = random()
    seeds[4 * i + 3] = Math.max(0, (i % (slots + 16)) - 16)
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
      fragmentWGSL: mist ? `#define MIST\n${fragment}` : fragment,
    }),
  )
  mat.depthWrite = false
  mat.blendType = BLEND_NORMAL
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

export async function rain(
  lights: Lights,
  root: Entity,
  detail: number,
  camera: Entity,
  signal: AbortSignal,
) {
  const shower = particles(lights, root, detail, 'Monsoon streaks', 14500, drops)
  const spray = particles(lights, root, detail, 'Tyre spray', 27600, thrown)
  const mist = particles(lights, root, detail, 'Suspended spray', 7050, thrown, true)
  const rainOrigin = new Float32Array(3)
  shower.mat.setParameter('rainOrigin', rainOrigin)
  shower.mat.setParameter('roof', 0)
  const wake = new Wake()
  const { map, wiped } = wake.texture(lights)
  const waves = await ripples(lights.app, root, map, signal)
  for (const { mat } of [spray, mist]) {
    mat.setParameter('contacts', map)
    mat.setParameter('emissionTick', 0)
  }
  function update(run: RideView, q: Quality, roof: number) {
    const eye = camera.getPosition()
    const ahead = camera.forward
    rainOrigin[0] = eye.x + ahead.x * 9
    rainOrigin[1] = eye.y + ahead.y * 9
    rainOrigin[2] = eye.z + ahead.z * 9
    wake.upload(map, wiped, run)
    waves.update(run.s, run.ticks, q !== 'low')
    shower.mat.setParameter('roof', roof)
    shower.density(q === 'high' ? 1 : q === 'low' ? 0.38 : 0.66)
    spray.mat.setParameter('emissionTick', run.ticks)
    mist.mat.setParameter('emissionTick', run.ticks)
    // Keep an empty instance at rest to warm the first moving frame.
    spray.density(!run.ticks ? 0 : q === 'low' ? 0.32 : q === 'medium' ? 0.61 : 1)
    mist.density(!run.ticks ? 0 : q === 'low' ? 0.51 : 1)
  }
  return { update, wiped, waves, trace: (run: RideView) => wake.trace(run) }
}
