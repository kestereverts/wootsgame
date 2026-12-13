import {
  type Application,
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
import { coverGLSL } from './canopies.ts'
import { movingLights } from './moving-lights.ts'
import { practicals } from './practicals.ts'
import { beamGLSL, projector } from './projector.ts'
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
void main(){
  float d=4./gl_FragCoord.w;
  gl_FragColor=vec4(floor(d)/255.,fract(d),0.,1.);
}
#elif defined(PREPASS_PASS)
#include "floatAsUintPS"
${coverage}
void main(){ ${coverage ? 'cutout();' : ''} gl_FragColor=float2vec4(1./gl_FragCoord.w); }
#else
${fragment}
#endif
`
}

export const common =
  output +
  coverGLSL +
  beamGLSL +
  practicals +
  `
uniform vec3 view_position;
uniform vec4 ridePose;
uniform vec4 weather;
uniform sampler2D monsoon;
const vec3 ice=vec3(.098,.638,.89);
const vec3 orchid=vec3(.952,.053,.27);
const vec3 amber=vec3(1.,.417,.12);
const vec3 midnight=vec3(.004,.01,.024);
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise2d(vec2 p){
  vec2 a=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(a),hash(a+vec2(1.,0.)),f.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),f.x),f.y);
}
vec3 sky(vec3 d){
  float u=atan(d.x,-d.z)*.15915494+.57;
  float v=clamp(.957-1.11*asin(clamp(d.y,-1.,1.)),.015,.993);
  vec3 c=texture2D(monsoon,vec2(u,v)).rgb;
  c=c*c*vec3(.335,.339,.396);
  return mix(c,midnight,smoothstep(.86,1.,d.y));
}
vec3 haze(vec3 c,vec3 p,float distanceToEye){
  float air=1.-exp2(-max(0.,distanceToEye-3.)*(.0079-.0043*smoothstep(12.,97.,p.y)));
  float low=1.-smoothstep(.2,15.,p.y);
  float veil=exp2(-distanceToEye*.012);
  float red=smoothstep(4610.,4820.,-p.z)*(1.-smoothstep(5740.,6050.,-p.z));
  float gold=viaductCover(-p.z);
  vec3 fog=mix(vec3(.021,.048,.077),vec3(.019,.032,.056),smoothstep(10.,62.,p.y));
  fog+=low*(.67+.33*sin(p.z*.039+p.x*.082))*mix(vec3(.014,.019,.023),vec3(.067,.009,.005),red);
  fog=mix(fog,vec3(.085,.044,.026),gold);
  return mix(c,fog,air)+vec3(.012,.021,.022)*low*(1.-veil)*veil;
}
float centre(float x,float period){return mod(x+.5*period,period)-.5*period;}
vec3 neon(vec3 p){
  float k=sin(p.z*.066+sin(p.z*.117)*1.3+p.x*.15);
  float old=smoothstep(4650.,4920.,-p.z)*(1.-smoothstep(5770.,6160.,-p.z));
  vec3 sign=mix(orchid,ice,smoothstep(-.4,.4,k));
  float fashion=smoothstep(3550.,3820.,-p.z)*(1.-smoothstep(4320.,4540.,-p.z));
  vec3 tone=mix(sign,mix(amber,orchid,.34+.21*k),old);
  tone=mix(tone,mix(vec3(.29,.094,1.),orchid,.5+.31*k),fashion);
  return mix(tone,vec3(1.,.303,.086),viaductCover(-p.z));
}
vec3 overhead(vec3 p){
  float pole=floor(-p.z/30.+.5);
  vec3 lamp=mix(vec3(1.,.62,.327),vec3(.544,.821,1.),mod(pole,2.));
  lamp=mix(lamp,vec3(1.,.537,.231),viaductCover(-p.z));
  if(-p.z>6120. && -p.z<6660.)lamp=vec3(.56,.709,1.);
  return lamp;
}
vec3 toLamp(vec3 p){
  float under=viaductCover(-p.z);
  float z=centre(p.z,30.);
  if(under>.5)z=centre(p.z+(-p.z<2840.?2530.:2890.),8.);
  float x=under>.5?(abs(p.x)<6.9?2.33:11.47):9.56;
  return vec3(sign(p.x)*x-p.x,8.41-under*.81-p.y,-z);
}
vec3 pools(vec3 p,vec3 n) {
  vec3 l=toLamp(p);
  float r2=dot(l,l);
  vec3 dir=l*inversesqrt(max(.01,r2));
  float shape=smoothstep(-.09,.92,dir.y);
  float level=(.045+max(0.,dot(n,dir))*shape)*(.065+64./(13.+r2));
  float shelter=viaductCover(-p.z);
  float fringe=1.-smoothstep(5.,18.,abs(l.z));
  vec3 key=overhead(p)*level*fringe;
  vec3 spill=vec3(sign(p.x)*16.42-p.x,4.2-p.y,-centre(p.z+1.,12.));
  vec3 side=.33*vec3(1.,.615,.376)+neon(p)*(.34+.22*cos(p.z*.54));
  float wrap=.24+.76*max(0.,dot(n,normalize(spill)));
  vec3 bounce=side*wrap/(1.+.059*dot(spill,spill));
  float zone=1.-smoothstep(14.,21.,abs(centre(-p.z-150.,300.)));
  bounce*=mix(.12,1.,1.-zone);
  if(-p.z>6180.&&-p.z<6660.)bounce=vec3(.038,.055,.107)*wrap;
  vec3 skyFill=mix(vec3(.085,.139,.209),vec3(.078,.045,.023),shelter);
  vec3 indirect=mix(vec3(.031,.029,.037),skyFill,.45+.44*n.y);
  return key+bounce*(1.-.86*shelter)+indirect+practicalLight(p,n,shelter);
}
`

export function lights(app: Application, maps: Maps, street: ReturnType<typeof reflections>) {
  const pose = new Float32Array(4),
    weather = new Float32Array(4)
  const materials: ShaderMaterial[] = []
  const track = new Float32Array(4)
  const fleet = movingLights()
  const beam = projector(app)
  function bind(mat: ShaderMaterial) {
    fleet.bind(mat)
    beam.bind(mat)
    mat.setParameter('ridePose', pose)
    mat.setParameter('railway', track)
    mat.setParameter('weather', weather)
    mat.setParameter('monsoon', maps.sky)
    mat.cull = CULLFACE_NONE
    mat.update()
    materials.push(mat)
    return mat
  }
  app.on('destroy', () => {
    for (const mat of materials) mat.destroy()
  })
  function update(run: RideView, time: number) {
    fleet.update(run)
    track[0] = 3000
    for (const crossing of run.crossings) {
      if (Math.abs(crossing.s - run.s) > 106) continue
      track[0] = -crossing.s
      track[1] = crossing.nose
      track[2] = crossing.direction
      track[3] = Number(crossing.lights && run.ticks % 66 < 43)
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
  return { bind, update, app, maps, street, beam }
}
export type Lights = ReturnType<typeof lights>

export function backdrop(light: Lights, root: Entity) {
  const mat = light.bind(
    new ShaderMaterial({
      uniqueName: 'Chao Phraya night sky',
      attributes: { aPosition: SEMANTIC_POSITION },
      vertexGLSL: `
      attribute vec3 aPosition;
      ${projection}
      varying vec3 ray;
      void main(){
        ray=aPosition;
        vec4 p=projectRelative(aPosition);
        gl_Position=p.xyww;
      }`,
      fragmentGLSL:
        common +
        `
      varying vec3 ray;
      void main(){
        vec3 dir=normalize(ray);
        vec3 color=sky(dir);
        float horizon=1.-smoothstep(-.03,.22,dir.y);
        color+=vec3(.016,.029,.045)*horizon;
        gl_FragColor=vec4(displayLight(color),1.);
      }`,
    }),
  )
  mat.depthWrite = false
  const sky = new Entity('Gulf storm')
  sky.addComponent('render', { type: 'sphere', material: mat, castShadows: false })
  if (sky.render) for (const m of sky.render.meshInstances) m.cull = false
  root.addChild(sky)
}
