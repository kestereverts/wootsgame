import {
  BLEND_PREMULTIPLIED,
  type Entity,
  Mesh,
  SEMANTIC_COLOR,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
} from 'playcanvas'
import type { RideView } from '../simulation/bangkok.ts'
import { projection } from '../world/projection.ts'
import { instance } from './geometry.ts'
import { common, type Lights } from './light.ts'

const vertexGLSL = `
attribute vec3 p;
attribute vec4 info;
attribute vec4 color;
${projection}
varying vec4 light;
varying vec2 uv;
varying float kind;
void main(){
  vec3 fromEye=p-view_position;
  kind=info.z;
  uv=info.xy;
  light=color;
  if(kind>.5 && kind<4.5){
    float d=length(fromEye);
    float bias=min(.36,d*.037);
    float scale=info.w;
    vec2 size=kind>2.5?vec2(2.6,4.8):kind>1.5?vec2(1.37,.64):vec2(1.);
    fromEye+=vec3(uv*size*scale,0.)*matrix_view3-normalize(fromEye)*bias;
    light.a*=smoothstep(.72,1.56,d)*(1.-smoothstep(80.,160.,d));
  }
  gl_Position=projectRelative(fromEye);
}`
const fragmentGLSL =
  common +
  `
varying vec4 light;
varying vec2 uv;
varying float kind;

void main(){
  vec2 q=uv;
  float opacity=0.;
  float d=dot(q,q);
  vec3 c=vec3(0.);
  if(kind<.5){
    vec2 shadow=max(vec2(0.),abs(q)-vec2(.25,.39));
    opacity=light.a*exp(-dot(shadow,shadow)*6.8);
  }else if(kind>2.5){
    float h=.5-.5*q.y;
    float width=.08+.82*h;
    c=light.rgb*light.a*exp(-2.2*abs(q.x)/width)*pow(1.-h,1.7)*smoothstep(0.,.14,h);
  }else{
    float haze=exp(-d*5.)*.26+exp(-d*38.)*.43+exp(-d*205.);
    float dash=exp(-abs(q.y)*54.)*exp(-abs(q.x)*3.9)*.26;
    c=light.rgb*light.a*(haze+dash);
  }
  gl_FragColor=vec4(displayLight(c),opacity);
}
`
const capacity = 672
function billboards(lights: Lights, root: Entity, detail: number) {
  const vertices = new Float32Array(capacity * 12),
    attributes = new Float32Array(capacity * 16)
  const colors = new Uint8Array(capacity * 16)
  const mesh = new Mesh(lights.app.graphicsDevice),
    indices = []
  for (let i = 0; i < capacity * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  mesh.setPositions(vertices)
  mesh.setUvs(0, attributes, 4)
  mesh.setColors32(colors)
  mesh.setIndices(indices)
  mesh.update()
  const mat = lights.bind(
    new ShaderMaterial({
      uniqueName: 'Bangkok mist and contacts',
      attributes: { p: SEMANTIC_POSITION, info: SEMANTIC_TEXCOORD0, color: SEMANTIC_COLOR },
      vertexGLSL,
      fragmentGLSL,
    }),
  )
  mat.depthWrite = false
  mat.blendType = BLEND_PREMULTIPLIED
  mat.update()
  const clouds = instance(root, 'Streetlight halos', mesh, mat, detail)
  if (clouds.render) for (const m of clouds.render.meshInstances) m.cull = false
  let cursor = 0
  function place(
    kind: number,
    x: number,
    y: number,
    z: number,
    rgb: number,
    alpha: number,
    size: number,
    length = 0,
  ) {
    if (cursor >= capacity * 4 || alpha <= 0) return
    const flat = kind === 0
    for (let i = 0; i < 4; i++) {
      const u = i < 2 ? 1 : -1,
        v = i === 0 || i === 3 ? 1 : -1
      vertices[3 * cursor] = x + (flat ? u * size : 0)
      vertices[3 * cursor + 1] = y
      vertices[3 * cursor + 2] = z + (flat ? v * length : 0)
      const j = 4 * cursor++
      attributes[j] = u
      attributes[j + 1] = v
      attributes[j + 2] = kind
      attributes[j + 3] = size
      colors[j] = rgb >> 16
      colors[j + 1] = (rgb >> 8) & 255
      colors[j + 2] = rgb & 255
      colors[j + 3] = Math.min(255, alpha * 255)
    }
  }
  function draw() {
    mesh.setPositions(vertices)
    mesh.setUvs(0, attributes, 4)
    mesh.setColors32(colors)
    mesh.update(undefined, false)
    const p = mesh.primitive[0]
    if (p) p.count = cursor * 1.5
    cursor = 0
  }
  return { place, draw }
}

export function lightsInRain(
  lights: Lights,
  root: Entity,
  detail: number,
  camera: Entity,
  rear: Entity,
  front: Entity,
) {
  const { place, draw } = billboards(lights, root, detail)
  return (run: RideView) => {
    const eye = camera.getPosition()
    for (const v of run.traffic) {
      const offset = v.s - run.s
      if (Math.abs(offset) > 149) continue
      const x = v.x,
        z = -v.s,
        dir = v.direction
      const bike = v.shape === 'scooter'
      const face = (eye.z - z) * dir < 0
      const reach = z + (face ? -1 : 1) * dir * v.half
      if (Math.abs(offset) > 24) place(0, x, 0.006, z, 0, 0.67, v.width * 1.54, v.half * 1.33)
      const w = bike ? 0 : v.shape === 'van' || v.shape === 'pickup' ? 0.79 : 0.631
      const y = bike ? (face ? 1.014 : 0.655) : v.shape === 'pickup' ? 0.896 : 0.704
      const color = face ? 0x99dbff : 0xff0a17
      const size = (face ? 1.29 : 0.64) * (bike ? 0.75 : 1) + Math.abs(offset) * 0.014
      const power = face ? 0.64 : v.brake ? 0.69 : 0.31
      place(2, x - w, y, reach, color, power, size)
      if (!bike) place(2, x + w, y, reach, color, power, size)
    }
    const a = rear.getPosition(),
      b = front.getPosition()
    place(0, a.x, 0.008, a.z, 0, 0.88, 0.162, 0.302)
    if (run.bike.pitch < 0.046) place(0, b.x, 0.008, b.z, 0, 0.89, 0.116, 0.273)
    if (eye.z > -run.s && run.bike.pitch < 0.14) {
      place(
        2,
        run.x + 0.93 * Math.sin(run.bike.lean),
        0.921 * Math.cos(run.bike.lean),
        -run.s + 0.18,
        0xff0529,
        run.bike.braking ? 0.66 : 0.23,
        0.436,
      )
    }
    for (let i = Math.floor(run.s / 30) - 5; i <= Math.floor(run.s / 30) + 5; i++) {
      const s = i * 30
      if (s >= 6120 && s < 6660) continue
      for (let dir = -1; dir <= 1; dir += 2) {
        const x = dir * 9.56
        const hue = i % 2 ? 0xa2d6ff : 0xffbe7d
        place(1, x, 8.314, -s, hue, 0.9, 3.8)
        place(3, x, 3.586, -s, hue, 0.176, 0.99)
      }
    }
    for (const track of run.crossings) {
      if (!track.lights || run.ticks % 66 > 42) continue
      for (let dir = -1; dir <= 1; dir += 2) place(1, dir * 12.5, 2.79, -track.s + 6.6, 0xff0512, 0.96, 2)
    }
    draw()
  }
}
