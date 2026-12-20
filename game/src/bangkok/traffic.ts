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
import { vehiclePaint } from './emitters.ts'
import { instance } from './geometry.ts'
import { common, type Lights, withDepth } from './light.ts'
import { attributes, varying, vehicleResponse } from './materials.ts'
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
uniform spindles: vec4f;
varying local: vec4f;
varying label: vec2f;
varying brake: f32;
varying identity: f32;
`
const vertexWGSL =
  varying +
  details +
  `
attribute aPosition: vec3f;
attribute aNormal: vec3f;
attribute aColor: vec4f;
attribute site: vec4f;
attribute hub: vec2f;
attribute tint: vec4f;
${projection}
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  let c = cos(site.w);
  let s = sin(site.w);
  let basis = mat3x3f(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
  var p = aPosition;
  var n = aNormal;
  let tag = floor(aColor.w * 255.0 + 0.5);
  let heavy = uniform.spindles.w > 0.5;
  let group = floor(tag / 32.0);
  var k = tag % 32.0;
  let courier = step(15.5, tint.w % 32.0);
  output.identity = floor(tint.w / 2.0) % 8.0;
  output.brake = tint.w % 2.0;
  output.label = (clamp(hub, vec2f(0.018), vec2f(0.982)) + vec2f(output.identity, k - 13.0)) * 0.125;
  if (!heavy) {
    let style = floor(tint.w / 32.0);
    p.z *= select(select(1.0, 1.137, style >= 4.0), 0.883, style == 3.0);
    if (k == 5.0 && style != 2.0) { p = vec3f(0.0, 0.861, 0.0); }
    if (k == 6.0 && style != 2.0) { k = 1.0; }
    if (style == 5.0 && (k == 2.0 || k == 1.0) && aPosition.y > 1.0) {
      p.z *= 1.53;
      p.y += 0.594;
    } else if (style == 4.0 && p.y > 1.0) { p.y += 0.24; }
  }
  let axle = vec2f(select(0.0, uniform.spindles.x, group > 0.5 && group < 2.5), select(uniform.spindles.z, uniform.spindles.y, group < 1.5));
  if (axle.x > 0.0) {
    let angle = -site.y / axle.x;
    let a = cos(angle);
    let b = sin(angle);
    let roll = mat2x2f(a, b, -b, a);
    p = vec3f(p.x, axle + roll * (p.yz - axle));
    n = vec3f(n.x, roll * n.yz);
  }
  if (group > 2.5 && courier < 0.5) { p = vec3f(0.0, 0.61, 0.3); }
  output.fromEye = (vec3f(site.x, 0.0, site.z) - uniform.view_position) + basis * p;
  output.normal = basis * n;
  output.local = vec4f(aPosition, aNormal.x);
  var panel = select(aColor.rgb * aColor.rgb, aColor.rgb, heavy);
  var color = tint.rgb * tint.rgb;
  if (k == 1.0 || k == 6.0) {
    if (k == 6.0 && color.g>color.r) { color = vec3f(0.967, 0.498, 0.019); }
    panel = color * select(vec3f(1.0), panel, heavy);
    k = 1.0;
  }
  if (k == 11.0) {
    let helmet = select(select(color, vec3f(0.78, 0.765, 0.643), output.identity < 5.0), vec3f(0.013, 0.014, 0.021), output.identity < 2.0);
    panel *= helmet;
    k = 1.0;
  } else if (k == 22.0) {
    panel *= select(vec3f(0.869, 0.114, 0.021), vec3f(0.026, 0.183, 0.127), courier > 0.5);
    k = 12.0;
  }
  output.paint = vec4f(panel, k);
  output.position = projectRelative(output.fromEye);
  return output;
}`
const fragmentWGSL =
  common +
  details +
  varying +
  vehicleResponse +
  `
var graphics: texture_2d<f32>;
var graphicsSampler: sampler;
var spraySoil: texture_2d<f32>;
var spraySoilSampler: sampler;
var trimSlope: texture_2d<f32>;
var trimSlopeSampler: sampler;
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let world = uniform.view_position + fromEye;
  var ray = fromEye;
  let d = length(ray);
  ray /= max(d, 0.001);
  var n = normalize(normal);
  if (dot(n, ray) > 0.0) { n = -n; }
  var k = i32(paint.w + 0.5);
  var light: vec3f;
  let q = vec2f(dot(local.xyz, vec3f(0.93, 0.0, 0.641)), local.y + 0.359 * local.z);
  let nearEye = 1.0 - smoothstep(4.0, 16.0, d);
  let grain = textureSampleBias(trimSlope, trimSlopeSampler, q * 1.7, -0.31).rg * 2.0 - 1.0;
  let soil = textureSampleBias(spraySoil, spraySoilSampler, q * 0.91, -0.28).rgb;
  let salt = 1.0 - smoothstep(0.21, 0.426, soil.r);
  let splashed = clamp((0.36 + 0.72 * salt) * (1.0 - smoothstep(0.122, 1.06, local.y)), 0.0, 1.0);
  let decal = textureSample(graphics, graphicsSampler, label).rgb;
  let basis = surfaceBasis(n, fromEye, q);
  let span = length(fwidth(q));
  let beads = beadSlope(q * 86.0, 0.194);
  let wet = nearEye * (1.0 - viaductCover(-world.z) * 0.73) * (1.0 - smoothstep(0.002, 0.011, span));
  let frost = grain * (select(0.047, 0.64, k == 12)) + beads.xy * wet * 0.44;
  n = normalize(n + basis * frost);
  let variance = normalVariance(n);
  if (k == 3) { light = vec3f(5.3, 7.61, 8.94); }
  else if (k == 4) {
    let optic = 0.84 + 0.16 * cos(local.x * 419.0 + local.y * 137.0) * nearEye;
    light = vec3f(1.0, 0.017, 0.009) * (3.1 + brake * 10.1) * optic;
  } else if (k == 5) { light = vec3f(0.976, 0.99, 0.624) * 1.62; }
  else if (k == 16) { light = decal * 1.84; }
  else {
    var rough = 0.53;
    var metal = 0.0;
    var surface = saturate(paint.rgb);
    switch k {
      case 1: { rough = 0.187; metal = 0.136; }
      case 2, 20: { rough = 0.097; metal = 0.18; surface *= 0.218; }
      case 7: { rough = 0.251; metal = 0.74; }
      case 8: { surface *= 0.76 + 0.4 * salt; }
      case 9: { rough = 0.27; }
      case 12: { rough = 0.591; }
      case 21: { rough = 0.377; }
      default: {}
    }
    if (k >= 13 && k <= 19) {
      surface = decal;
      if (k == 13 && (uniform.spindles.w == 2.0 || uniform.spindles.w == 5.0)) { surface *= vec3f(1.0, 0.719, 0.117); }
    }
    rough = mix(rough, 0.076, beads.z * wet);
    surface = mix(surface, surface * vec3f(0.66, 0.62, 0.56) + vec3f(0.039, 0.032, 0.024), splashed * 0.498);
    rough = clamp(rough + 0.056 * splashed + 0.048 * (salt - 0.59), 0.089, 0.709);
    rough = filteredRoughness(rough, variance + metal * 0.009 * smoothstep(0.004, 0.037, span));
    var openness = 1.0;
    if (uniform.spindles.w > 1.5 && (k == 8 || k == 7 || k == 0)) {
      let radius = uniform.spindles.x;
      let axle = min(abs(local.z - uniform.spindles.y), abs(local.z - uniform.spindles.z));
      let radial = length(vec2f(axle, local.y - radius)) / radius;
      let arch = 1.0 - smoothstep(1.02, 1.34, radial);
      openness -= arch * smoothstep(1.10, 2.0, world.y / radius) * (0.86 - 0.35 * saturate(abs(local.w)));
    }
#ifdef LOW_LIGHTING
    let reflection = surroundings(world, reflect(ray, n), rough);
    let f0 = mix(vec3f(0.05), surface, metal);
    let spill = glowAt(world) + vec3f(0.13, 0.17, 0.25);
    light = surface * (spill * (0.63 + 0.37 * n.y) + ledWhite * headlight(world));
    light += reflection * fresnel(f0, dot(n, -ray)) * specularVisibility(dot(n, -ray), openness, rough) + lampGlint(world, n, -ray, f0, rough) * openness;
#else
    light = vehicleLight(world, n, ray, surface, rough, metal, 0.0, openness, vec3f(0));
#endif
    if (k == 12) {
      let cloth = lampSheen(world, n, -ray, 0.78);
      light += sqrt(surface) * (0.52 * cloth + 0.064 * oneMinus5(dot(n, -ray)));
    }
    if (k == 9 || k == 10) { light += surface * (0.084 + headlight(world) * 0.537); }
    if (k == 13 || k == 19) { light += surface * 0.263; }
    if (k == 8) { light *= 0.68; }
  }
  output.color = vec4f(displayLight(haze(light, world, d)), 1.0);
  return output;
}`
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
    const c = vehiclePaint(car)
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
      ...lights.glsl?.traffic,
      attributes: { ...attributes, hub: SEMANTIC_TEXCOORD0, site: SEMANTIC_ATTR12, tint: SEMANTIC_ATTR13 },
      vertexWGSL,
      fragmentWGSL: withDepth(fragmentWGSL),
    }),
  )
  lights.street.bind(mat)
  mat.setParameter('graphics', fleetGraphics(lights.app))
  if (lights.maps.detail) {
    mat.setParameter('spraySoil', lights.maps.detail.cement)
    mat.setParameter('trimSlope', lights.maps.detail.leatherNormal)
  }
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
  return (run: RideView, helmet: boolean, simple: boolean) => {
    const eye = camera.getPosition()
    const ray = camera.forward
    const device = lights.app.graphicsDevice
    const angle = Math.tan(((camera.camera?.fov ?? 65) * Math.PI) / 360)
    const range = simple ? 7 ** 2 : Math.min(32, Math.max(14.5, 10.8 / angle)) ** 2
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
