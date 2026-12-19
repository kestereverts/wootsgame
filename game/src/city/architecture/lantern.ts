import { Batch, type Point, shade } from '../../world/mesh.ts'

const iron = 0x343737
const recess = 0x222020
const edge = 0x555653
const copper = 0x6a5343
const oldGold = 0x8e704f
const patina = 0x484739
const tau = 2 * Math.PI
export const mount = 4.329
export const wingMount = 3.735

// Opal glass uses alpha zero and stores height from seat to hood in red.
// The lamp is seen through a diffuser, so it needs no transparent pass.
export const lanternFinish = `
let lampView = clamp(dot(-ray, normal), 0.0, 1.0);
let lampRim = 1.0 - lampView;
let lampMirror = reflect(ray, normal);
let lampSky = smoothstep(-0.22, 0.62, lampMirror.y);
let lampSun = clamp(dot(lampMirror, uniform.sunVector), 0.0, 1.0);
let lampNear = 1.0 - smoothstep(13.0, 49.0, rangeToEye);
let lampTag = painted(vVertexColor.a);
let lampMottle = noiseAt(world.xz * 16.3 + world.y * vec2f(3.2, 11.6)) - 0.5;
let lampFootprint = max(length(dpdx(world)), length(dpdy(world)));
var lampGrain = 0.0;
if (lampFootprint < 0.012) {
  let grain = vec3f(noiseAt(world.zy * 89.0), noiseAt(world.xz * 84.0), noiseAt(world.xy * 87.0));
  lampGrain = (1.0 - smoothstep(0.003, 0.012, lampFootprint)) * (dot(grain, normal * normal) - 0.5);
}
if (lampTag < 0.15) {
  let pane = painted(vVertexColor.r);
  let height = pane - 0.55 + 0.32 * ray.y;
  let radial = 1.0 - lampView * lampView;
  let source = exp(-26.0 * height * height - 4.8 * radial);
  let frost = exp(-4.3 * height * height - 1.15 * radial);
  let reveal = smoothstep(0.0, 0.14, pane) * (1.0 - smoothstep(0.78, 1.0, pane));
  let amber = vec3f(1.0, 0.478, 0.174);
  let shade = vec3f(0.109, 0.097, 0.089) + amber * (0.198 + frost * 0.77) * (0.28 + 0.72 * reveal);
  let hot = vec3f(2.66, 1.83, 0.99) * source + vec3f(2.11, 1.78, 1.27) * source * source * source;
  let reflected = exp(-abs(lampMirror.x + lampMirror.z * 0.54) * 13.0);
  let sheen = vec3f(0.247, 0.286, 0.338) * (0.246 + lampSky + reflected * lampNear) * (0.27 + lampRim * lampRim);
  color = mix(amber * 1.24, (shade + hot) * (1.0 + lampMottle * 0.082 * lampNear + lampGrain * 0.096) + sheen, 0.33 + 0.67 * lampNear);
} else if (lampTag < 0.42) {
  color = vec3f(1.012, 0.568, 0.245) * (0.88 + 0.12 * lampView);
} else if (lampTag < 0.75) {
  color *= 0.88 + 0.39 * lampMottle + 0.26 * lampGrain;
} else {
  let burnished = smoothstep(0.014, 0.112, litArgs_albedo.r - litArgs_albedo.b);
  let reflection = mix(vec3f(0.044, 0.033, 0.029), vec3f(0.181, 0.198, 0.233), lampSky);
  let metal = mix(vec3f(0.84, 0.822, 0.821), vec3f(1.0, 0.781, 0.578), burnished);
  let glint = visibility * pow(lampSun, 19.0) * (0.057 + 0.281 * lampNear);
  let horizon = exp(-abs(lampMirror.y - 0.195) * 6.0);
  let polish = (0.073 + 0.33 * lampRim * lampRim) * (0.85 + 0.87 * burnished);
  let headBase = select(${mount}, ${wingMount}, abs(vLocal.x) > 0.426);
  let bounce = exp(-7.3 * abs(vLocal.y - headBase - 0.194)) * (0.115 + 0.885 * max(0.0, normal.y));
  let grain = lampMottle * 0.47 * lampNear + 0.33 * lampGrain;
  color *= 1.0 + grain;
  color += metal * (reflection * polish + glint + horizon * 0.057 * lampNear) * (1.0 + grain * 0.64);
  color += vec3f(0.254, 0.116, 0.037) * bounce;
}
`

type Level = readonly [height: number, radius: number, tint: number]

function radial(angle: number, r: number, y: number, tangent = 0): Point {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return [s * r + c * tangent, y, c * r - s * tangent]
}

// Alternating diagonals give each rim vertex equal weight from its two
// neighbouring facets. Keep the rings separate at the sharp mouldings.
function turn(b: Batch, sides: number, start: number, radius: number, levels: readonly Level[], tag = 255) {
  let y = start,
    r = radius
  for (const [top, tip, tint] of levels) {
    const first = b.p.length / 3
    for (let i = 0; i < sides; i++) {
      const angle = (tau * i) / sides
      b.point(radial(angle, r, y), tag === 0 ? 0 : tint)
      b.colors[b.colors.length - 1] = tag
      b.point(radial(angle, tip, top), tag === 0 ? 0xff0000 : tint)
      b.colors[b.colors.length - 1] = tag
    }
    for (let i = 0; i < sides; i++) {
      const a = first + 2 * i,
        c = first + 2 * ((i + 1) % sides)
      if (i % 2) b.indices.push(a, c, a + 1, c, c + 1, a + 1)
      else b.indices.push(a, c, c + 1, a, c + 1, a + 1)
    }
    y = top
    r = tip
  }
}

function collar(b: Batch, y: number, r: number, h: number, tint: number, sides = 10) {
  turn(b, sides, y - h / 2, r * 0.798, [
    [y - h * 0.296, r, shade(tint, 0.69)],
    [y + h * 0.289, r, tint],
    [y + h / 2, r * 0.789, shade(tint, 1.194)],
  ])
}

function disk(b: Batch, y: number, radius: number, tint: number, sides: number, tag = 255) {
  const center = b.point([0, y, 0], tint)
  b.colors[center * 4 + 3] = tag
  for (let i = 0; i < sides; i++) {
    b.point(radial((tau * i) / sides, radius, y), tint)
    b.colors[b.colors.length - 1] = tag
    b.indices.push(center, center + 1 + i, center + 1 + ((i + 1) % sides))
  }
}

function post(main: Batch, close: Batch) {
  turn(
    main,
    8,
    -0.096,
    0.267,
    [
      [0.174, 0.267, 0x8c8275],
      [0.214, 0.221, 0xc3b093],
    ],
    148,
  )
  disk(main, 0.214, 0.221, 0xa69b85, 8, 148)
  main.box(iron, 0, 0.642, 0, 0.323, 0.879, 0.323, 0, 0.946)
  main.box(0x394244, 0, 1.09, 0, 0.397, 0.13, 0.397, 0, 0.831)
  turn(main, 8, 1.135, 0.163, [
    [1.223, 0.156, iron],
    [1.316, 0.114, iron],
    [1.447, 0.138, iron],
    [1.617, 0.102, iron],
    [3.941, 0.078, iron],
    [4.162, 0.095, iron],
    [4.306, 0.14, 0x374345],
    [4.343, 0.13, iron],
  ])
  disk(main, 4.343, 0.13, iron, 8)
  for (const [y, w, h, color] of [
    [0.257, 0.371, 0.099, recess],
    [0.322, 0.349, 0.043, edge],
    [0.976, 0.346, 0.047, iron],
    [1.027, 0.365, 0.048, edge],
  ] as const)
    close.box(color, 0, y, 0, w, h, w)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const inset = (x: number, y: number, r: number, w: number, h: number, d: number, col: number) => {
      const p = radial(a, r, y, x)
      close.box(col, p[0], y, p[2], w, h, d, -a)
    }
    inset(0, 0.649, 0.163, 0.238, 0.546, 0.018, recess)
    inset(0, 0.65, 0.174, 0.198, 0.496, 0.013, 0x314042)
    for (const dir of [-1, 1]) {
      inset(dir * 0.124, 0.65, 0.171, 0.019, 0.568, 0.035, edge)
      inset(0, 0.65 + dir * 0.279, 0.172, 0.266, 0.018, 0.031, edge)
    }
    if (i % 2 === 0) {
      close.pole(copper, radial(a, 0.178, 0.827), radial(a, 0.197, 0.827), 0.039, 0.035, 8)
      inset(0, 0.827, 0.198, 0.011, 0.039, 0.008, recess)
      for (const y of [0.47, 0.796]) inset(-0.127, y, 0.191, 0.026, 0.063, 0.024, iron)
    }
  }
  collar(close, 1.208, 0.184, 0.076, iron)
  collar(close, 1.316, 0.155, 0.048, copper)
  collar(close, 1.647, 0.135, 0.071, edge)
  collar(close, 1.716, 0.119, 0.033, copper)
  collar(close, 3.914, 0.106, 0.063, edge)
  collar(close, 4.152, 0.122, 0.053, copper)
  collar(close, 4.294, 0.155, 0.081, iron)
  collar(close, 2.834, 0.112, 0.045, iron)
  collar(close, 2.893, 0.107, 0.036, copper)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    close.face(
      edge,
      radial(a, 0.124, 1.331),
      radial(a, 0.149, 1.436, 0.029),
      radial(a, 0.107, 1.608),
      radial(a, 0.149, 1.436, -0.029),
    )
    for (const k of [-1, 1]) {
      close.face(
        k === 1 ? 0x484844 : iron,
        radial(a, 0.094, 1.662, 0.017 * k),
        radial(a, 0.109, 1.662),
        radial(a, 0.084, 3.906),
        radial(a, 0.074, 3.906, 0.014 * k),
      )
    }
    for (const dir of [-1, 1]) {
      close.face(
        dir === 1 ? 0x3e403d : 0x4c4941,
        radial(a, 0.088, 4.137),
        radial(a, 0.148, 4.237, dir * 0.041),
        radial(a, 0.145, 4.302),
        radial(a, 0.127, 4.209),
      )
    }
  }
}

function crest(b: Batch, a: number) {
  const relief = (offset: number, h: number, r = 0.363) => radial(a + offset, r, h)
  for (const dir of [-1, 1]) {
    let lower = relief(0, 1.156),
      upper = relief(0, 1.179)
    for (let j = 1; j <= 6; j++) {
      const t = j / 6,
        x = dir * 0.372 * t
      const y = 1.077 + 0.079 * (1 - t) ** 2
      const p = relief(x, y),
        q = relief(x, y + 0.018)
      b.face(0x5d4935, lower, p, q, upper)
      b.face(0x957851, upper, q, relief(x, y + 0.017, 0.342), relief(x - dir * 0.062, upper[1], 0.342))
      lower = p
      upper = q
    }
    b.face(
      copper,
      relief(0, 1.078, 0.371),
      relief(0.048 * dir, 1.123, 0.373),
      relief(0.137 * dir, 1.127, 0.373),
      relief(0.079 * dir, 1.105, 0.367),
    )
  }
  b.face(
    oldGold,
    relief(0, 1.081, 0.375),
    relief(0.031, 1.133, 0.38),
    relief(0, 1.162, 0.37),
    relief(-0.031, 1.133, 0.38),
  )
}

function lantern(main: Batch, close: Batch) {
  turn(main, 8, -0.052, 0.109, [
    [0.018, 0.122, iron],
    [0.068, 0.063, copper],
  ])
  disk(main, 0.068, 0.063, recess, 8)
  turn(main, 12, 0.196, 0.194, [
    [0.222, 0.243, iron],
    [0.278, 0.244, copper],
    [0.278, 0.229, 0x9b7753],
  ])
  turn(main, 12, 0.278, 0.229, [[0.893, 0.299, 0]], 0)
  turn(main, 12, 0.893, 0.299, [
    [0.893, 0.317, 0x664a33],
    [0.957, 0.318, iron],
    [1.037, 0.367, copper],
    [1.066, 0.353, recess],
    [1.165, 0.194, 0x82664d],
    [1.241, 0.105, 0x654e3b],
    [1.296, 0.083, iron],
    [1.354, 0.13, copper],
    [1.401, 0.131, 0x4a3730],
    [1.405, 0.117, edge],
  ])
  disk(main, 1.405, 0.117, recess, 12)
  const center = main.point([0, 0.169, 0], 0xffcc89)
  main.colors[center * 4 + 3] = 77
  for (let i = 0; i < 12; i++) {
    const theta = (tau * i) / 12
    const bottom = main.point(radial(theta, 0.194, 0.196), 0xf6bd72)
    main.colors[bottom * 4 + 3] = 77
    main.indices.push(center, center + 1 + ((i + 1) % 12), bottom)
  }
  for (let j = 0; j < 4; j++) {
    const a = (j * Math.PI) / 2 + Math.PI / 6
    main.pole(0x493c34, radial(a, 0.231, 0.248), radial(a, 0.307, 0.933), 0.019, 0.022, 5)
    main.pole(iron, radial(a, 0.065, 0.016), radial(a, 0.193, 0.228), 0.029, 0.023, 5)
    close.pole(0x554435, radial(a, 0.251, 0.279), radial(a, 0.322, 0.895), 0.008, 0.009, 4)
    for (const [r, h] of [
      [0.219, 0.229],
      [0.101, 0.049],
      [0.315, 0.916],
    ] as const)
      close.pole(oldGold, radial(a, r, h), radial(a, r + 0.029, h), 0.024, 0.019, 6)
    let tail = radial(a, 0.11, 0.073)
    for (let i = 0; i <= 6; i++) {
      const k = i * 0.823,
        r = 0.064 - i * 0.0065
      const p = radial(a, 0.181 - Math.cos(k) * r, 0.119 + Math.sin(k) * r)
      close.pole(copper, tail, p, 0.013, 0.012, 4)
      tail = p
    }
  }
  collar(close, 0.026, 0.144, 0.045, oldGold)
  collar(close, 0.249, 0.259, 0.035, 0x795b43, 12)
  collar(close, 0.912, 0.336, 0.046, oldGold, 12)
  collar(close, 0.984, 0.363, 0.041, patina, 12)
  collar(close, 1.068, 0.381, 0.044, 0x715941, 12)
  collar(close, 1.263, 0.122, 0.05, copper)
  collar(close, 1.341, 0.14, 0.031, oldGold)
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8
    crest(close, a)
    const p = radial(a, 0.124, 1.413)
    close.box(0x614738, p[0], p[1], p[2], 0.058, 0.083, 0.03, -a, 1.152)
    close.box(copper, p[0], 1.451, p[2], 0.079, 0.019, 0.046, -a)
    close.pole(0x947657, radial(a, 0.344, 1.075), radial(a, 0.098, 1.25), 0.008, 0.007, 4)
  }
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24
    close.face(
      0x483a32,
      radial(a, 0.323, 0.932, -0.012),
      radial(a, 0.323, 0.932, 0.012),
      radial(a, 0.351, 0.983, 0.012),
      radial(a, 0.351, 0.983, -0.012),
    )
  }
  close.pole(copper, [-0.099, 1.039, 0.374], [0.099, 1.039, 0.374], 0.026, 0.026, 7)
  close.box(0x463d33, 0, 0.986, 0.345, 0.095, 0.11, 0.051)
  close.box(0x4b4137, 0, 1.019, -0.354, 0.073, 0.182, 0.059)
  close.box(oldGold, 0, 0.956, -0.391, 0.041, 0.086, 0.036)
}

export function lampKit() {
  const shaft = new Batch(),
    trim = new Batch(),
    head = new Batch(),
    fittings = new Batch()
  post(shaft, trim)
  lantern(head, fittings)
  return { shaft, trim, head, fittings }
}
