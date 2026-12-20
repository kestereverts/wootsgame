import {
  BLEND_PREMULTIPLIED,
  type Entity,
  Mesh,
  SEMANTIC_COLOR,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
} from 'playcanvas'
import { halfMedian, kerb } from '../simulation/avenue.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { output } from '../world/exposure.ts'
import { projection } from '../world/projection.ts'
import { gateX, lampOffset, lampY, lampZ } from './crossing.ts'
import { instance } from './geometry.ts'
import { horizonTools } from './horizon-tools.ts'
import type { Lights } from './light.ts'
import { tube } from './shophouses.ts'

export const aperture = `
fn aperture(r: f32) -> f32 {
  return (0.77 + 0.26 * r) * (1.0 - smoothstep(0.47, 1.0, r));
}
`

const varyings = `
varying light: vec4f;
varying uv: vec4f;
`
const vertexWGSL = `
attribute p: vec3f;
attribute info: vec4f;
attribute color: vec4f;
${projection}
${varyings}
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  var view = uniform.matrix_view3 * (p - uniform.view_position);
  output.uv = vec4f(info.xyz, 0);
  output.light = color;
  if (info.z > 0.5) {
    let d = length(view);
    let size = select(select(vec2f(1.0), vec2f(1.37, 0.64), info.z == 2.0), vec2f(2.6, 4.8), info.z == 4.0);
    view += vec3f(info.xy * size * info.w, 0.0) - normalize(view) * min(0.36, d * 0.037);
    output.light.a *= smoothstep(0.72, 1.56, d) * (1.0 - smoothstep(80.0, 160.0, d));
  }
  output.position = uniform.matrix_projection * vec4f(view, 1);
  if (info.z == 3.0) {
    // Test against all street geometry, including columns past the light anchors.
    output.position.z = output.position.w;
    // Multiply instead of indexing column 1: iOS 26 WebKit forgets __unpack on mat3x3f[i].
    output.uv.w = dot(view, uniform.matrix_view3 * vec3f(0.0, 1.0, 0.0));
  }
  return output;
}`
const fragmentWGSL =
  output +
  aperture +
  varyings +
  `
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let q = uv.xy;
  var opacity = 0.0;
  let d = dot(q, q);
  var c = vec3f(0.0);
  if (uv.z < 0.5) {
    let shadow = max(vec2f(0.0), abs(q) - vec2f(0.25, 0.39));
    opacity = light.a * exp(-dot(shadow, shadow) * 6.8);
  } else if (uv.z > 3.5) {
    let h = 0.5 - 0.5 * q.y;
    let width = 0.08 + 0.82 * h;
    c = light.rgb * light.a * exp(-2.2 * abs(q.x) / width) * pow(1.0 - h, 1.7) * smoothstep(0.0, 0.14, h);
  } else if (uv.z > 2.5) {
    if (uv.w < 0.0) { discard; }
    // On Low, premultiply after the display transform so faint discs stay faint.
    output.color = vec4f(displayLight(light.rgb * light.rgb * 1.56), 1.0) * (light.a * aperture(d));
    return output;
  } else {
    let haze = exp(-d * 5.0) * 0.26 + exp(-d * 38.0) * 0.43 + exp(-d * 205.0);
    let dash = exp(-abs(q.y) * 54.0) * exp(-abs(q.x) * 3.9) * 0.26;
    c = light.rgb * light.a * (haze + dash);
  }
  output.color = vec4f(displayLight(c), opacity);
  return output;
}
`
const capacity = 1024
export function lightsInRain(
  lights: Lights,
  root: Entity,
  detail: number,
  camera: Entity,
  { rear, front, tail }: { rear: Entity; front: Entity; tail: Entity },
) {
  let size = 30,
    brightness = 70,
    elevation = 1,
    saturation = 35,
    density = 7,
    flicker = 1,
    spread = 0.65
  const tuning = import.meta.env.DEV
    ? horizonTools(lights.app, root, { size, brightness, elevation, saturation, density, flicker, spread })
    : null
  const vertices = new Float32Array(capacity * 12),
    attributes = new Float32Array(capacity * 16)
  const colors = new Uint8Array(capacity * 16)
  const mesh = new Mesh(lights.app.graphicsDevice),
    indices = []
  for (let i = 0; i < capacity * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  let cursor = 0
  mesh.setIndices(indices)
  draw()
  const mat = lights.bind(
    new ShaderMaterial({
      uniqueName: 'Bangkok mist and contacts',
      ...lights.glsl?.halos,
      attributes: { p: SEMANTIC_POSITION, info: SEMANTIC_TEXCOORD0, color: SEMANTIC_COLOR },
      vertexWGSL,
      fragmentWGSL,
    }),
  )
  mat.depthWrite = false
  mat.blendType = BLEND_PREMULTIPLIED
  mat.update()
  const clouds = instance(root, 'Streetlight halos', mesh, mat, detail)
  const halo = clouds.render?.meshInstances[0]
  if (halo) halo.cull = false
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
    if (cursor >= capacity * 4) return
    for (let i = 0; i < 4; i++) {
      const u = i < 2 ? 1 : -1,
        v = i === 0 || i === 3 ? 1 : -1
      vertices[3 * cursor] = x + (kind ? 0 : u * size)
      vertices[3 * cursor + 1] = y
      vertices[3 * cursor + 2] = z + v * length
      const j = 4 * cursor++
      attributes[j] = u
      attributes[j + 1] = v
      attributes[j + 2] = kind
      attributes[j + 3] = size
      colors[j] = rgb >> 16
      colors[j + 1] = rgb >> 8
      colors[j + 2] = rgb
      colors[j + 3] = alpha * 255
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
  return (run: RideView, time: number) => {
    const eye = camera.getPosition()
    for (const v of run.traffic) {
      const offset = Math.abs(v.s - run.s)
      if (offset > 149) continue
      const x = v.x,
        z = -v.s,
        dir = v.direction
      const bike = v.shape === 'scooter'
      const face = (eye.z - z) * dir < 0
      const reach = z + (face ? -1 : 1) * dir * v.half
      if (offset > 24) place(0, x, 0.006, z, 0, 0.67, v.width * 1.54, v.half * 1.33)
      const w = bike ? 0 : v.shape === 'van' || v.shape === 'pickup' ? 0.79 : 0.631
      const y = bike ? (face ? 1.014 : 0.655) : v.shape === 'pickup' ? 0.896 : 0.704
      const color = face ? 0x99dbff : 0xff0a17
      const size = (face ? 1.29 : 0.64) * (bike ? 0.75 : 1) + offset * 0.014
      const power = face ? 0.64 : v.brake ? 0.69 : 0.31
      place(2, x - w, y, reach, color, power, size)
      if (!bike) place(2, x + w, y, reach, color, power, size)
    }
    const a = rear.getPosition(),
      b = front.getPosition()
    place(0, a.x, 0.008, a.z, 0, 0.88, 0.162, 0.302)
    if (run.bike.pitch < 0.046) place(0, b.x, 0.008, b.z, 0, 0.89, 0.116, 0.273)
    const lamp = tail.getPosition()
    if (eye.z > lamp.z) {
      place(2, lamp.x, lamp.y, lamp.z, 0xff0529, run.bike.braking ? 0.52 : 0.17, 0.361)
    }
    const pole = Math.floor(run.s / 30)
    const track = lights.track[0] ?? 3000
    for (let i = pole - 5; i <= pole + 5; i++) {
      const s = i * 30
      if (-s === track || (s >= 6120 && s < 6660)) continue
      for (let dir = -1; dir <= 1; dir += 2) {
        const x = dir * 9.56
        const hue = i % 2 ? 0xa2d6ff : 0xffbe7d
        place(1, x, 8.45, -s, hue, 0.9, 3.8)
        place(4, x, 3.586, -s, hue, 0.176, 0.99)
      }
    }
    const phase = lights.track[3] ?? 0
    const z = track + lampZ
    if (phase && eye.z > z && eye.z - z < 160) {
      for (let dir = -1; dir <= 1; dir += 2)
        place(1, dir * gateX + phase * lampOffset, lampY, z + 0.041, 0xff0307, 0.46, 1.09)
    }
    if (lights.glsl) return draw()
    if (import.meta.env.DEV && tuning) {
      ;({ size, brightness, elevation, saturation, density, flicker, spread } = tuning)
    }
    // Keep the rider's 1.5 m horizon in the same place across chase and helmet views.
    const k = saturation / 100
    const grey = 169 * (1 - k)
    const start = Math.floor(run.s) + 70
    for (let i = start * density; i < (start + 96) * density; i++) {
      const s = i / density
      const h = elevation - 1.5 + spread * Math.sin(i * 5.73)
      if (h < 0) continue
      const cycle = i * 0.618 + time * flicker * (0.7 + (i % 7) * 0.1)
      const pulse = Math.min(1, Math.max(0, 7 * Math.abs(Math.sin(Math.PI * cycle)) - 1.5))
      const fade = Math.min(1, (s - run.s - 69) / 26)
      const radius = ((0.37 + Math.sin(i * 8.53) ** 4) * size) / 100
      const side = i % 2 ? 1 : -1
      const x = side * (halfMedian + radius + (kerb - halfMedian - 2 * radius) * ((i * 0.377) % 1))
      const color = tube[Math.floor(cycle) % tube.length] ?? 0xffffff
      const tint =
        ((grey + k * (color >> 16)) << 16) |
        ((grey + k * ((color >> 8) & 255)) << 8) |
        (grey + k * (color & 255))
      place(3, x, eye.y + h, -s, tint, Math.min(1, fade * pulse * brightness * 0.0084), radius)
    }
    draw()
  }
}
