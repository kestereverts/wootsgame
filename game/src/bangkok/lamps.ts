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
import { gateX, lampOffset, lampY, lampZ } from './crossing.ts'
import { instance } from './geometry.ts'
import { common, type Lights } from './light.ts'

const vertexWGSL = `
attribute p: vec3f;
attribute info: vec4f;
attribute color: vec4f;
${projection}
varying light: vec4f;
varying uv: vec2f;
varying kind: f32;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  var fromEye = p - uniform.view_position;
  output.kind = info.z;
  output.uv = info.xy;
  output.light = color;
  if (output.kind > 0.5 && output.kind < 4.5) {
    let d = length(fromEye);
    let bias = min(0.36, d * 0.037);
    let scale = info.w;
    let size = select(select(vec2f(1.0), vec2f(1.37, 0.64), output.kind > 1.5), vec2f(2.6, 4.8), output.kind > 2.5);
    fromEye += vec3f(output.uv * size * scale, 0.0) * uniform.matrix_view3 - normalize(fromEye) * bias;
    output.light.a *= smoothstep(0.72, 1.56, d) * (1.0 - smoothstep(80.0, 160.0, d));
  }
  output.position = projectRelative(fromEye);
  return output;
}`
const fragmentWGSL =
  common +
  `
varying light: vec4f;
varying uv: vec2f;
varying kind: f32;

@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let q = uv;
  var opacity = 0.0;
  let d = dot(q, q);
  var c = vec3f(0.0);
  if (kind < 0.5) {
    let shadow = max(vec2f(0.0), abs(q) - vec2f(0.25, 0.39));
    opacity = light.a * exp(-dot(shadow, shadow) * 6.8);
  } else if (kind > 2.5) {
    let h = 0.5 - 0.5 * q.y;
    let width = 0.08 + 0.82 * h;
    c = light.rgb * light.a * exp(-2.2 * abs(q.x) / width) * pow(1.0 - h, 1.7) * smoothstep(0.0, 0.14, h);
  } else {
    let haze = exp(-d * 5.0) * 0.26 + exp(-d * 38.0) * 0.43 + exp(-d * 205.0);
    let dash = exp(-abs(q.y) * 54.0) * exp(-abs(q.x) * 3.9) * 0.26;
    c = light.rgb * light.a * (haze + dash);
  }
  output.color = vec4f(displayLight(c), opacity);
  return output;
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
      vertexWGSL,
      fragmentWGSL,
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
    const phase = lights.track[3] ?? 0
    const z = (lights.track[0] ?? 0) + lampZ
    if (phase && eye.z > z && eye.z - z < 160) {
      for (let dir = -1; dir <= 1; dir += 2)
        place(1, dir * gateX + phase * lampOffset, lampY, z + 0.041, 0xff0307, 0.46, 1.09)
    }
    draw()
  }
}
