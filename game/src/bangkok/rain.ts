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
import { coverGLSL } from './canopies.ts'
import { instance } from './geometry.ts'
import { common, type Lights } from './light.ts'
import { streaks, thrown } from './spray.ts'
import { slots, Wake } from './wake.ts'

const drops =
  streaks +
  coverGLSL +
  `
uniform float roof;
uniform vec3 rainOrigin;
void main(){
  vec3 volume=vec3(32.,13.,28.);
  float t=weather.x;
  vec3 fall=vec3(-1.12,-6.8-seed.x*3.4,.63);
  vec3 p=rainOrigin+mod(seed.xyz*volume+fall*t-rainOrigin,volume)-volume*.5;
  vec3 delta=p-view_position;
  vec3 flow=fall+weather.y*vec3(-sin(ridePose.z),0.,cos(ridePose.z));
  float d=length(delta);
  float q=fract(seed.y*984.);
  float power=mix(.049,.36,q*q);
  power*=smoothstep(.88,2.38,d)*(1.-smoothstep(15.,25.,d));
  power*=1.-roof*(1.-smoothstep(4.5,5.6,abs(p.x)));
  power*=1.-viaductCover(-p.z)*(1.-smoothstep(12.2,13.4,abs(p.x)));
  float lane=abs(p.x)-9.56;
  float dz=mod(p.z+15.,30.)-15.;
  float lit=1./(1.+.147*(lane*lane+dz*dz+(p.y-6.)*(p.y-6.)*.37));
  float head=1.-smoothstep(.0,2.,abs(p.x-ridePose.x)-.24*abs(p.z-ridePose.y));
  head*=smoothstep(1.7,3.8,ridePose.y-p.z)*(1.-smoothstep(.81,2.2,p.y));
  vec3 light=mix(vec3(.47,.629,.74),vec3(1.,.839,.73),lit);
  tint=vec4(light*(.47+lit*1.59+head),power*(.71+lit*1.75+head));
  streak(delta,flow*(.00287+.00442*q),max(.00127,.00062*d));
}`

const fragment =
  common +
  `
varying vec2 particle;
varying vec4 tint;
#ifdef MIST
  varying vec2 curl;
#endif
#ifdef SCENE_DEPTHMAP_LINEAR
  #include "screenDepthPS"
#endif
void main(){
  float r2=dot(particle,particle);
  #ifdef MIST
    if(r2>=.986)discard;
    vec2 p=curl+particle*.111;
    float fold=noise2d(p*4.14);
    float eddy=.16+fold*.51+noise2d(p*9.62+fold)*.81+noise2d(p*28.4-fold)*.42;
    float envelope=exp(-3.8*r2)*(1.-smoothstep(.54,.986,r2));
    float power=envelope*eddy*eddy;
  #else
    if(max(abs(particle.x),abs(particle.y))>=1.)discard;
    float power=(1.-smoothstep(.08,1.,abs(particle.x)))*(1.-smoothstep(.2,1.,abs(particle.y)));
  #endif
  #ifdef SCENE_DEPTHMAP_LINEAR
    float gap=getLinearScreenDepth()-1./gl_FragCoord.w;
    power*=smoothstep(.0,.046,gap);
  #endif
  gl_FragColor=vec4(displayLight(tint.rgb),power*tint.a);
}
`
function particles(
  lights: Lights,
  root: Entity,
  layer: number,
  name: string,
  count: number,
  vertexGLSL: string,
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
      vertexGLSL: mist ? `#define MIST\n${vertexGLSL}` : vertexGLSL,
      fragmentGLSL: mist ? `#define MIST\n${fragment}` : fragment,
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

export function rain(lights: Lights, root: Entity, detail: number, camera: Entity) {
  const shower = particles(lights, root, detail, 'Monsoon streaks', 14500, drops)
  const spray = particles(lights, root, detail, 'Tyre spray', 27600, thrown)
  const mist = particles(lights, root, detail, 'Suspended spray', 7050, thrown, true)
  const rainOrigin = new Float32Array(3)
  shower.mat.setParameter('rainOrigin', rainOrigin)
  const wake = new Wake()
  const { map, wiped } = wake.texture(lights)
  spray.mat.setParameter('contacts', map)
  mist.mat.setParameter('contacts', map)
  function update(run: RideView, q: Quality, roof: number) {
    const eye = camera.getPosition()
    const ahead = camera.forward
    rainOrigin[0] = eye.x + ahead.x * 9
    rainOrigin[1] = eye.y + ahead.y * 9
    rainOrigin[2] = eye.z + ahead.z * 9
    wake.upload(map, wiped, run)
    shower.mat.setParameter('roof', roof)
    shower.density(q === 'high' ? 1 : q === 'low' ? 0.38 : 0.66)
    spray.mat.setParameter('emissionTick', run.ticks)
    mist.mat.setParameter('emissionTick', run.ticks)
    // Submit one empty quad before launch, so the first wheel turn doesn't
    // have to link two new shaders.
    spray.density(!run.ticks ? 0 : q === 'low' ? 0.32 : q === 'medium' ? 0.61 : 1)
    mist.density(!run.ticks ? 0 : q === 'low' ? 0.51 : 1)
  }
  return { update, wiped, trace: (run: RideView) => wake.trace(run) }
}
