import {
  BLEND_NORMAL,
  type ContainerResource,
  Entity,
  Mesh,
  type RenderComponent,
  SEMANTIC_COLOR,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
  Texture,
  TYPE_UINT8,
  TYPE_UINT16,
  Vec3,
} from 'playcanvas'
import type { BusCamera, Direction } from '../city/cameras.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { axleSpan, frontRadius, rearRadius } from '../simulation/motorcycle.ts'
import { projection } from '../world/projection.ts'
import { instance } from './geometry.ts'
import { common, type Lights, withDepth } from './light.ts'
import { attributes, paintResponse, varying } from './materials.ts'

const degrees = 180 / Math.PI
const jointLimit = 32
const vertexGLSL =
  varying +
  `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec4 aColor;
attribute vec4 panel;
uniform mat4 jointMatrix[${jointLimit}];
${projection}
uniform mat4 gripTransform;
varying float finishCode;
varying float crown;
varying vec3 local;
varying vec3 localN;
void main(){
  localN=aNormal;
  local=aPosition;
  mat4 transform=jointMatrix[int(panel.x+.5)];
  finishCode=panel.y;
  crown=panel.z;
  float armPart=panel.w;
  fromEye=relativePoint(transform,aPosition);
  normal=mat3(transform)*aNormal;
  if(armPart>.5){
    // Rider and steering pivots in the neutral glTF differ by hip minus neck.
    float grasp=armPart>1.5?1.:smoothstep(.339,.655,-local.z);
    vec3 hand=relativePoint(gripTransform,local+vec3(0.,.028,.782));
    fromEye=mix(fromEye,hand,grasp);
    normal=mix(normal,mat3(gripTransform)*aNormal,grasp);
  }
  paint=aColor;
  gl_Position=projectRelative(fromEye);
}`
const fragmentGLSL =
  common +
  varying +
  paintResponse +
  `
varying float finishCode;
varying float crown;
uniform sampler2D rubberMark;
uniform sampler2D leatherSlope;
uniform sampler2D leatherGrain;
uniform sampler2D weathering;
varying vec3 local;
varying vec3 localN;
void main(){
  vec3 world=view_position+fromEye;
  vec3 ray=fromEye;
  float distanceToEye=length(ray);
  ray/=max(.001,distanceToEye);
  vec3 n=normalize(normal);
  if(dot(n,ray)>0.)n=-n;
  int k=int(finishCode+.5);
  vec3 albedo=paint.rgb;
  vec3 dominant=abs(localN);
  vec2 q=dominant.y>max(dominant.x,dominant.z)?local.xz:dominant.x>dominant.z?local.zy:local.xy;
  vec2 grainQ=q/.4;
  vec2 grain=texture2D(leatherSlope,grainQ,-.45).xy*2.-1.;
  float nap=texture2D(leatherGrain,grainQ,-.34).r;
  vec2 scuff=texture2D(weathering,q*vec2(2.5,4.23)).rg-.5;
  float rough=.164+.041*nap;
  float metal=.091;
  float opacity=1.;
  float wet=1.-viaductCover(-world.z)*.58;
  vec2 bump=scuff*.044;
  if(k==1){
    rough=.219+.096*nap;
    metal=.845;
    bump=vec2(.17*scuff.x,.039*scuff.y);
  }else if(k==2){
    rough=.497+nap*.137;
    metal=.0;
    albedo*=.74+.44*nap;
    bump=scuff*.31;
    if(crown>.01){
      float shoulder=abs(local.x)/(crown<.31?.061:.098);
      float t=atan(local.z,local.y)*.15915494;
      float radius=length(local.yz);
      float stripe=clamp((radius-.237)/(.022+step(.31,crown)*.013),.0,1.);
      float writing=texture2D(rubberMark,vec2(fract(t*sign(local.x)),1.-stripe)).r;
      float tyreBand=1.-smoothstep(.75,.99,shoulder);
      float track=1.-smoothstep(.06,.38,shoulder);
      float ring=smoothstep(.72,.99,cos(radius*1120.))*(1.-tyreBand);
      float water=wet*tyreBand;
      albedo*=.73-.16*track+ring*.24+writing*1.72;
      rough=mix(.462+ring*.12-.13*writing,.325-.094*track,water);
      bump*=1.-.77*water;
    }
  }else if(k==3){
    vec2 weaveQ = vec2(q.x-q.y,q.x+q.y)*173.;
    float alias=1.-smoothstep(.35,1.08,length(fwidth(weaveQ)));
    float weave=sin(weaveQ.x*6.28)*sin(weaveQ.y*6.28)*alias;
    albedo*=.89+.31*weave;
    rough=.312+.053*weave;
    metal=.29;
    bump+=vec2(.013,-.009)*weave;
  }else if(k==4){
    rough=.28+.38*nap;
    albedo*=.63+.55*nap;
    metal=.01;
    bump=.71*grain+.074*scuff;
  }else if(k==5 || k==6){
    rough=k==5?.075:.11;
    metal=k==5?.86:.22;
    if(k==6)opacity=.31+.23*oneMinus5(max(0.,-dot(ray,n)));
    bump*=.085;
  }
  float beadRadius=.211;
  vec3 beads=beadSlope(q*122.,beadRadius)+.57*beadSlope(q*63.+.21,.128);
  float mask=wet*(1.-smoothstep(.085,.61,length(fwidth(q*122.))))*(k==2?.21:1.);
  bump+=beads.xy*(.63*mask);
  rough=mix(rough,.069,min(1.,beads.z*mask));
  vec3 shading=microSurface(n,fromEye,q,bump);
  float visibility=.085+.915*sqrt(paint.a);
  vec3 light=bodyLight(world,shading,ray,albedo,rough,metal,1.,visibility);
  if(k==7)light=albedo*(albedo.r>.72 && albedo.g<.11?3.5+8.9*weather.z:4.7);
  gl_FragColor=vec4(displayLight(light),opacity);
}`

function sidewall(light: Lights) {
  const sheet = document.createElement('canvas')
  sheet.width = 1536
  sheet.height = 36
  const g = sheet.getContext('2d')
  if (!g) throw new Error('Ducatij mould unavailable')
  g.fillStyle = 'black'
  g.fillRect(0, 0, sheet.width, sheet.height)
  g.fillStyle = 'white'
  g.font = 'italic 900 29px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('P I O G G I A  ·  4 0 4  R', 293, 18)
  g.fillText('W E T   R A D I A L    /   T U B E L E S S', 1047, 18)
  const map = new Texture(light.app.graphicsDevice, {
    name: 'Rain tyre mould',
    width: sheet.width,
    height: sheet.height,
    mipmaps: true,
  })
  map.setSource(sheet)
  light.app.on('destroy', () => map.destroy())
  return map
}
const finishes = [
  'Vermilion clearcoat',
  'Anodised',
  'Road rubber',
  'Carbon',
  'Kangaroo grain',
  'Iridium',
  'Smoke',
  'Emitter',
]
function bikeMaterial(light: Lights, clear: boolean) {
  const mat = light.bind(
    new ShaderMaterial({
      uniqueName: 'Ducatij lacquer',
      attributes: { ...attributes, panel: SEMANTIC_TEXCOORD0 },
      vertexGLSL,
      fragmentGLSL: withDepth(fragmentGLSL),
    }),
  )
  light.street.bind(mat)
  mat.setParameter('leatherSlope', light.maps.leatherNormal)
  mat.setParameter('leatherGrain', light.maps.leatherRoughness)
  mat.setParameter('weathering', light.maps.normal)
  if (clear) {
    mat.blendType = BLEND_NORMAL
    mat.depthWrite = false
    mat.update()
  }
  return mat
}

function part(root: Entity, name: string) {
  const panel = root.findByName(name)
  if (!(panel instanceof Entity)) throw new Error(`Ducatij part missing: ${name}`)
  return panel
}

function contact(tyre: Entity) {
  const vertices: number[] = []
  const mesh = tyre.render?.meshInstances[0]?.mesh
  if (!mesh) throw new Error('Ducatij tyre surface missing')
  mesh.getPositions(vertices)
  return () => {
    const m = tyre.getWorldTransform().data
    const a = m[1] ?? 0,
      b = m[5] ?? 0,
      c = m[9] ?? 0
    let low = Infinity
    for (let i = 0; i < vertices.length; i += 3)
      low = Math.min(low, a * (vertices[i] ?? 0) + b * (vertices[i + 1] ?? 0) + c * (vertices[i + 2] ?? 0))
    return low + (m[13] ?? 0)
  }
}

type Panel = { mesh: Mesh; joint: number; finish: number; radius: number; arm: number }

// Like Fleet 317, pack opaque surfaces together. Keep the local coordinates for
// the grain and tread, and transform each vertex by its own animated joint.
function panels(
  lights: Lights,
  bike: Entity,
  name: string,
  parts: Panel[],
  material: ShaderMaterial,
  layer: number,
) {
  let count = 0,
    total = 0
  for (const p of parts) {
    count += p.mesh.vertexBuffer.numVertices
    total += p.mesh.primitive[0]?.count ?? 0
  }
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    colors = new Float32Array(count * 4),
    tags = new Float32Array(count * 4)
  const indices = count > 65535 ? new Uint32Array(total) : new Uint16Array(total)
  let base = 0,
    offset = 0
  for (const { mesh, joint, finish, radius, arm } of parts) {
    const end = base + mesh.vertexBuffer.numVertices
    mesh.getPositions(positions.subarray(3 * base, 3 * end))
    mesh.getNormals(normals.subarray(3 * base, 3 * end))
    mesh.getColors(colors.subarray(4 * base, 4 * end))
    const type = mesh.vertexBuffer.format.elements.find((e) => e.name === SEMANTIC_COLOR)?.dataType
    const scale = type === TYPE_UINT16 ? 65535 : type === TYPE_UINT8 ? 255 : 1
    for (let i = base * 4; i < end * 4; i += 4) {
      tags[i] = joint
      tags[i + 1] = finish
      tags[i + 2] = radius
      tags[i + 3] = arm
      for (let j = i; j < i + 4; j++) colors[j] = (colors[j] ?? 0) / scale
    }
    const size = mesh.primitive[0]?.count ?? 0
    mesh.getIndices(indices.subarray(offset, offset + size))
    for (let i = offset; i < offset + size; i++) indices[i] = base + (indices[i] ?? 0)
    offset += size
    base = end
  }
  const result = new Mesh(lights.app.graphicsDevice)
  result.setPositions(positions)
  result.setNormals(normals)
  result.setColors(colors)
  result.setUvs(0, tags, 4)
  result.setIndices(indices)
  result.update()
  const draw = instance(bike, name, result, material, layer)
  if (draw.render) for (const part of draw.render.meshInstances) part.cull = false
  return draw
}

function reflectionPanels(
  lights: Lights,
  bike: Entity,
  name: string,
  parts: Panel[],
  material: ShaderMaterial,
  layer: number,
) {
  const outPos: number[] = [],
    outNorm: number[] = [],
    outCol: number[] = [],
    outTag: number[] = [],
    outIdx: number[] = []
  for (const { mesh, joint, finish, radius, arm } of parts) {
    const count = mesh.vertexBuffer.numVertices
    const rawPos = new Float32Array(count * 3),
      rawNorm = new Float32Array(count * 3),
      rawCol = new Float32Array(count * 4)
    const size = mesh.primitive[0]?.count ?? 0
    const rawIdx = new Uint32Array(size)
    mesh.getPositions(rawPos)
    mesh.getNormals(rawNorm)
    mesh.getColors(rawCol)
    mesh.getIndices(rawIdx)
    const type = mesh.vertexBuffer.format.elements.find((e) => e.name === SEMANTIC_COLOR)?.dataType
    const scale = type === TYPE_UINT16 ? 65535 : type === TYPE_UINT8 ? 255 : 1
    const step = finish === 7 ? 0.025 : 0.065
    const hash = new Map<number, number>()
    const mapped = new Uint32Array(count)
    const weights = new Uint16Array(count)
    const px = new Float32Array(count * 3),
      nx = new Float32Array(count * 3),
      cx = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const x = rawPos[i * 3] ?? 0,
        y = rawPos[i * 3 + 1] ?? 0,
        z = rawPos[i * 3 + 2] ?? 0
      const key =
        Math.round(x / step) +
        256 +
        (Math.round(y / step) + 256) * 512 +
        (Math.round(z / step) + 256) * 262144
      let j = hash.get(key)
      if (j === undefined) {
        j = hash.size
        hash.set(key, j)
      }
      mapped[i] = j
      weights[j] = (weights[j] ?? 0) + 1
      px[j * 3] = (px[j * 3] ?? 0) + x
      px[j * 3 + 1] = (px[j * 3 + 1] ?? 0) + y
      px[j * 3 + 2] = (px[j * 3 + 2] ?? 0) + z
      nx[j * 3] = (nx[j * 3] ?? 0) + (rawNorm[i * 3] ?? 0)
      nx[j * 3 + 1] = (nx[j * 3 + 1] ?? 0) + (rawNorm[i * 3 + 1] ?? 0)
      nx[j * 3 + 2] = (nx[j * 3 + 2] ?? 0) + (rawNorm[i * 3 + 2] ?? 0)
      for (let k = 0; k < 4; k++) cx[j * 4 + k] = (cx[j * 4 + k] ?? 0) + (rawCol[i * 4 + k] ?? 0) / scale
    }
    const base = outPos.length / 3
    const capacity = hash.size
    for (let j = 0; j < capacity; j++) {
      const w = weights[j] ?? 1
      const len = Math.hypot(nx[j * 3] ?? 0, nx[j * 3 + 1] ?? 0, nx[j * 3 + 2] ?? 0)
      outPos.push((px[j * 3] ?? 0) / w, (px[j * 3 + 1] ?? 0) / w, (px[j * 3 + 2] ?? 0) / w)
      outNorm.push(
        len > 0.001 ? (nx[j * 3] ?? 0) / len : 0,
        len > 0.001 ? (nx[j * 3 + 1] ?? 0) / len : 1,
        len > 0.001 ? (nx[j * 3 + 2] ?? 0) / len : 0,
      )
      outCol.push(
        (cx[j * 4] ?? 0) / w,
        (cx[j * 4 + 1] ?? 0) / w,
        (cx[j * 4 + 2] ?? 0) / w,
        (cx[j * 4 + 3] ?? 0) / w,
      )
      outTag.push(joint, finish, radius, arm)
    }
    const faces = new Set<number>()
    for (let i = 0; i < size; i += 3) {
      const a = mapped[rawIdx[i] ?? 0] ?? 0,
        b = mapped[rawIdx[i + 1] ?? 0] ?? 0,
        c = mapped[rawIdx[i + 2] ?? 0] ?? 0
      if (a === b || a === c || b === c) continue
      const lo = Math.min(a, b, c),
        hi = Math.max(a, b, c)
      const fkey = (lo * capacity + a + b + c - lo - hi) * capacity + hi
      if (faces.has(fkey)) continue
      faces.add(fkey)
      outIdx.push(base + a, base + b, base + c)
    }
  }
  const result = new Mesh(lights.app.graphicsDevice)
  result.setPositions(outPos)
  result.setNormals(outNorm)
  result.setColors(outCol)
  result.setUvs(0, outTag, 4)
  result.setIndices(outIdx)
  result.update()
  const draw = instance(bike, name, result, material, layer)
  if (draw.render) for (const part of draw.render.meshInstances) part.cull = false
  return draw
}

export async function ducatij(
  lights: Lights,
  root: Entity,
  asset: ContainerResource,
  detail: number,
  reflected: number,
  next: () => Promise<void>,
) {
  const bike = new Entity('Motorcycle')
  root.addChild(bike)
  const model = asset.instantiateRenderEntity()
  bike.addChild(model)
  const solid = bikeMaterial(lights, false),
    tint = bikeMaterial(lights, true)
  const rubber = sidewall(lights)
  solid.setParameter('rubberMark', rubber)
  tint.setParameter('rubberMark', rubber)
  const anatomy = model.findComponents('render') as RenderComponent[]
  if (anatomy.length > jointLimit) throw new Error('Ducatij exceeds joint table')
  const matrices = new Float32Array(jointLimit * 16)
  solid.setParameter('jointMatrix[0]', matrices)
  tint.setParameter('jointMatrix[0]', matrices)
  const frame: Panel[] = [],
    upper: Panel[] = [],
    glass: Panel[] = []
  for (const [joint, panel] of anatomy.entries()) {
    panel.enabled = false
    const name = panel.entity.name
    const radius = name === 'Front tyre' ? frontRadius : name === 'Rear tyre' ? rearRadius : 0
    const arm = name.startsWith('Glove ') ? 2 : name.startsWith('Sleeve ') ? 1 : 0
    for (const mi of panel.meshInstances) {
      const finish = finishes.indexOf(mi.material?.name.replace('404 | ', '') ?? '')
      if (finish < 0 || !mi.mesh) throw new Error(`Missing Ducatij finish on ${name}`)
      const group = finish === 6 ? glass : /^(Storm jacket|Helmet|Iridium visor)$/.test(name) ? upper : frame
      group.push({ mesh: mi.mesh, joint, finish, radius, arm })
    }
  }
  panels(lights, bike, '404 · fairing and chassis', frame, solid, detail)
  const upperBody = panels(lights, bike, '404 · racing leathers', upper, solid, detail)
  panels(lights, bike, '404 · flyscreen', glass, tint, detail)
  await next()
  reflectionPanels(lights, bike, '404 · reflection', [...frame, ...upper], solid, reflected)
  const bank = part(bike, 'Ducatij 404 R'),
    lift = part(bike, 'Wheelie'),
    body = part(bike, 'Sprung frame'),
    neck = part(bike, 'Steering head'),
    sliders = part(bike, 'Fork sliders'),
    front = part(bike, 'Front wheel'),
    rear = part(bike, 'Rear wheel'),
    swing = part(bike, 'Single-sided swingarm'),
    torso = part(bike, 'Rider'),
    jacket = part(bike, 'Storm jacket'),
    head = part(bike, 'Head')
  const grips = neck.getWorldTransform().data
  solid.setParameter('gripTransform', grips)
  tint.setParameter('gripTransform', grips)
  const rearGround = contact(part(bike, 'Rear tyre')),
    frontGround = contact(part(bike, 'Front tyre'))
  const slidersAtRest = sliders.getLocalPosition().clone()
  const swingAtRest = swing.getLocalPosition().clone()
  const eye = new Vec3()
  function update(run: RideView, inside: boolean) {
    const b = run.bike
    bike.setLocalPosition(run.x, 0, -run.s)
    bike.setLocalEulerAngles(0, -b.heading * degrees, 0)
    bank.setLocalEulerAngles(0, 0, -b.lean * degrees)
    lift.setLocalEulerAngles(b.pitch * degrees, 0, 0)
    body.setLocalPosition(0, -b.rear, 0)
    const attitude = (b.rear - b.fork) / axleSpan
    body.setLocalEulerAngles(attitude * degrees, 0, 0)
    // The clevis follows the sprung frame while the wheel axle stays at the hub.
    const sway = attitude + Math.atan2(-b.rear, -swingAtRest.z)
    const sine = Math.sin(sway),
      cosine = Math.cos(sway)
    swing.setLocalPosition(
      0,
      cosine * swingAtRest.y - sine * swingAtRest.z,
      sine * swingAtRest.y + cosine * swingAtRest.z,
    )
    swing.setLocalEulerAngles(sway * degrees, 0, 0)
    neck.setLocalEulerAngles(0, -b.steer * degrees, 0.37 * b.steer * degrees)
    sliders.setLocalPosition(slidersAtRest.x, slidersAtRest.y + b.fork, slidersAtRest.z + b.fork * 0.414)
    front.setLocalEulerAngles(((-degrees * b.frontTravel) / frontRadius) % 360, 0, 0)
    rear.setLocalEulerAngles(((-degrees * b.rearTravel) / rearRadius - sway * degrees) % 360, 0, 0)
    const setback = 'weightShift' in b ? b.weightShift : Math.min(1, b.pitch * 2.7)
    const tuck = -5.4 * b.tuck + 6.6 * setback + Math.max(0, -b.acceleration) * 0.19
    torso.setLocalEulerAngles(tuck, -b.lean * 3.3, -b.lean * 8.6 - b.rollRate * 1.08)
    head.setLocalEulerAngles(-b.pitch * 32 - tuck * 0.87, -b.lean * 8 - b.yawRate * 9, b.lean * 28)
    upperBody.enabled = jacket.enabled = head.enabled = !inside
    // A banked tyre rests on the shoulder of its tread. The rear and front crowns differ.
    bike.setLocalPosition(run.x, -rearGround(), -run.s)
    const gap = frontGround()
    if (b.pitch === 0 || gap < 0) {
      const offset = gap / Math.max(0.5, neck.getWorldTransform().data[5] ?? 1)
      sliders.setLocalPosition(
        slidersAtRest.x,
        slidersAtRest.y + b.fork - offset,
        slidersAtRest.z + b.fork * 0.414,
      )
    }
    torso.getWorldTransform().transformPoint(eye.set(0, 0.587, -0.356), eye)
    for (let i = 0; i < anatomy.length; i++) {
      const section = anatomy[i]
      if (section) matrices.set(section.entity.getWorldTransform().data, 16 * i)
    }
    return eye
  }
  return { update, front, rear, body }
}

export function replayAngle(s: number): BusCamera {
  if (
    (s > 765 && s < 1100) ||
    (s > 2500 && s < 2800) ||
    (s > 3380 && s < 3490) ||
    (s > 5210 && s < 5400) ||
    (s >= 6492 && s < 6720)
  )
    return 'cab'
  if ((s > 1280 && s < 1345) || (s > 1590 && s < 1890) || (s > 4235 && s < 4470) || (s > 6350 && s < 6492))
    return 'high'
  if ((s > 1363 && s < 1534) || (s > 2036 && s < 2218) || (s > 3544 && s < 3670) || (s > 5611 && s < 5742))
    return 'scenic'
  return 'chase'
}

function clearance(run: RideView, x: number, z: number, orbit: boolean) {
  const reach = x - run.x
  const along = z + run.s + 0.7
  const lengthSquared = Math.max(0.01, reach * reach + along * along)
  let obstruction = 0
  for (const other of run.traffic) {
    if (orbit) {
      // Lift over vehicles between the rider and the chosen camera, without changing its bearing.
      const dx = other.x - run.x,
        dz = run.s + 0.7 - other.s
      if (Math.abs(dz) > Math.abs(along) + 4 || dx * reach < 0) continue
      const t = Math.max(0, Math.min(1, (dx * reach + dz * along) / lengthSquared))
      const gap = Math.max(Math.abs(dx - reach * t) - other.width, Math.abs(dz - along * t) - other.half)
      const lift = Math.max(0, Math.min(1, (0.76 - gap) / 0.88))
      obstruction = Math.max(obstruction, lift * lift * (3 - 2 * lift))
      continue
    }
    const space = Math.abs(other.s + z) - other.half
    if (space > 25) continue
    const towards = (other.x - run.x) * Math.sign(reach)
    if (towards < 0) continue
    const edge = towards - other.width
    const t = Math.max(0, Math.min(1, (Math.abs(reach) + 0.81 - edge) / 0.87))
    const u = Math.max(0, Math.min(1, (24 - space) / 21))
    obstruction = Math.max(obstruction, t * t * (3 - 2 * t) * u * u * (3 - 2 * u))
  }
  return obstruction
}

export function director(lights: Lights, camera: Entity) {
  const device = lights.app.graphicsDevice
  const gaze = new Vec3()
  return (
    run: RideView,
    eye: Vec3,
    mode: BusCamera,
    look: number,
    direction: Direction,
    pan: number,
    tilt: number,
    zoom: number,
  ) => {
    const lens = camera.camera
    if (!lens) return
    const aspect = device.width / device.height
    const scale = Math.min(1.51, Math.max(1, 1.15 / aspect))
    const b = run.bike,
      v = Math.abs(b.speed) / 47,
      x = run.x,
      z = -run.s
    const directed = mode === 'chase' && direction !== 'manual'
    const lift = b.pitch
    if (mode === 'cab') {
      camera.setPosition(eye)
      camera.setEulerAngles(
        -14.2 + lift * 22 + (b.rear - b.fork) * 14,
        -(b.heading + look) * degrees - b.yawRate * 3.1,
        -b.lean * 21.5,
      )
      lens.fov = Math.min(94, 81 * scale)
    } else if (mode === 'kerb') {
      camera.setPosition(x, 1.38 + lift * 0.61, z + 0.3)
      camera.setEulerAngles(-5, 180 - b.heading * degrees, 0)
      lens.fov = 66
    } else if (directed && run.finished) {
      camera.setPosition(x + 2.3, 1.06, z - 4.1)
      camera.lookAt(x - 0.25, 0.98, z - 0.42)
      lens.fov = 43 * scale
    } else {
      const scenic = mode === 'scenic'
      const high = mode === 'high'
      const settle = directed ? Math.max(0, 1 - run.s / 31) ** 2 : 0
      const opening = direction === 'replay' ? -0.42 - 0.46 * Math.sin(settle * Math.PI) : -0.42
      const flank = direction === 'replay' && (run.s < 1550 || (run.s > 3500 && run.s < 3700)) ? -0.77 : 0.74
      const angle =
        look + (scenic ? flank : opening * settle) + b.heading * (high ? 0.23 : scenic ? 0.36 : 0.51)
      const range = scale * (scenic ? 3.29 : high ? 7.46 : 4.15 + v * 0.39 - 0.57 * settle)
      const compression = 0.44 * b.fork + 0.23 * b.rear
      const y = high ? 5.83 : scenic ? 1.09 : 2.045 + 0.28 * v - 0.725 * settle - compression
      let cx = x - Math.sin(angle) * range
      if (Math.abs(x) > 1.65 && Math.sign(x) * cx < 1.38) cx = Math.sign(x) * 1.38
      cx = Math.max(-13.1, Math.min(13.1, cx))
      let cz = z + Math.cos(angle) * range - 0.7
      const avoid = scenic || look ? clearance(run, cx, cz, !!look) : 0
      if (avoid && !look) {
        cx = x + (cx - x) * (1 - 0.91 * avoid)
        cz += avoid * (z + range + 0.28 - cz)
      }
      camera.setPosition(cx, y + lift * 0.44 + avoid * (look ? 2.81 : 1.72), cz)
      const swing = Math.min(1, 2 * Math.abs(Math.sin(look * 0.5)))
      const lead = (high ? 6.6 : scenic ? 0.36 : 3.85 - 3.63 * settle) * (1 - 0.84 * swing)
      camera.lookAt(
        gaze.set(
          x + Math.sin(angle) * lead + (scenic || look ? 0 : b.lean * 0.42 + b.yawRate * 0.27),
          y - (scenic ? 0.19 + avoid * 0.13 : high ? 4.12 : 1.04 + v * 0.27 - 0.777 * settle),
          z - 0.7 - Math.cos(angle) * lead,
        ),
      )
      camera.rotateLocal(0, 0, b.lean * (scenic ? 2.16 : high ? 1.39 : 4.51) - b.rollRate * 0.19)
      lens.fov = high ? 58 : scenic ? 42 + avoid * 9 : 51 + v * 7
    }
    if (pan) camera.rotate(0, -pan, 0)
    if (tilt) camera.rotateLocal(tilt, 0, 0)
    lens.fov = Math.min(106, lens.fov / zoom)
  }
}
