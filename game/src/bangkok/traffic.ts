import {
  type Asset,
  BUFFER_DYNAMIC,
  type Entity,
  type Mesh,
  SEMANTIC_ATTR12,
  SEMANTIC_ATTR13,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
  TYPE_FLOAT32,
  VertexBuffer,
  VertexFormat,
} from 'playcanvas'
import type { BodyStyle, Vehicle } from '../simulation/avenue.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { projection } from '../world/projection.ts'
import { instance } from './geometry.ts'
import { common, type Lights, withDepth } from './light.ts'
import { attributes, paintResponse, varying } from './materials.ts'
import { fleetGraphics } from './registration.ts'
import { distant, middleDistance } from './vehicles.ts'

export const vehicleTypes = ['scooter', 'taxi', 'compact', 'pickup', 'van'] as const
const axles: Record<BodyStyle, Float32Array> = {
  scooter: new Float32Array([0.236, -0.65, 0.636, 1]),
  taxi: new Float32Array([0.313, -1.346, 1.311, 2]),
  compact: new Float32Array([0.299, -1.191, 1.185, 3]),
  pickup: new Float32Array([0.354, -1.529, 1.532, 4]),
  van: new Float32Array([0.342, -1.526, 1.511, 5]),
}
const standard = new Float32Array(4)
const vehicleCode: Record<BodyStyle, number> = { scooter: 1, taxi: 2, compact: 3, pickup: 4, van: 5 }
const details = `
uniform vec4 spindles;
varying vec3 local;
varying vec2 label;
varying float brake;
varying float identity;
`
const vertexGLSL =
  varying +
  details +
  `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec4 aColor;
attribute vec4 site;
attribute vec2 hub;
attribute vec4 tint;
${projection}
void main(){
  float c=cos(site.w),s=sin(site.w);
  mat3 basis=mat3(c,0.,s,0.,1.,0.,-s,0.,c);
  vec3 p=aPosition;
  vec3 n=aNormal;
  float tag=floor(aColor.w*255.+.5);
  bool heavy=spindles.w>.5;
  float group=floor(tag/32.);
  float k=mod(tag,32.);
  float courier=step(15.5,mod(tint.w,32.));
  identity=mod(floor(tint.w/2.),8.);
  brake=mod(tint.w,2.);
  label=(clamp(hub,.018,.982)+vec2(identity,k-13.))*.125;
  if(!heavy){
    float style=floor(tint.w/32.);
    p.z*=style==3.?.883:style>=4.?1.137:1.;
    if(k==5.&&style!=2.)p=vec3(0.,.861,.0);
    if(k==6.&&style!=2.)k=1.;
    if(style==5. && (k==2.||k==1.)&&aPosition.y>1.){
      p.z*=1.53;
      p.y+=.594;
    }else if(style==4. && p.y>1.)p.y+=.24;
  }
  vec2 axle=vec2(group>.5&&group<2.5?spindles.x:0.,group<1.5?spindles.y:spindles.z);
  if(axle.x>.0){
    float angle=-site.y/axle.x;
    float a=cos(angle),b=sin(angle);
    mat2 roll=mat2(a,b,-b,a);
    p.yz=axle+roll*(p.yz-axle);
    n.yz=roll*n.yz;
  }
  if(group>2.5&&courier<.5)p=vec3(0.,.61,.3);
  fromEye=(vec3(site.x,0.,site.z)-view_position)+basis*p;
  normal=basis*n;
  local=aPosition;
  vec3 panel=heavy?aColor.rgb:aColor.rgb*aColor.rgb;
  vec3 color=tint.rgb*tint.rgb;
  if(k==1. || k==6.){
    if(k==6. && color.g>color.r)color=vec3(.967,.498,.019);
    panel=color*(heavy?panel:vec3(1.));
    k=1.;
  }
  if(k==11.){
    vec3 helmet=identity<2.?vec3(.013,.014,.021):identity<5.?vec3(.78,.765,.643):color;
    panel*=helmet;
    k=1.;
  }else if(k==22.){
    panel*=courier>.5?vec3(.026,.183,.127):vec3(.869,.114,.021);
    k=12.;
  }
  paint=vec4(panel,k);
  gl_Position=projectRelative(fromEye);
}`
const fragmentGLSL =
  common +
  details +
  varying +
  paintResponse +
  `
uniform sampler2D graphics;
uniform sampler2D spraySoil;
uniform sampler2D trimSlope;
void main(){
  vec3 world=view_position+fromEye;
  vec3 ray=fromEye;
  float d=length(ray);
  if(d<.09)discard;
  ray/=d;
  vec3 n=normalize(normal);
  if(dot(n,ray)>0.)n=-n;
  int k=int(paint.w+.5);
  vec3 light;
  vec2 q=vec2(dot(local,vec3(.93,.0,.641)),local.y+.359*local.z);
  float nearEye=1.-smoothstep(4.,16.,d);
  vec2 grain=texture2D(trimSlope,q*1.7,-.31).rg*2.-1.;
  vec3 soil=texture2D(spraySoil,q*.91,-.28).rgb;
  float salt=1.-smoothstep(.21,.426,soil.r);
  float splashed=clamp((.36+.72*salt)*(1.-smoothstep(.122,1.06,local.y)),0.,1.);
  vec3 decal=texture2D(graphics,label).rgb;
  if(k==3)light=vec3(5.3,7.61,8.94);
  else if(k==4){
    float optic=.84+.16*cos(local.x*419.+local.y*137.)*nearEye;
    light=vec3(1.,.017,.009)*(3.1+brake*10.1)*optic;
  }else if(k==5)light=vec3(.976,.99,.624)*1.62;
  else if(k==16)light=decal*1.84;
  else{
    bool screen=k==2||k==20;
    float rough=screen?.097:k==1?.187:k==7?.251:k==9?.27:.53;
    float metal=screen?.18:k==1?.136:k==7?.74:0.;
    vec3 surface=paint.rgb;
    if(screen)surface*=.218;
    if(k==8)surface*=.76+.4*salt;
    if(k==21)rough=.377;
    if(k==12)rough=.591;
    if(k>=13 && k<=19) {
      surface=decal;
      if(k==13&&(spindles.w==2.||spindles.w==5.))surface*=vec3(1.,.719,.117);
    }
    vec3 beads=beadSlope(q*86.,.194);
    float wet=nearEye*(1.-viaductCover(-world.z)*.73);
    vec2 frost=grain*(k==12?.64:.047)+beads.xy*wet*.44;
    n=microSurface(n,fromEye,q,frost);
    rough=mix(rough,.076,beads.z*wet);
    surface=mix(surface,surface*vec3(.66,.62,.56)+vec3(.039,.032,.024),splashed*.498);
    rough=clamp(rough+.056*splashed+.048*(salt-.59),.089,.709);
    light=bodyLight(world,n,ray,surface,rough,metal,0.,1.);
    if(k==9||k==10)light+=surface*(.084+headlight(world)*.537);
    if(k==13||k==19)light+=surface*.263;
    if(k==8)light*=.68;
  }
  gl_FragColor=vec4(displayLight(haze(light,world,d)),1.);
}`
const taxi = [
  0xff3285, 0x098543, 0x198c56, 0xff427e, 0x10ac64, 0xec3376, 0xff7d32, 0xdd368f, 0x239df1, 0x16803a,
  0xffd323, 0xff438e,
]
const fleet = [
  0x304264, 0xd3c2a8, 0x9aa9bd, 0xeeeef1, 0x801d27, 0x488597, 0x33394d, 0x424447, 0xbcc5cc, 0x768099,
  0xcd3631, 0xe6e1d3,
]
const coats = [
  0xee5732, 0xce3184, 0x1c9d72, 0x396afa, 0x19955b, 0x118672, 0x483a73, 0xefd86c, 0x233349, 0x474552,
  0x704024, 0xfc7f28,
]

function row(
  lights: Lights,
  root: Entity,
  kind: BodyStyle,
  mat: ShaderMaterial,
  mesh: Mesh,
  suffix: string,
  layer?: number,
  simple = false,
) {
  const device = lights.app.graphicsDevice
  const cars = instance(root, `Traffic · ${kind}${suffix}`, mesh, mat, layer)
  const mi = cars.render?.meshInstances[0]
  if (!mi) throw new Error('Empty traffic mesh')
  mi.setParameter('spindles', simple ? standard : axles[kind])
  const format = new VertexFormat(device, [
    { semantic: SEMANTIC_ATTR12, components: 4, type: TYPE_FLOAT32 },
    { semantic: SEMANTIC_ATTR13, components: 4, type: TYPE_FLOAT32 },
  ])
  const capacity = 160,
    data = new Float32Array(8 * capacity)
  const buffer = new VertexBuffer(device, format, capacity, { usage: BUFFER_DYNAMIC, data })
  mi.setInstancing(buffer)
  lights.app.on('destroy', () => buffer.destroy())
  const group = mi
  let cursor = 0
  function place(car: Readonly<Vehicle>) {
    const c = (car.shape === 'taxi' ? taxi : car.shape === 'scooter' ? coats : fleet)[car.paint] ?? 0x3e4567
    data[cursor++] = car.x
    data[cursor++] = car.travel
    data[cursor++] = -car.s
    data[cursor++] = car.h + (car.direction < 0 ? Math.PI : 0)
    data[cursor++] = (c >> 16) / 255
    data[cursor++] = ((c >> 8) & 255) / 255
    data[cursor++] = (c & 255) / 255
    data[cursor++] =
      Number(car.brake) + 2 * (car.id % 8) + (car.paint % 3 === 0 ? 16 : 0) + 32 * vehicleCode[car.shape]
  }
  function draw() {
    group.instancingCount = cursor / 8
    if (cursor) buffer.setData(data)
    cursor = 0
  }
  return { place, draw }
}
export async function traffic(
  lights: Lights,
  root: Entity,
  rear: number,
  fleet: Asset<'container'>[],
  camera: Entity,
  detail: number,
  reflected: number,
  next: () => Promise<void>,
) {
  const mat = lights.bind(
    new ShaderMaterial({
      uniqueName: 'Bangkok traffic',
      attributes: { ...attributes, hub: SEMANTIC_TEXCOORD0, site: SEMANTIC_ATTR12, tint: SEMANTIC_ATTR13 },
      vertexGLSL,
      fragmentGLSL: withDepth(fragmentGLSL),
    }),
  )
  lights.street.bind(mat)
  mat.setParameter('graphics', fleetGraphics(lights.app))
  mat.setParameter('spraySoil', lights.maps.cement)
  mat.setParameter('trimSlope', lights.maps.leatherNormal)
  const kit = {} as Record<
    BodyStyle,
    { close: ReturnType<typeof row>; mid: ReturnType<typeof row>; wet: ReturnType<typeof row> }
  >
  for (const [i, kind] of vehicleTypes.entries()) {
    const mesh = fleet[i]?.resource?.renders[0]?.resource?.meshes?.[0]
    if (!mesh) throw new Error(`Missing Bangkok ${kind}`)
    const { mid, wet } = middleDistance(lights.app, mesh, kind === 'scooter', axles[kind])
    kit[kind] = {
      close: row(lights, root, kind, mat, mesh, ' · close', detail),
      mid: row(lights, root, kind, mat, mid, '', detail),
      wet: row(lights, root, kind, mat, wet, ' · water', reflected),
    }
    await next()
  }
  const carShape = distant(lights.app, false),
    scooterShape = distant(lights.app, true)
  const farCar = row(lights, root, 'compact', mat, carShape, ' · distant', undefined, true)
  const farBike = row(lights, root, 'scooter', mat, scooterShape, ' · distant', undefined, true)
  const rearCar = row(lights, root, 'compact', mat, carShape, ' · mirror', rear, true)
  const rearBike = row(lights, root, 'scooter', mat, scooterShape, ' · mirror', rear, true)
  const beamCar = row(lights, root, 'compact', mat, carShape, ' · shadow', lights.beam.layer, true)
  const beamBike = row(lights, root, 'scooter', mat, scooterShape, ' · shadow', lights.beam.layer, true)
  return (run: RideView, helmet: boolean) => {
    const eye = camera.getPosition()
    const ray = camera.forward
    const device = lights.app.graphicsDevice
    const angle = Math.tan(((camera.camera?.fov ?? 65) * Math.PI) / 360)
    const range = Math.min(32, Math.max(14.5, 10.8 / angle)) ** 2
    const halfWidth = (angle * device.width) / device.height
    const span = 1 / Math.max(0.16, Math.hypot(ray.x, ray.z))
    for (const v of run.traffic) {
      const d = Math.abs(v.s - run.s)
      if (d > 326) continue
      const small = v.shape === 'scooter'
      if (helmet && v.s < run.s + 4 && d < 124) (small ? rearBike : rearCar).place(v)
      const dx = v.x - eye.x,
        dz = -v.s - eye.z
      const forward = (dx * ray.x + dz * ray.z) * span
      const sideways = Math.abs(dx * ray.z - dz * ray.x) * span
      const margin = v.half + 2.58
      const casts = v.s > run.s && v.s - run.s < 34 && Math.abs(run.x - v.x) < (v.s - run.s) * 0.75 + 1
      if (casts) (small ? beamBike : beamCar).place(v)
      if (forward < -margin || sideways > (forward + margin) * halfWidth * span + margin) continue
      if (d > 93) {
        if (small) farBike.place(v)
        else farCar.place(v)
      } else {
        const slot = kit[v.shape]
        if (dx * dx + dz * dz < range) slot.close.place(v)
        else slot.mid.place(v)
        slot.wet.place(v)
      }
    }
    for (const kind of vehicleTypes) {
      kit[kind].close.draw()
      kit[kind].mid.draw()
      kit[kind].wet.draw()
    }
    farCar.draw()
    farBike.draw()
    beamCar.draw()
    beamBike.draw()
    if (helmet) {
      rearCar.draw()
      rearBike.draw()
    }
  }
}
