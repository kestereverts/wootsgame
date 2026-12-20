import {
  Entity,
  PIXELFORMAT_SRGBA8,
  RENDERTARGET_ORIGIN_TOP,
  type RenderComponent,
  RenderTarget,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
  Texture,
  TONEMAP_NONE,
} from 'playcanvas'
import { block, bridgeEnd, bridgeStart, finishLine, halfMedian, junctionHalf } from '../simulation/avenue.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { rearRadius } from '../simulation/motorcycle.ts'
import { output } from '../world/exposure.ts'
import { Batch } from '../world/mesh.ts'
import { projection } from '../world/projection.ts'
import { Fabric, finish, instance, type Streetscape } from './geometry.ts'
import { type Lights, withDepth } from './light.ts'

const attributes = { p: SEMANTIC_POSITION, tex: SEMANTIC_TEXCOORD0 }
const vertexWGSL = `
attribute p: vec3f;
attribute tex: vec2f;
uniform matrix_model: mat4x4f;
${projection}
varying uv: vec2f;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.position = projectRelative(relativePoint(uniform.matrix_model, p));
  output.uv = tex;
  return output;
}
`
const panel =
  output +
  `
uniform gauges: vec4f;
var bezel: texture_2d<f32>;
var bezelSampler: sampler;
varying uv: vec2f;
fn bar(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let v = b - a;
  let q = p - a - v * clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0);
  return 1.0 - smoothstep(0.043, 0.085, length(q));
}
fn digit(p: vec2f, value: i32) -> f32 {
  if (value < 0) { return 0.0; }
  let bits = array<i32, 10>(63, 6, 91, 79, 102, 109, 125, 7, 127, 111);
  let mask = bits[value%10];
  var l = 0.0;
  if ((mask&1) > 0) { l += bar(p, vec2f(0.07, 1.0), vec2f(0.51, 1.0)); }
  if ((mask&2) > 0) { l += bar(p, vec2f(0.58, 0.93), vec2f(0.58, 0.57)); }
  if ((mask&4) > 0) { l += bar(p, vec2f(0.58, 0.43), vec2f(0.58, 0.07)); }
  if ((mask&8) > 0) { l += bar(p, vec2f(0.07, 0.0), vec2f(0.51, 0.0)); }
  if ((mask&16) > 0) { l += bar(p, vec2f(0.0, 0.07), vec2f(0.0, 0.43)); }
  if ((mask&32) > 0) { l += bar(p, vec2f(0.0, 0.57), vec2f(0.0, 0.93)); }
  if ((mask&64) > 0) { l += bar(p, vec2f(0.07, 0.5), vec2f(0.51, 0.5)); }
  return min(1.0, l);
}
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  var c = textureSample(bezel, bezelSampler, vec2f(uv.x, 1.0 - uv.y)).rgb;
  let speed = i32(uniform.gauges.x + 0.5);
  var p = vec2f((uv.x - 0.044) * 4.76, (uv.y - 0.217) * 2.23);
  p.x -= p.y * 0.072;
  var l = digit(p, select(-1, speed / 100, speed >= 100)) + digit(p - vec2f(0.83, 0.0), select(-1, speed / 10, speed >= 10)) + digit(p - vec2f(1.66, 0.0), speed);
  c += vec3f(0.71, 1.0, 1.0) * l * 1.52;
  var gear = vec2f((uv.x - 0.801) * 5.97, (uv.y - 0.227) * 2.522);
  gear.x -= gear.y * 0.04;
  let neutral = bar(gear, vec2f(0.0, 0.0), vec2f(0.0, 1.0)) + bar(gear, vec2f(0.0, 1.0), vec2f(0.58, 0.0)) + bar(gear, vec2f(0.58, 0.0), vec2f(0.58, 1.0));
  let reverse = bar(gear, vec2f(0.0, 0.0), vec2f(0.0, 1.0)) + bar(gear, vec2f(0.0, 1.0), vec2f(0.55, 1.0))
    +bar(gear, vec2f(0.55, 1.0), vec2f(0.55, 0.53)) + bar(gear, vec2f(0.55, 0.53), vec2f(0.0, 0.53))
    +bar(gear, vec2f(0.17, 0.53), vec2f(0.58, 0.0));
  c += vec3f(0.117, 1.0, 0.843) * (select(select(digit(gear, i32(uniform.gauges.y)), neutral, uniform.gauges.y < 0.5), reverse, uniform.gauges.y < 0.0)) * 1.49;
  if (uv.x > 0.608 && uv.x < 0.656 && uv.y > 0.309 && uv.y < 0.375) { c += vec3f(0.71, 0.15, 0.043) * uniform.gauges.a; }
  if (uv.y > 0.743 && uv.y < 0.836 && uv.x > 0.034 && uv.x < 0.959) {
    let r = (uv.x - 0.034) / 0.925;
    let glow = mix(vec3f(0.091, 1.0, 0.86), vec3f(1.0, 0.017, 0.088), smoothstep(0.62, 0.86, r));
    c += glow * step(0.14, fract(r * 33.0)) * (select(0.079, 1.69, r<uniform.gauges.z));
  }
  output.color = vec4f(displayLight(c), 1.0);
  return output;
}
`
const mirror =
  output +
  `
var traffic: texture_2d<f32>;
var trafficSampler: sampler;
varying uv: vec2f;
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  var p = abs(vec2f(fract(uv.x * 2.0), uv.y) - 0.5);
  if (length(max((p - 0.31) * vec2f(1.3, 1.0), vec2f(0.0))) > 0.215) { discard; }
  let view = textureSampleLevel(traffic, trafficSampler, vec2f(1.0 - uv.x, 1.0 - uv.y), 0.0).rgb;
  output.color = vec4f(displayLight(view * vec3f(0.71, 0.91, 1.0) + 0.017), 1.0);
  return output;
}
`

function dial(light: Lights) {
  const sheet = document.createElement('canvas')
  sheet.width = 512
  sheet.height = 240
  const p = sheet.getContext('2d')
  if (!p) throw new Error('Ducatij display unavailable')
  p.fillStyle = '#061320'
  p.fillRect(0, 0, 512, 240)
  p.fillStyle = '#192e38'
  p.fillRect(14, 34, 482, 29)
  p.fillRect(14, 199, 481, 31)
  p.fillStyle = '#0c2431'
  p.fillRect(389, 74, 108, 119)
  p.strokeStyle = '#48bbba'
  p.lineWidth = 3
  p.strokeRect(389, 74, 108, 119)
  p.textBaseline = 'middle'
  p.textAlign = 'center'
  p.font = 'bold 19px sans-serif'
  for (let i = 0; i < 11; i++) {
    p.fillStyle = i < 8 ? '#d8e6e8' : '#ff845f'
    p.fillText(String(i), 22 + i * 46.1, 18)
    p.fillRect(21 + i * 46.1, 28, 2, 6)
  }
  p.font = 'bold 25px sans-serif'
  p.fillStyle = '#ebf5f2'
  p.fillText('km/h', 328, 110)
  p.fillStyle = '#346172'
  p.fillRect(309, 149, 28, 17)
  p.fillStyle = '#6cb2d1'
  p.font = '700 18px sans-serif'
  p.fillText('GEAR', 442, 85)
  p.fillText('DTC  3', 239, 216)
  p.fillText('ABS', 318, 216)
  p.fillStyle = '#c13b34'
  p.fillRect(14, 200, 139, 29)
  p.fillStyle = '#fff7e2'
  p.font = 'italic 900 23px sans-serif'
  p.fillText('DUCATIJ', 82, 217)
  p.fillStyle = '#68f3de'
  p.font = 'bold 23px sans-serif'
  p.fillText('RAIN', 445, 216)
  const map = new Texture(light.app.graphicsDevice, {
    name: 'Helmet instruments',
    width: 512,
    height: 240,
    format: PIXELFORMAT_SRGBA8,
    flipY: false,
    mipmaps: true,
  })
  map.setSource(sheet)
  light.app.on('destroy', () => map.destroy())
  return map
}

export function cockpit(light: Lights, city: Streetscape, body: Entity, detail: number, rear: number) {
  const app = light.app
  const screen = light.bind(
    new ShaderMaterial({
      uniqueName: '404 instruments',
      ...light.glsl?.instruments,
      attributes,
      vertexWGSL,
      fragmentWGSL: withDepth(panel),
    }),
  )
  const values = new Float32Array(4)
  screen.setParameter('bezel', dial(light))
  screen.setParameter('gauges', values)
  const b = new Batch()
  b.face(0xffffff, [-0.094, -0.044, 0], [0.094, -0.044, 0], [0.094, 0.044, 0], [-0.094, 0.044, 0])
  const cluster = instance(
    body,
    'Speed and gear',
    b.mesh(app, true, [0, 0, 1, 0, 1, 1, 0, 1]),
    screen,
    detail,
  )
  cluster.setLocalPosition(0, 1.009 - rearRadius, -1.29)
  cluster.setLocalEulerAngles(-30, 0, 0)
  const map = new Texture(app.graphicsDevice, {
    name: 'Rear traffic',
    width: 512,
    height: 144,
    format: PIXELFORMAT_SRGBA8,
    mipmaps: false,
  })
  const target = new RenderTarget({
    colorBuffer: map,
    depth: true,
    transientDepth: true,
    origin: RENDERTARGET_ORIGIN_TOP,
  })
  const lens = new Entity('404 · rear view')
  lens.addComponent('camera', {
    renderTarget: target,
    layers: [rear],
    priority: -6,
    toneMapping: TONEMAP_NONE,
    nearClip: 0.09,
    farClip: 120,
    fov: 36,
  })
  city.root.addChild(lens)
  // The two tiny mirror panes share one rear view. Keep the actual structures and
  // traffic positions, with no second copy of the wheel spokes or the market stalls.
  for (const item of city.root.findComponents('render') as RenderComponent[]) {
    if (
      /^(Gulf storm|Skytrain · twin viaduct · reflection|Crosstown viaduct|Stainless coach · reflection|Metro coach|Rapid transit|Crossbucks|Folding barrier|Rail warning|Overhead signs|Covered footbridge|Station platforms|Flyover|Expressway crossbeam|Chao Phraya|Yaowarat ·|Talat Noi ·|Makkasan ·|Pratunam · silk arcade · reflection)/.test(
        item.entity.name,
      )
    )
      item.layers = [...item.layers, rear]
  }
  const proxy = new Fabric()
  for (let i = 0; i <= finishLine / block; i++) {
    const s = i * block
    proxy.use(finish.cement).box(0x454954, 0, 0.24, -s, 2 * halfMedian, 0.48, block - 2 * junctionHalf)
    for (const dir of [-1, 1]) {
      if (s > bridgeStart && s < bridgeEnd) continue
      proxy.use(finish.windows).box(0x232844, 21 * dir, 11, -s, 6, 22, block - 40)
      proxy
        .use(finish.tube)
        .box(dir === 1 ? 0x2d9ce1 : 0xef2f69, 17.92 * dir, 4.55, -s, 0.12, 0.12, block - 40)
    }
  }
  proxy.use(finish.cement).box(0x454954, 0, 0.24, -6450, 2 * halfMedian, 0.48, 2 * junctionHalf)
  instance(city.root, 'Mirror façades', proxy.bake(app), city.surface, rear)
  const view = light.bind(
    new ShaderMaterial({
      uniqueName: 'Iridium mirrors',
      ...light.glsl?.mirrors,
      attributes,
      vertexWGSL,
      fragmentWGSL: withDepth(mirror),
    }),
  )
  view.setParameter('traffic', map)
  const panes = new Batch()
  const uvs: number[] = []
  for (const s of [-1, 1]) {
    const x = s * 0.348,
      y = 1.112 - rearRadius
    panes.face(
      0xffffff,
      [x - 0.061, y - 0.026, -1.256],
      [x + 0.061, y - 0.026, -1.256],
      [x + 0.061, y + 0.026, -1.256],
      [x - 0.061, y + 0.026, -1.256],
    )
    const u = s > 0 ? 0.5 : 0
    uvs.push(u, 0, u + 0.5, 0, u + 0.5, 1, u, 1)
  }
  const mirrors = instance(body, 'Stem mirrors', panes.mesh(app, true, uvs), view, detail)
  const tarmac = new Fabric()
  tarmac.use(finish.matte).face(0x485567, [-13, 0, -12], [-13, 0, 122], [13, 0, 122], [13, 0, -12])
  for (const x of [-8.65, -5.15, 5.15, 8.65])
    for (let i = -1; i < 14; i++) tarmac.box(0x91a1ac, x, 0.012, i * 9, 0.11, 0.015, 3.55)
  const road = instance(city.root, 'Mirror road', tarmac.bake(app), city.surface, rear)
  app.on('destroy', () => {
    target.destroy()
    map.destroy()
  })
  return (run: RideView, inside: boolean) => {
    mirrors.enabled = lens.enabled = road.enabled = inside
    const b = run.bike
    values[0] = Math.abs(b.speed) * 3.6
    values[1] = b.speed < 0 ? -1 : b.speed < 0.05 ? 0 : b.gear
    values[2] = b.rpm / 10200
    values[3] = b.braking ? 1.3 : 0
    if (!inside) return
    road.setLocalPosition(0, 0, -Math.floor(run.s / 9) * 9)
    lens.setLocalPosition(run.x, 1.19, -run.s + 0.514)
    lens.setLocalEulerAngles(-3, 180 - (b.heading * 180) / Math.PI, 0)
  }
}
