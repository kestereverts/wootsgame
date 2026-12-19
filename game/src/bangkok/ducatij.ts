import {
  BLEND_NORMAL,
  type ContainerResource,
  Entity,
  Mat4,
  Mesh,
  type RenderComponent,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
  Texture,
  Vec3,
} from 'playcanvas'
import type { BusCamera, Direction } from '../city/cameras.ts'
import { lines } from '../shaders/filtering.ts'
import { painted } from '../shaders/numerics.ts'
import { nightRules, type RideView } from '../simulation/bangkok.ts'
import { axleSpan, frontRadius, rearRadius } from '../simulation/motorcycle.ts'
import { projection } from '../world/projection.ts'
import { instance } from './geometry.ts'
import { common, type Lights, withDepth } from './light.ts'
import { attributes, paintResponse, varying } from './materials.ts'
import { cluster, readGeometry } from './vehicles.ts'

const degrees = 180 / Math.PI
const jointLimit = 32
const vertexWGSL =
  varying +
  `
attribute aPosition: vec3f;
attribute aNormal: vec3f;
attribute aColor: vec4f;
attribute panel: vec4f;
uniform jointMatrix: array<mat4x4f,${jointLimit}>;
${projection}
uniform gripTransform: mat4x4f;
uniform bikeMotion: vec4f;
varying finishCode: f32;
varying crown: f32;
varying local: vec3f;
varying localN: vec3f;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.localN = aNormal;
  output.local = aPosition;
  let transform = uniform.jointMatrix[i32(panel.x + 0.5)];
  output.finishCode = panel.y;
  output.crown = panel.z;
  let motion = i32(panel.w);
  var point = aPosition;
  var direction = aNormal;
  if (motion == 3) {
    let hem = (1.0 - smoothstep(0.051, 0.188, point.y)) * smoothstep(-0.085, 0.052, point.z);
    let gust = mix(uniform.bikeMotion.x, uniform.bikeMotion.y, smoothstep(-0.13, 0.13, point.x));
    point += hem * gust * vec3f(2.4 * point.x, 0.71, 0.84);
    direction.y += 7.0 * hem * gust;
  } else if (motion == 4) {
    // The coil alone changes length. Apply the inverse transpose along its axis.
    direction.y /= dot(transform[1].xyz, transform[1].xyz);
  } else if (panel.y == 2.0 && panel.z > 0.0) {
    // Merge the leading and trailing edges of the grooves as the tread rolls past.
    let tangent = vec3f(0.0, -point.z, point.y) / max(length(point.yz), 0.01);
    direction -= tangent * (dot(direction, tangent) * uniform.bikeMotion.w * 0.87);
  }
  output.fromEye = relativePoint(transform, point);
  output.normal = mat3x3f(transform[0].xyz, transform[1].xyz, transform[2].xyz) * direction;
  if (motion == 1 || motion == 2) {
    // Rider and steering pivots in the neutral glTF differ by hip minus neck.
    let grasp = select(smoothstep(0.339, 0.655, -output.local.z), 1.0, motion == 2);
    let hand = relativePoint(uniform.gripTransform, output.local + vec3f(0.0, 0.028, 0.782));
    output.fromEye = mix(output.fromEye, hand, grasp);
    output.normal = mix(output.normal, mat3x3f(uniform.gripTransform[0].xyz, uniform.gripTransform[1].xyz, uniform.gripTransform[2].xyz) * aNormal, grasp);
  }
  output.paint = aColor;
  output.position = projectRelative(output.fromEye);
  return output;
}`
const fragmentWGSL =
  lines +
  painted +
  common +
  varying +
  paintResponse +
  `
varying finishCode: f32;
varying crown: f32;
uniform bikeMotion: vec4f;
var rubberMark: texture_2d<f32>;
var rubberMarkSampler: sampler;
var leatherSlope: texture_2d<f32>;
var leatherSlopeSampler: sampler;
var leatherGrain: texture_2d<f32>;
var leatherGrainSampler: sampler;
var weathering: texture_2d<f32>;
var weatheringSampler: sampler;
varying local: vec3f;
varying localN: vec3f;
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let world = uniform.view_position + fromEye;
  var ray = fromEye;
  let distanceToEye = length(ray);
  ray /= max(0.001, distanceToEye);
  var n = normalize(normal);
  if (dot(n, ray) > 0.0) { n = -n; }
  let k = i32(finishCode + 0.5);
  let pigment = painted4(paint);
  var albedo = pigment.rgb;
  let dominant = abs(localN);
  let q = select(select(local.xy, local.zy, dominant.x>dominant.z), local.xz, dominant.y>max(dominant.x, dominant.z));
  let grainQ = q / 0.4;
  let grain = textureSampleBias(leatherSlope, leatherSlopeSampler, grainQ, -0.45).xy * 2.0 - 1.0;
  let nap = textureSampleBias(leatherGrain, leatherGrainSampler, grainQ, -0.34).r;
  let scuff = textureSample(weathering, weatheringSampler, q * vec2f(2.5, 4.23)).rg - 0.5;
  var rough = 0.164 + 0.041 * nap;
  var metal = 0.091;
  var opacity = 1.0;
  let wet = 1.0 - viaductCover(-world.z) * 0.58;
  var bump = scuff * 0.044;
  let t = atan2(local.z, local.y) * 0.15915494;
  let radius = length(local.yz);
  let stripe = clamp((radius - 0.237) / (0.022 + step(0.31, crown) * 0.013), 0.0, 1.0);
  let markUV = vec2f(-t * sign(local.x), 1.0 - stripe);
  let markDx = dpdx(markUV);
  let markDy = dpdy(markUV);
  let weaveQ = vec2f(q.x - q.y, q.x + q.y) * 173.0;
  let weaveFade = 1.0 - smoothstep(0.35, 1.08, length(fwidth(weaveQ)));
  let linkSpan = fwidth(crown);
  let bandSpan = fwidth(radius) * 178.25;
  if (k == 1 || k == 8) {
    rough = 0.29 - 0.13 * albedo.b + 0.068 * nap;
    metal = 0.86;
    bump = vec2f(0.094 * scuff.x, 0.032 * scuff.y);
    if (k == 8) {
      let station = dot(local.yz, vec2f(0.378, 0.925));
      let inlet = station + 0.254 - select(0.128, 0.185, local.y - 0.409 * local.z > 0.141);
      let seam = abs(inlet + 0.005 * scuff.x);
      let straw = exp(-seam * 17.0);
      let oxide = exp(-abs(seam - 0.018) * 79.0);
      albedo *= mix(vec3f(1.0), vec3f(1.16, 0.79, 0.46), straw);
      albedo = mix(albedo, vec3f(0.18, 0.20, 0.47), 0.84 * oxide);
      rough = 0.286 + 0.088 * scuff.x;
      bump = vec2f(0.038, 0.14) * scuff;
    }
  } else if (k == 2) {
    rough = 0.497 + nap * 0.137;
    metal = 0.0;
    albedo *= 0.74 + 0.44 * nap;
    bump = scuff * 0.31;
    if (crown > 0.01) {
      let shoulder = abs(local.x) / (select(0.098, 0.061, crown < 0.31));
      let writing = textureSampleGrad(rubberMark, rubberMarkSampler, markUV, markDx, markDy).r;
      let tyreBand = 1.0 - smoothstep(0.75, 0.99, shoulder);
      let track = 1.0 - smoothstep(0.06, 0.38, shoulder);
      let ring = lineCoverage(radius * 178.25, 0.18, bandSpan) * (1.0 - tyreBand);
      let water = wet * tyreBand;
      albedo = mix(albedo, vec3f(0.011,0.014,0.021), uniform.bikeMotion.w * tyreBand * 0.72);
      albedo *= 1.04 - 0.22 * track + ring * 0.31 + writing * 2.91;
      rough = mix(0.487 + ring * 0.12 - 0.13 * writing, 0.373 - 0.112 * track, water);
      bump *= 1.0 - 0.77 * water;
    }
  } else if (k == 3) {
    let weave = sin(weaveQ.x * 6.28) * sin(weaveQ.y * 6.28) * weaveFade;
    albedo *= 0.89 + 0.31 * weave;
    rough = 0.29 + 0.068 * weave;
    bump += (0.024*weaveFade)*sin(weaveQ.yx*6.28);
    metal = 0.29;
    bump += vec2f(0.013, -0.009) * weave;
  } else if (k == 4) {
    rough = 0.29 + 0.34 * nap;
    albedo *= 0.81 + 0.51 * nap;
    rough *= 1.0-0.27*wet*max(0.0,n.y);
    metal = 0.01;
    bump = 0.59 * grain + 0.067 * scuff;
  } else if (k == 5 || k == 6) {
    rough = select(0.11, 0.075, k == 5);
    metal = select(0.22, 0.86, k == 5);
    if (k == 6) { opacity = 0.31 + 0.23 * oneMinus5(max(0.0, -dot(ray, n))); }
    bump *= 0.085;
  } else if (k == 9) {
    metal = 0.93;
    rough = 0.21 + 0.045 * nap;
    bump = vec2f(0.012, 0.057) * scuff;
  } else if (k == 11) {
    let pin = crown + uniform.bikeMotion.z;
    let span = max(linkSpan, uniform.bikeMotion.w * 1.7);
    let roller = lineCoverage(pin, 0.44, span);
    let side = smoothstep(0.0045, 0.0075, abs(local.x + 0.157));
    let edge = lineCoverage(pin + 0.5, 0.092, span);
    albedo = mix(albedo * (0.32 + side * 0.68), vec3f(0.46, 0.51, 0.58), roller);
    albedo *= 1.0 - edge * 0.81;
    metal = 0.84;
    rough = 0.32 - 0.14 * roller;
  }
  let beadRadius = 0.211;
  let beads = beadSlope(q * 122.0, beadRadius) + 0.57 * beadSlope(q * 63.0 + 0.21, 0.128);
  let mask = wet * (1.0 - smoothstep(0.085, 0.61, length(fwidth(q * 122.0)))) * (select(1.0, 0.21, k == 2));
  bump += beads.xy * (0.63 * mask);
  rough = mix(rough, 0.069, min(1.0, beads.z * mask));
  let shading = normalize(n + surfaceBasis(n, fromEye, q) * bump);
  let visibility = 0.085 + 0.915 * sqrt(pigment.a);
  var light = bodyLight(world, shading, ray, albedo, rough, metal, 1.0, visibility);
  if (k == 7) {
    light = albedo * select(4.7, 3.1 + 4.7 * uniform.weather.z, albedo.r > 0.72 && albedo.g < 0.11);
  } else if (k == 10) {
    light = light * 0.21 + albedo * (0.23 + 13.0 * uniform.weather.z);
  } else if (k == 9) {
    // The stamped faces reflect a soft horizon. Keep separate sky-facing and down-facing bevels.
    let up = vec3f(0.0, 0.9394, -0.3429);
    let face = smoothstep(0.76, 0.98, dot(localN, vec3f(0.0, 0.3429, 0.9394)));
    let height = dot(local, up) + 0.016 * (reflect(ray, shading).y - 0.34);
    let horizon = 0.58 + 0.41 * smoothstep(-0.001, 0.014, height)
                - 0.34 * exp(-abs(height + 0.001) * 211.0);
    let bevel = 0.15 + 1.62 * smoothstep(-0.18, 0.68, dot(localN, up) - 0.27 * localN.x);
    let silver = albedo * vec3f(0.88, 0.965, 1.0) * (0.68 + 0.32 * visibility);
    light = silver * mix(bevel, horizon, face) + light / (light + 0.68) * (1.35 - 0.76 * face);
  } else if (k == 1 || k == 8 || k == 11) {
    let rim = clamp(0.48 + 0.52 * reflect(ray, shading).y, 0.0, 1.0);
    light += albedo * (visibility * (0.13 + 0.41 * rim * rim)) * vec3f(0.76, 0.86, 1.0);
  } else if (k == 4) {
    let grazing = 1.0 - clamp(-dot(n, ray), 0.0, 1.0);
    light += vec3f(0.047, 0.071, 0.105) * (grazing * grazing * visibility * nap);
  }
  output.color = vec4f(displayLight(light), opacity);
  return output;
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
  'Exhaust titanium',
  'Satin silver',
  'Stop optic',
  'Roller chain',
]
function bikeMaterial(light: Lights, clear: boolean) {
  const mat = light.bind(
    new ShaderMaterial({
      uniqueName: 'Ducatij lacquer',
      attributes: { ...attributes, panel: SEMANTIC_TEXCOORD0 },
      vertexWGSL,
      fragmentWGSL: withDepth(fragmentWGSL),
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
  const mesh = tyre.render?.meshInstances[0]?.mesh
  if (!mesh) throw new Error('Ducatij tyre surface missing')
  const vertices = new Float32Array(mesh.vertexBuffer.numVertices * 3)
  mesh.getPositions(vertices)
  // Sharp edges split normals in glTF. Test each position only once, keeping
  // distinct points even if their projections happen to share the same key.
  const seen = new Map<number, number>()
  let end = 0
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i] ?? 0,
      y = vertices[i + 1] ?? 0,
      z = vertices[i + 2] ?? 0
    const key = (x * 256 + y) * 256 + z
    const j = seen.get(key)
    if (j !== undefined && vertices[j] === x && vertices[j + 1] === y && vertices[j + 2] === z) continue
    seen.set(key, end)
    vertices[end++] = x
    vertices[end++] = y
    vertices[end++] = z
  }
  return () => {
    const m = tyre.getWorldTransform().data
    const a = m[1] ?? 0,
      b = m[5] ?? 0,
      c = m[9] ?? 0
    let low = Infinity
    for (let i = 0; i < end; i += 3)
      low = Math.min(low, a * (vertices[i] ?? 0) + b * (vertices[i + 1] ?? 0) + c * (vertices[i + 2] ?? 0))
    return low + (m[13] ?? 0)
  }
}

type Panel = {
  geometry: ReturnType<typeof readGeometry>
  joint: number
  finish: number
  radius: number
  motion: number
}

function motionChannel(name: string) {
  if (name.startsWith('Sleeve ')) return 1
  if (name.startsWith('Glove ')) return 2
  if (name === 'Storm jacket') return 3
  if (name === 'Shock spring') return 4
  return 0
}

// Each end of a straight run is tangent to its sprocket. Interpolate the pin
// number along the run, then around the rear hub, without a UV seam at the axle.
function chainPin(y: number, z: number) {
  const front = z < 0.25
  const angle = Math.atan2(front ? -y : -y - 0.125, front ? z : z - 0.551) + Math.PI / 2
  return (angle * 42) / (2 * Math.PI) - (front ? Math.sign(y) * (0.561169 / 0.015875) : 0)
}

// Like Fleet 317, pack opaque surfaces together. Keep the local coordinates for
// the grain and tread, and transform each vertex by its own animated joint.
function panels(
  lights: Lights,
  bike: Entity,
  name: string,
  parts: Panel[],
  material: ShaderMaterial,
  layer: number,
  reflection = false,
) {
  const surfaces = parts.map(({ geometry, finish }) =>
    reflection ? cluster(geometry, finish === 7 || finish === 10 ? 0.025 : 0.065) : geometry,
  )
  let count = 0,
    total = 0
  for (const surface of surfaces) {
    count += surface.positions.length / 3
    total += surface.indices.length
  }
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    colors = new Float32Array(count * 4),
    tags = new Float32Array(count * 4)
  const indices = count > 65535 ? new Uint32Array(total) : new Uint16Array(total)
  let base = 0,
    offset = 0
  for (const [k, { joint, finish, radius, motion }] of parts.entries()) {
    const surface = surfaces[k]
    if (!surface) throw new Error('Missing bike panel')
    const end = base + surface.positions.length / 3
    positions.set(surface.positions, 3 * base)
    normals.set(surface.normals, 3 * base)
    colors.set(surface.colors, 4 * base)
    for (let i = base * 4; i < end * 4; i += 4) {
      tags[i] = joint
      tags[i + 1] = finish
      const p = (i / 4) * 3
      tags[i + 2] = finish === 11 ? chainPin(positions[p + 1] ?? 0, positions[p + 2] ?? 0) : radius
      tags[i + 3] = motion
    }
    for (const index of surface.indices) indices[offset++] = base + index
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

function frontCompression(bike: { readonly frontCompression: number } | { readonly fork: number }) {
  return 'frontCompression' in bike ? bike.frontCompression : bike.fork
}

function monoshock(bike: Entity, body: Entity, swing: Entity) {
  const shock = part(bike, 'Monoshock')
  const spring = part(shock, 'Shock spring')
  const rod = part(shock, 'Shock rod')
  const eye = part(swing, 'Shock eye').getLocalPosition()
  const mount = shock.getLocalPosition()
  const rest = -rod.getLocalPosition().y
  const winding = rest + spring.getLocalPosition().y - 0.055
  const offset = new Vec3()
  const inverse = new Mat4()
  return () => {
    // Stay in the common wheelie frame. World-space subtraction loses mm near the finish.
    swing.getLocalTransform().transformPoint(eye, offset)
    inverse.invert(body.getLocalTransform()).transformPoint(offset, offset).sub(mount)
    const length = Math.hypot(offset.y, offset.z)
    shock.setLocalEulerAngles(Math.atan2(-offset.z, -offset.y) * degrees, 0, 0)
    rod.setLocalPosition(0, -length, 0)
    spring.setLocalScale(1, 1 + (length - rest) / winding, 1)
  }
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
  const motion = new Float32Array(4)
  const visorOffset = new Float32Array(2)
  solid.setParameter('bikeMotion', motion)
  tint.setParameter('bikeMotion', motion)
  solid.setParameter('jointMatrix[0]', matrices)
  tint.setParameter('jointMatrix[0]', matrices)
  const frame: Panel[] = [],
    upper: Panel[] = [],
    glass: Panel[] = []
  for (const [joint, panel] of anatomy.entries()) {
    panel.enabled = false
    const name = panel.entity.name
    const radius = name === 'Front tyre' ? frontRadius : name === 'Rear tyre' ? rearRadius : 0
    const moving = motionChannel(name)
    for (const mi of panel.meshInstances) {
      const finish = finishes.indexOf(mi.material?.name.replace('404 | ', '') ?? '')
      if (finish < 0 || !mi.mesh) throw new Error(`Missing Ducatij finish on ${name}`)
      const group = finish === 6 ? glass : /^(Storm jacket|Helmet|Iridium visor)$/.test(name) ? upper : frame
      group.push({
        geometry: readGeometry(mi.mesh, false),
        joint,
        finish,
        radius,
        motion: moving,
      })
    }
  }
  panels(lights, bike, '404 · fairing and chassis', frame, solid, detail)
  const upperBody = panels(lights, bike, '404 · racing leathers', upper, solid, detail)
  panels(lights, bike, '404 · flyscreen', glass, tint, detail)
  await next()
  const mirrored = [...frame, ...upper].filter(({ finish }) => finish !== 9 && finish !== 11)
  panels(lights, bike, '404 · reflection', mirrored, solid, reflected, true)
  const bank = part(bike, 'Ducatij 404 R'),
    lift = part(bike, 'Wheelie'),
    body = part(bike, 'Sprung frame'),
    neck = part(bike, 'Steering head'),
    sliders = part(bike, 'Fork sliders'),
    front = part(bike, 'Front wheel'),
    rear = part(bike, 'Rear wheel'),
    swing = part(bike, 'Single-sided swingarm'),
    tail = part(bike, 'Afterburners'),
    keys = part(neck, 'Keychain'),
    torso = part(bike, 'Rider'),
    jacket = part(bike, 'Storm jacket'),
    head = part(bike, 'Head'),
    visor = part(head, 'Iridium visor')
  const moveShock = monoshock(bike, body, swing)
  const grips = neck.getWorldTransform().data
  solid.setParameter('gripTransform', grips)
  tint.setParameter('gripTransform', grips)
  const rearGround = contact(part(bike, 'Rear tyre')),
    frontGround = contact(part(bike, 'Front tyre'))
  const slidersAtRest = sliders.getLocalPosition().clone()
  const swingAtRest = swing.getLocalPosition().clone()
  const eye = new Vec3()
  function update(run: RideView, inside: boolean, seconds: number) {
    const b = run.bike
    bike.setLocalPosition(run.x, 0, -run.s)
    bike.setLocalEulerAngles(0, -b.heading * degrees, 0)
    bank.setLocalEulerAngles(0, 0, -b.lean * degrees)
    lift.setLocalEulerAngles(b.pitch * degrees, 0, 0)
    body.setLocalPosition(0, -b.rear, 0)
    const compression = frontCompression(b)
    const attitude = (b.rear - compression) / axleSpan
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
    moveShock()
    neck.setLocalEulerAngles(0, -b.steer * degrees, 0.37 * b.steer * degrees)
    sliders.setLocalPosition(
      slidersAtRest.x,
      slidersAtRest.y + compression,
      slidersAtRest.z + compression * 0.414,
    )
    front.setLocalEulerAngles(((-degrees * b.frontTravel) / frontRadius) % 360, 0, 0)
    rear.setLocalEulerAngles(((-degrees * b.rearTravel) / rearRadius - sway * degrees) % 360, 0, 0)
    const setback = 'weightShift' in b ? b.weightShift : Math.min(1, b.pitch * 2.7)
    // Load transfer persists through the gearbox's short torque cut.
    const brace = 4.2 * Math.min(1, Math.max(0, (b.rear - compression) / 0.058)) * (1 - setback)
    const tuck = -5.4 * b.tuck - brace + 6.6 * setback + Math.max(0, -b.acceleration) * 0.19
    const wind = Math.min(1, Math.max(0, b.speed / 41)) ** 2
    const pulse = Math.sin(seconds * 73 + b.rearTravel * 0.46) + 0.35 * Math.sin(seconds * 103)
    const vibration = pulse * (0.15 + 0.85 * Math.min(1, b.rpm / 10200))
    const buffet = seconds * 31 + run.s * 0.46
    motion[0] = wind * (0.008 + 0.011 * Math.sin(buffet) + 0.003 * vibration)
    motion[1] = wind * (0.008 + 0.011 * Math.sin(buffet * 1.16 + 1.8) - 0.003 * vibration)
    motion[2] = (((b.rearTravel / rearRadius + sway) * 42) / (2 * Math.PI)) % 2
    motion[3] = Math.min(1, Math.abs('rearSpeed' in b ? b.rearSpeed : b.speed) / 24)
    const shake = 0.003 * vibration + 0.002 * wind * Math.sin(buffet * 1.4)
    visor.setLocalEulerAngles(shake * degrees, 0, 0)
    visorOffset[0] = shake * b.lean * 0.32
    visorOffset[1] = shake * 0.47
    keys.setLocalEulerAngles(
      6 * vibration - 9 * b.lean,
      1.25 * b.acceleration + 7 * wind + 3.4 * vibration,
      3 * vibration + 4 * b.rollRate,
    )
    torso.setLocalEulerAngles(tuck, -b.lean * 3.3, -b.lean * 8.6 - b.rollRate * 1.08)
    head.setLocalEulerAngles(-b.pitch * 32 - tuck * 0.87, -b.lean * 8 - b.yawRate * 9, b.lean * 28)
    upperBody.enabled = jacket.enabled = head.enabled = !inside
    // A banked tyre rests on the shoulder of its tread. The rear and front crowns differ.
    bike.setLocalPosition(run.x, -rearGround(), -run.s)
    const gap = frontGround()
    if (b.pitch === 0 || gap < 0) {
      const axis = neck.getWorldTransform().data
      const stroke = compression - gap / Math.max(0.5, (axis[5] ?? 1) + 0.414 * (axis[9] ?? 0))
      sliders.setLocalPosition(slidersAtRest.x, slidersAtRest.y + stroke, slidersAtRest.z + stroke * 0.414)
    }
    if (inside) {
      // Counter-rotate the eye about the hip to keep the camera on the base tuck.
      const angle = brace / degrees
      const c = Math.cos(angle),
        s = Math.sin(angle)
      torso.getWorldTransform().transformPoint(eye.set(0, 0.587 * c + 0.356 * s, 0.587 * s - 0.356 * c), eye)
    }
    for (let i = 0; i < anatomy.length; i++) {
      const section = anatomy[i]
      if (section) matrices.set(section.entity.getWorldTransform().data, 16 * i)
    }
    return eye
  }
  return { update, front, rear, body, tail, visorOffset }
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
        -14.2 + lift * 22 + (b.rear - frontCompression(b)) * 14,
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
      // Fractional yaw would put the chase camera in front after a complete turn.
      // Keep high view road-relative so the rider can see the circle close.
      const current = run.version === nightRules
      const follow = high ? 0.23 : scenic ? 0.36 : 0.51
      const sine = current ? Math.sin(b.heading) : 0
      const cosine = current ? Math.cos(b.heading) : 1
      const speed = current && high ? Math.min(1, Math.max(0, (Math.abs(b.speed) - 4) / 10)) : 1
      const leadIn = speed * speed * (3 - 2 * speed)
      const heading = current
        ? high
          ? follow * sine * leadIn
          : b.heading - (1 - follow) * sine
        : b.heading * follow
      const angle = look + (scenic ? flank : opening * settle) + heading
      const pivotX = x + 0.7 * sine
      const pivotZ = z - 0.7 * cosine
      const range = scale * (scenic ? 3.29 : high ? 7.46 : 4.15 + v * 0.39 - 0.57 * settle)
      const compression = 0.44 * frontCompression(b) + 0.23 * b.rear
      const y = high ? 5.83 : scenic ? 1.09 : 2.045 + 0.28 * v - 0.725 * settle - compression
      let cx = pivotX - Math.sin(angle) * range
      if (Math.abs(x) > 1.65 && Math.sign(x) * cx < 1.38) cx = Math.sign(x) * 1.38
      cx = Math.max(-13.1, Math.min(13.1, cx))
      let cz = pivotZ + Math.cos(angle) * range
      const avoid = scenic || look ? clearance(run, cx, cz, !!look) : 0
      if (avoid && !look) {
        cx = x + (cx - x) * (1 - 0.91 * avoid)
        cz += avoid * (z + range + 0.28 - cz)
      }
      camera.setPosition(cx, y + lift * 0.44 + avoid * (look ? 2.81 : 1.72), cz)
      const swing = Math.min(1, 2 * Math.abs(Math.sin(look * 0.5)))
      const lead = (high ? 1.6 + 5 * leadIn : scenic ? 0.36 : 3.85 - 3.63 * settle) * (1 - 0.84 * swing)
      const bias = scenic || look ? 0 : b.lean * 0.42 + b.yawRate * 0.27
      camera.lookAt(
        gaze.set(
          pivotX + Math.sin(angle) * lead + bias * cosine,
          y - (scenic ? 0.19 + avoid * 0.13 : high ? 4.12 : 1.04 + v * 0.27 - 0.777 * settle),
          pivotZ - Math.cos(angle) * lead + bias * sine,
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
