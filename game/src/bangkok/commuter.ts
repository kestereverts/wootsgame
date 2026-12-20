import { BLEND_NORMAL, SEMANTIC_POSITION, ShaderMaterial } from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { face, type readHead, ring } from '../world/faces.ts'
import type { Point } from '../world/mesh.ts'
import { projection } from '../world/projection.ts'
import { glassZ, isDoor, paneWidth, pitch, windowStart, windowsPerCoach, windowY } from './emitters.ts'
import { Fabric, finish as f, type Streetscape } from './geometry.ts'
import { common, type Lights } from './light.ts'
import { parallax } from './reflections.ts'
import { panel } from './signs.ts'

type Head = ReturnType<typeof readHead>
const steel = 0x9ca5a3,
  dark = 0x1e2326,
  glass = 0x172b37,
  frame = 0x40434a
const seats = [0x10726a, 0x563932, 0x224069]
const coats = [0xa34b2b, 0x344c6c, 0x4c7558, 0x4c3844, 0xc0ad8e, 0x797991, 0x8c423e]
const skins = [0xbd805c, 0xb5734c, 0xd3986c, 0x915736, 0xe2a878]

function traveller(
  b: Fabric,
  head: Head,
  i: number,
  x: number,
  z: number,
  standing: boolean,
  rand: () => number,
) {
  const skin = skins[i % skins.length] ?? 0x9c6a49
  const shirt = coats[i % coats.length] ?? dark
  const hair = i % 3 ? 0x221b1d : 0x402c28
  const h = standing ? 0.99 + rand() * 0.134 : 0.69 + rand() * 0.057
  const start = b.p.length
  const angle = (i % 2 ? 1 : -1) * (0.51 + rand() * 0.882) + (i % 3 === 1 ? Math.PI : 0)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  b.use(f.interior)
  ring(
    b,
    shirt,
    [
      [0, 0.85, 0.0, 0.148, 0.12],
      [0, 1.348, -0.013, 0.191, 0.116],
      [0, 1.433, -0.021, 0.096, 0.092],
    ],
    6,
  )
  b.openPole(skin, [0, 1.33, 0], [0, 1.56, 0], 0.065, 0.053, 5)
  face(b, i, skin, hair, head)
  const phone = i % 4 === 0
  for (const k of [-1, 1]) {
    const raised = standing && k === 1 && !phone
    const a: Point = [k * 0.164, 1.326, -0.012],
      elbow: Point = [k * 0.211, raised ? 1.585 : 1.074, raised ? -0.136 : -0.101]
    const hand: Point = [
      k * (raised ? 0.21 : 0.092),
      raised ? 1.793 : phone ? 1.363 : 0.951,
      raised ? -0.078 : -0.316,
    ]
    b.openPole(shirt, a, elbow, 0.072, 0.054, 5)
    b.openPole(skin, elbow, hand, 0.047, 0.034, 5)
    if (phone) b.box(0x151f2a, 0, 1.368, -0.324, 0.114, 0.163, 0.018)
    b.box(skin, hand[0], hand[1], hand[2], 0.08, 0.09, 0.07)
    if (i % 2 === 0)
      b.openPole(0x302926, [k * 0.133, 1.411, 0.012], [k * 0.114, 1.087, -0.121], 0.017, 0.02, 4)
  }
  for (let j = start; j < b.p.length; j += 3) {
    const u = b.p[j] ?? 0,
      v = b.p[j + 2] ?? 0
    b.p[j] = x + u * c - v * s
    b.p[j + 1] = (b.p[j + 1] ?? 0) + h
    b.p[j + 2] = z + u * s + v * c
  }
}

function bogie(b: Fabric, x: number) {
  b.use(f.rail).box(0x252730, x, 0.553, 0, 3.588, 0.438, 2.127)
  for (const s of [-1, 1]) {
    const h = s * 1.193
    for (const d of [-0.983, 0.983]) {
      b.pole(dark, [x + d, 0.421, h * 0.613], [x + d, 0.421, h], 0.412, 0.412, 10)
      b.pole(0x4c4a4b, [x + d, 0.421, h], [x + d, 0.421, h * 1.028], 0.317, 0.329, 10)
      b.box(frame, x + d, 0.419, h * 1.034, 0.292, 0.296, 0.113)
      b.pole(0x757576, [x + d, 0.42, h * 1.043], [x + d, 0.42, h * 1.107], 0.071, 0.066, 6)
      for (let j = 0; j < 2; j++) b.box(0x606161, x + d * 0.55, 0.57 + j * 0.11, h, 0.311, 0.036, 0.185)
    }
    b.box(0x484748, x, 0.413, h * 1.021, 2.417, 0.141, 0.184)
    b.box(dark, x, 0.723, h * 1.027, 3.034, 0.123, 0.176)
    b.openPole(steel, [x - 0.41, 0.461, h * 1.13], [x + 0.43, 0.6, h * 1.116], 0.032, 0.04, 5)
  }
}

function window(b: Fabric, pane: Fabric, x: number, s: number, column: number) {
  const z = s * glassZ,
    w = paneWidth(column)
  const door = isDoor(column)
  const y = windowY
  b.use(f.rail)
  for (const d of [-1, 1]) {
    b.box(dark, x + d * (w * 0.5 + 0.026), y, z, 0.069, 1.032, 0.095)
    b.box(dark, x, y + d * 0.488, z, w + 0.095, 0.06, 0.098)
    b.box(steel, x, y + d * 0.534, z, w + 0.202, 0.036, 0.125)
    b.box(0x68706e, x + d * (w * 0.5 + 0.074), y, z, 0.028, 1.004, 0.117)
  }
  if (door) {
    b.use(f.rail).box(dark, x, y, z, 0.055, 1.013, 0.136)
    b.box(steel, x, 2.486, z, 0.023, 1.015, 0.145)
    for (const d of [-1, 1]) {
      b.box(0xaaa79c, x + 0.565 * d, 1.595, z, 0.025, 0.59, 0.159)
      b.use(f.interior).box(0xe4c370, x + 0.596 * d, 1.704, z - s * 0.147, 0.062, 1.41, 0.054)
    }
  } else {
    b.use(f.rail).box(steel, x, 2.756, z, w, 0.032, 0.113)
    b.box(0x454239, x, 2.737, z, w, 0.021, 0.127)
  }
  const u = w * 0.5
  pane.face(0xffffff, [x - u, 1.997, z], [x + u, 1.997, z], [x + u, 2.983, z], [x - u, 2.983, z])
}

function coupe(city: Streetscape, head: Head, style: number) {
  const b = new Fabric(),
    glazing = new Fabric()
  const rand = stream(speedrunSeed, `Night coach ${style}`)
  const accent = [0x19588b, 0x733738, 0xc83424][style] ?? 0x19588b
  const ribbon = [0xe99b38, 0xc6894a, 0xebedde][style] ?? 0xdddddd
  const cushions = seats[style] ?? 0x1c6961
  const inside = style === 1 ? 0xe8c993 : 0xd9d3bb
  b.use(f.rail)
  b.box(dark, -10, 0.888, 0, 19.71, 0.247, 2.715)
  for (const x of [-17.15, -2.85]) bogie(b, x)
  for (let i = 0; i < 5; i++) {
    const x = -5.4 - i * 2.176
    b.box(frame, x, 0.647, 0, 1.957, 0.52, 1.938)
    for (const s of [-1, 1]) {
      b.box(dark, x, 0.587, s * 0.991, 1.473, 0.316, 0.065)
      for (let j = 0; j < 3; j++) b.bar(0x737576, x, 0.47 + j * 0.11, s * 1.057, 1.476, 0.028, 0.039)
    }
  }
  b.use(f.rail).box(steel, -10, 3.573, 0, 19.831, 0.322, 2.92, 0, 0.936)
  b.box(0x656963, -10, 3.796, 0, 19.749, 0.18, 2.683, 0, 0.864)
  b.box(steel, -10, 3.916, 0, 19.543, 0.093, 2.21)
  b.use(f.interior).box(inside, -10, 3.281, 0, 19.69, 0.184, 2.779)
  for (const x of [-15.76, -4.24]) {
    b.use(f.rail).box(0xb8b8b2, x, 4.087, 0, 4.237, 0.351, 1.86, 0, 0.922)
    for (let i = 0; i < 7; i++) b.box(0x3c474c, x - 1.56 + i * 0.52, 4.274, 0, 0.28, 0.027, 1.421)
  }
  for (const s of [-1, 1]) {
    const z = 1.413 * s
    b.use(f.rail).box(steel, -10, 1.491, z, 19.828, 0.992, 0.123)
    b.box(steel, -10, 3.24, z, 19.831, 0.438, 0.137)
    b.box(accent, -10, 1.752, z + s * 0.068, 19.796, 0.312, 0.032)
    b.box(ribbon, -10, 1.535, z + s * 0.079, 19.795, 0.071, 0.036)
    b.box(dark, -10, 1.132, z + s * 0.069, 19.69, 0.036, 0.045)
    b.box(accent, -10, 3.402, z + s * 0.08, 19.802, 0.097, 0.022)
    b.box(ribbon, -10, 3.483, z + s * 0.061, 19.802, 0.047, 0.037)
    b.box(0x55595a, -10, 3.537, z + s * 0.079, 19.802, 0.041, 0.087)
    for (let j = 0; j < 6; j++)
      b.box(j % 2 ? steel : 0x838388, -10, 1.163 + j * 0.053, z + s * 0.068, 19.725, 0.023, 0.071)
    b.use(f.interior).box(cushions, -10, 1.606, s * 1.131, 17.937, 0.636, 0.169)
    b.box(cushions, -10, 1.342, s * 0.971, 17.921, 0.136, 0.468)
    b.use(f.interior).box(steel, -10, 2.964, s * 0.916, 17.74, 0.048, 0.052)
    b.use(f.tube).box(style === 1 ? 0xffdb9e : 0xf7eed4, -10, 3.101, s * 0.538, 18.653, 0.086, 0.173)
    for (let i = 0; i < windowsPerCoach; i++) {
      const x = -windowStart - i * pitch,
        door = isDoor(i)
      b.use(f.rail)
      b.box(0x666d6a, x + 0.695, 2.49, z, 0.237, 1.121, 0.121)
      if (door) {
        for (const d of [-1, 1]) {
          b.box(0x878988, x + d * 0.604, 2.471, z, 0.206, 1.162, 0.154)
          b.box(dark, x + d * 0.694, 2.042, z + s * 0.076, 0.047, 2.521, 0.062)
          b.box(0xc5c1a8, x + d * 0.326, 1.46, z + s * 0.112, 0.613, 1.077, 0.093)
          b.box(0x5b6468, x + d * 0.323, 1.104, z + s * 0.172, 0.561, 0.124, 0.037)
          b.box(0xf6d09b, x + d * 0.312, 1.728, z + s * 0.171, 0.197, 0.212, 0.025)
          b.box(redLine, x + d * 0.312, 1.774, z + s * 0.187, 0.142, 0.037, 0.014)
          b.box(dark, x + d * 0.033, 1.51, z + s * 0.164, 0.023, 1.01, 0.04)
        }
        b.box(0x666a63, x, 3.188, z + s * 0.098, 1.356, 0.316, 0.104)
        b.use(f.placard).panel(panel(25), x, 3.19, z + s * 0.156, 1.077, 0.241, s > 0 ? 0 : Math.PI)
        b.use(f.rail).box(dark, x, 0.91, z, 1.41, 0.178, 0.378)
        b.box(steel, x, 0.871, z + s * 0.158, 1.451, 0.044, 0.341)
        b.use(f.train).box(0xffcf59, x, 0.878, z + s * 0.343, 1.468, 0.022, 0.021)
      } else {
        b.use(f.rail).box(0x899397, x, 1.985, z, 1.292, 0.063, 0.17)
        if (i % 3 === 0)
          b.use(f.enamel).panel(panel(26), x, 1.752, z + s * 0.095, 0.936, 0.233, s > 0 ? 0 : Math.PI)
      }
      window(b, glazing, x, s, i)
      b.use(f.interior)
      b.bar(0xbab4a5, x + 0.63, 2.117, s * 0.748, 0.044, 1.971, 0.042)
      const t = x + rand() * 0.294
      b.face(
        0xa6a499,
        [t - 0.015, 2.79, s * 0.916],
        [t + 0.015, 2.79, s * 0.916],
        [t + 0.015, 2.97, s * 0.916],
        [t - 0.015, 2.97, s * 0.916],
      )
      b.face(0xe5ac4e, [t - 0.085, 2.695, s * 0.916], [t + 0.085, 2.695, s * 0.916], [t, 2.795, s * 0.916])
    }
    for (const x of [-19.672, -0.32]) b.use(f.rail).box(steel, x, 2.513, z, 0.457, 1.13, 0.124)
  }
  for (let j = 0; j < 12; j++) {
    const x = -1.561 - 1.396 * j
    if (rand() > 0.18)
      traveller(b, head, j + style * 7, x + (rand() - 0.49) * 0.6, (rand() - 0.5) * 1.6, j % 3 !== 1, rand)
    if (j % 3 === 1) b.use(f.interior).box(0x777e81, x, 2.346, 0, 0.049, 1.619, 1.945)
  }
  for (const end of [-0.06, -19.94]) {
    const s = end > -10 ? 1 : -1
    b.use(f.rail).box(accent, end, 2.151, 0, 0.148, 2.756, 2.851)
    b.box(0x212932, end + s * 0.101, 2.717, 0, 0.081, 1.246, 2.656)
    for (const k of [-1, 1]) {
      b.use(f.glass).box(glass, end + s * 0.154, 2.749, k * 0.639, 0.051, 0.889, 1.139)
      b.use(f.rail).pole(
        dark,
        [end + s * 0.194, 2.332, k * 0.397],
        [end + s * 0.196, 2.69, k * 0.906],
        0.018,
        0.018,
        6,
      )
      b.use(f.rail).box(dark, end + s * 0.08, 1.439, k * 0.984, 0.198, 0.338, 0.534)
      b.use(f.lamp).box(s > 0 ? 0xf9edd1 : redLine, end + s * 0.197, 1.45, k * 0.979, 0.093, 0.162, 0.329)
    }
    b.use(f.rail).box(dark, end + s * 0.08, 0.796, 0, 0.363, 0.481, 0.382)
    b.box(steel, end + s * 0.149, 1.928, 0, 0.029, 0.073, 2.674)
  }
  return { body: b.distanceMeshes(city.app, 82, 0.085), panes: glazing.bake(city.app) }
}
const redLine = 0xc53124

export function commuters(city: Streetscape, lights: Lights, head: Head) {
  const windows = lights.bind(
    new ShaderMaterial({
      uniqueName: 'Commuter glass',
      ...lights.glsl?.train,
      attributes: { p: SEMANTIC_POSITION },
      vertexWGSL: `
      attribute p: vec3f;
      uniform matrix_model: mat4x4f;
${projection}
      varying fromEye: vec3f;
      varying uv: vec2f;
      @vertex
      fn vertexMain(input: VertexInput) -> VertexOutput {
        var output: VertexOutput;
        output.fromEye = relativePoint(uniform.matrix_model, p);
        output.uv = p.xy;
        output.position = projectRelative(output.fromEye);
        return output;
      }
`,
      fragmentWGSL:
        common +
        parallax +
        `
      varying fromEye: vec3f;
      varying uv: vec2f;
      var streaks: texture_2d<f32>;
      var streaksSampler: sampler;
      @fragment
      fn fragmentMain(input: FragmentInput) -> FragmentOutput {
        var output: FragmentOutput;
        let world = uniform.view_position + fromEye;
        var ray = fromEye;
        let d = length(ray);
        ray /= max(d, 0.001);
        let vn = abs(ray.z);
        let rain = textureSample(streaks, streaksSampler, uv * vec2f(1.33, 0.18)).rg - 0.34;
        let n = normalize(vec3f(rain * 0.21, 1.0));
        let street = surroundings(world, reflect(ray, n), 0.153);
        let panel = paneAt(paneIndex(world.x)).rgb;
        let edge = smoothstep(2.68,2.994,uv.y);
        let condensation = (0.036 + 0.29 * edge + 0.075 * abs(rain.x)) * panel;
        let colour = condensation + 0.041 * vec3f(0.29, 0.69, 0.74) + 0.34 * street + 0.038 * overhead(world);
        let glance = max(1.0 - vn, 0.0);
        let opacity = 0.29 + 0.5 * glance * glance * glance + rain.y * 0.36;
        output.color = vec4f(displayLight(haze(colour, world, d)), opacity);
        return output;
      }`,
    }),
  )
  windows.blendType = BLEND_NORMAL
  windows.depthWrite = false
  if (lights.maps.detail) {
    windows.setParameter('streaks', lights.maps.detail.cement)
  }
  lights.street.bind(windows)
  windows.update()
  let serial = 0
  return () => {
    const coaches = coupe(city, head, serial++)
    return { ...coaches, windows }
  }
}
