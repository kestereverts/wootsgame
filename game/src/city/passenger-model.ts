import { Vec3 } from 'playcanvas'
import { smooth } from '../simulation/streets.ts'
import type { readHead } from '../world/faces.ts'
import { type Batch, type Point, shade } from '../world/mesh.ts'
import { hairStyle, jacket, luggage, type Ring } from './clothing.ts'
import { type Frame, forearm, type RiderRig, shin, sleeve, thigh } from './rider-rig.ts'

const cotton = 200,
  skin = 145,
  thin = 105,
  leather = 62,
  brass = 28

type Surface = { frame: Frame; from: number; to: number; joint?: Frame; pivot: number }

// Vertex alpha travels with each limb. Street pedestrians keep 255.
export function passengerModel(b: Batch, head: ReturnType<typeof readHead>, rig: RiderRig) {
  const look = rig.look
  const baker = look.id === 0
  const ivory = baker ? 0xffecd0 : look.coat,
    flour = 0xfff7e5,
    cord = baker ? 0x346065 : look.trim,
    scarf = 0xaa382d
  const complexion = look.skin,
    hair = look.top,
    denim = baker ? 0x344656 : look.legs,
    welt = baker ? 0x8e5539 : shade(look.legs, 1.52)
  const start = b.p.length
  const parts: Surface[] = []
  let first = start
  function bind(frame: Frame, material: number, joint?: Frame, pivot = 0) {
    const to = b.p.length
    if (!baker && (frame === rig.coat || frame === rig.head)) {
      const w = frame === rig.coat ? look.build : 0.925 + (look.id % 5) * 0.033
      const length = frame === rig.coat ? look.height : 1
      for (let j = first; j < to; j += 3) {
        b.p[j] = (b.p[j] ?? 0) * w
        b.p[j + 1] = (b.p[j + 1] ?? 0) * length
        b.p[j + 2] = (b.p[j + 2] ?? 0) * (0.56 + 0.44 * w)
      }
    }
    if (
      frame === rig.left.thigh ||
      frame === rig.right.thigh ||
      frame === rig.left.calf ||
      frame === rig.right.calf
    ) {
      for (let j = first + 1; j < to; j += 3) b.p[j] = (b.p[j] ?? 0) * rig.legScale
      pivot *= rig.legScale
    }
    for (let i = (first / 3) * 4 + 3; i < b.colors.length; i += 4) b.colors[i] = material
    parts.push({ frame, from: first, to, pivot, ...(joint ? { joint } : {}) })
    first = to
  }

  function loft(color: number, rows: Ring[], n = 12, pleat = 0) {
    if (!baker) n = Math.max(6, Math.round(n * 0.68))
    const base = b.p.length / 3
    for (const [j, [y, w, d, z = 0, x = 0, light = 1]] of rows.entries()) {
      const row = b.p.length / 3
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n
        const pinch = Math.sin((baker ? 5 : 3) * a + j * 0.53) * pleat
        const f = 1 + pinch
        b.point(
          [x + w * Math.cos(a) * f, y + d * pinch * 0.31, z + d * Math.sin(a) * f],
          shade(color, light * (0.984 + pinch * 1.65 + 0.016 * Math.cos(a * 2.0))),
        )
        if (j) {
          const k = row + i,
            l = row + ((i + 1) % n)
          b.indices.push(k - n, k, l - n, k, l, l - n)
        }
      }
    }
    const last = b.p.length / 3 - n
    for (let i = 2; i < n; i++) b.indices.push(base, base + i - 1, base + i, last, last + i, last + i - 1)
  }

  // Share the wall vertices but split off the two end caps for a crisp rim.
  function tube(color: number, a: Point, end: Point, radius: number, tip = radius, sides = 7) {
    if (!baker) sides = Math.max(4, sides - 2)
    const axis = new Vec3(...end).sub(new Vec3(...a)).normalize()
    const right = new Vec3().cross(axis, Math.abs(axis.y) > 0.9 ? Vec3.RIGHT : Vec3.UP).normalize()
    const up = new Vec3().cross(axis, right)
    const low: Point[] = [],
      high: Point[] = []
    const base = b.p.length / 3
    for (let i = 0; i < sides; i++) {
      const t = (i * 2 * Math.PI) / sides,
        c = Math.cos(t),
        s = Math.sin(t)
      const x = c * right.x + s * up.x,
        y = c * right.y + s * up.y,
        z = c * right.z + s * up.z
      const from: Point = [a[0] + x * radius, a[1] + y * radius, a[2] + z * radius]
      const to: Point = [end[0] + x * tip, end[1] + y * tip, end[2] + z * tip]
      low.push(from)
      high.push(to)
      const k = b.point(from, color),
        next = base + 2 * ((i + 1) % sides)
      b.point(to, color)
      b.indices.push(k, next, next + 1, k, next + 1, k + 1)
    }
    if (baker) {
      b.face(color, ...low.reverse())
      b.face(color, ...high)
    } else {
      for (let i = 2; i < sides; i++) {
        const j = base + i * 2
        b.indices.push(base, j, j - 2, base + 1, j - 1, j + 1)
      }
    }
  }

  function cordon(color: number, points: Point[], width: number) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        p = points[i]
      if (a && p) tube(color, a, p, width, width, 5)
    }
  }

  function wheat(x: number, y: number, z: number, size: number) {
    const gold = 0xe7a857
    tube(gold, [x, y, z], [x, y + 0.04 * size, z], 0.0016 * size, 0.001 * size, 4)
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        const h = y + (0.012 * i + 0.004) * size
        tube(gold, [x, h, z], [x + 0.009 * size * s, h + 0.011 * size, z], 0.0039 * size, 0.0012 * size, 5)
      }
  }

  loft(
    denim,
    [
      [-0.09, 0.141, 0.099],
      [-0.052, 0.161, 0.118],
      [0.05, 0.135, 0.101],
    ],
    13,
  )
  bind(rig.pelvis, cotton)
  const kit = { b, loft, tube, cordon }
  if (!baker) {
    jacket(kit, look)
    bind(rig.coat, cotton)
  } else {
    loft(
      ivory,
      [
        [-0.085, 0.201, 0.156, 0, 0, 0.75],
        [-0.073, 0.203, 0.154],
        [0.02, 0.192, 0.147],
        [0.072, 0.175, 0.136, 0, 0, 0.91],
        [0.087, 0.159, 0.121, 0.002, 0, 0.79],
        [0.108, 0.163, 0.128],
        [0.134, 0.156, 0.121, 0, 0, 0.92],
        [0.26, 0.171, 0.137, -0.003],
        [0.36, 0.189, 0.144, -0.003],
        [0.43, 0.202, 0.118, 0.003],
        [0.47, 0.176, 0.096],
        [0.496, 0.096, 0.078, 0, 0, 0.84],
      ],
      18,
      0.028,
    )
    loft(
      flour,
      [
        [0.452, 0.116, 0.107],
        [0.481, 0.11, 0.092],
        [0.516, 0.085, 0.085],
      ],
      14,
    )
    loft(
      scarf,
      [
        [0.479, 0.148, 0.112, -0.003],
        [0.494, 0.122, 0.114, -0.004],
        [0.518, 0.097, 0.092],
      ],
      15,
      0.04,
    )
    loft(
      0xb63d33,
      [
        [0.413, 0.016, 0.013, -0.131, 0.021],
        [0.455, 0.032, 0.027, -0.114],
        [0.479, 0.02, 0.017, -0.104],
      ],
      8,
    )
    for (const s of [-1, 1])
      b.face(
        scarf,
        [0, 0.444, -0.129],
        [s * 0.022, 0.438, -0.137],
        [s * 0.054, 0.358, -0.151],
        [s * 0.024, 0.372, -0.153],
      )
    cordon(
      0xbca48a,
      [
        [0.068, 0.008, -0.123],
        [0.067, 0.154, -0.114],
        [0.069, 0.314, -0.134],
        [0.071, 0.397, -0.125],
        [0.018, 0.469, -0.115],
      ],
      0.0032,
    )
    b.face(
      0xe5cfb0,
      [-0.117, 0.292, -0.112],
      [-0.117, 0.373, -0.116],
      [-0.067, 0.369, -0.142],
      [-0.067, 0.289, -0.137],
    )
    for (const s of [-1, 1]) {
      cordon(
        shade(ivory, 0.82),
        [
          [0, 0.396, 0.14],
          [0.106 * s, 0.402, 0.111],
          [0.164 * s, 0.411, 0.073],
        ],
        0.003,
      )
    }
    bind(rig.coat, cotton)
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1]) {
        const x = s * 0.048,
          y = 0.073 + 0.075 * i,
          z = -0.123 - 0.005 * i
        tube(0x5e4936, [x, y, z + 0.012], [x, y, z - 0.002], 0.009, 0.008, 7)
      }
    wheat(-0.089, 0.31, -0.14, 0.96)
    bind(rig.coat, brass)
  }
  loft(
    complexion,
    [
      [0.444, 0.069, 0.067],
      [0.51, 0.064, 0.066],
      [0.634, 0.061, 0.069, -0.02],
    ],
    11,
  )
  bind(rig.coat, skin)

  const eyes = 0.146
  const base = b.p.length / 3
  for (let i = 0; i < head.v.length; i += 3) {
    const x = (head.v[i] ?? 0) * 0.0001,
      y = (head.v[i + 1] ?? 0) * 0.0001,
      z = (head.v[i + 2] ?? 0) * 0.0001
    const side = Math.abs(x)
    const lip = y < -0.062 && y > -0.085 && side < 0.032 && z < -0.107
    const beard = (baker || look.beard) && y < -0.092 + side * 0.46 && z < -0.015
    const cheek = y < -0.02 && y > -0.055 && side > 0.026 && z < -0.071
    const scalp = y > 0.064 - Math.max(0, z + 0.071) * 0.67 - side * 0.283
    const pigment = scalp
      ? hair
      : lip
        ? baker
          ? 0x904635
          : shade(complexion, 0.788)
        : beard
          ? baker
            ? 0x71442f
            : hair
          : cheek
            ? baker
              ? 0xc47652
              : shade(complexion, 1.068)
            : shade(complexion, 1 - 0.28 * smooth((-y - 0.062) / 0.06))
    const neck = smooth((-0.042 - y) / 0.08) * smooth((z + 0.089) / 0.054)
    b.point([x * (0.975 - 0.56 * neck), eyes + y * 0.96, z * (0.978 - 0.61 * neck)], pigment)
  }
  for (const i of head.indices) b.indices.push(base + i)
  bind(rig.head, skin)

  for (const s of [-1, 1]) {
    loft(
      baker ? 0xbf7451 : shade(complexion, 1.076),
      [
        [0.098, 0.007, 0.011, -0.001, s * 0.082],
        [0.115, 0.012, 0.017, 0, s * 0.087],
        [0.147, 0.012, 0.019, 0, s * 0.09],
        [0.16, 0.008, 0.016, 0, s * 0.085],
      ],
      8,
    )
    tube(
      baker ? 0x924931 : shade(complexion, 0.786),
      [s * 0.099, 0.123, 0],
      [s * 0.098, 0.146, -0.002],
      0.006,
      0.008,
      6,
    )
  }
  bind(rig.head, thin)
  const eyeFrom = b.p.length
  for (const s of [-1, 1]) {
    const x = s * 0.034
    tube(baker ? 0xe6c6a6 : 0xd9bfa2, [x - 0.012, eyes, -0.108], [x + 0.012, eyes, -0.108], 0.006, 0.007, 8)
    tube(0x342119, [x, eyes, -0.111], [x, eyes, -0.117], 0.0061, 0.0054, 8)
    tube(0xffe6c6, [x + 0.001, eyes + 0.002, -0.117], [x + 0.001, eyes + 0.002, -0.118], 0.0015, 0.0013, 5)
    if (!baker)
      tube(
        shade(complexion, 0.61),
        [x - 0.013, eyes + 0.004, -0.112],
        [x + 0.012, eyes + 0.005, -0.113],
        0.0028,
        0.002,
        5,
      )
  }
  const eyeTo = b.p.length
  for (const s of [-1, 1]) {
    const x = s * 0.034
    cordon(
      hair,
      [
        [x - s * 0.018, 0.166, -0.122],
        [x + s * 0.004, 0.17, -0.122],
        [x + s * 0.022, 0.166, -0.11],
      ],
      0.004,
    )
    tube(hair, [s * 0.076, 0.137, -0.031], [s * 0.064, 0.204, -0.021], 0.012, 0.026, 7)
    if (baker || look.beard)
      tube(baker ? 0x462822 : hair, [s * 0.004, 0.091, -0.124], [s * 0.033, 0.073, -0.112], 0.008, 0.003, 6)
  }
  if (look.hair !== 'toque') hairStyle(kit, look)
  else
    loft(
      hair,
      [
        [0.089, 0.044, 0.022, 0.063],
        [0.17, 0.086, 0.071, 0.042],
        [0.213, 0.094, 0.116, 0.001],
        [0.248, 0.087, 0.108],
      ],
      12,
      0.034,
    )
  bind(rig.head, leather)
  if (look.glasses) {
    for (const s of [-1, 1]) {
      const points: Point[] = []
      for (let j = 0; j <= 12; j++) {
        const a = (Math.PI * 2 * j) / 12
        points.push([
          s * (0.035 + 0.026 * Math.cos(a)),
          eyes + 0.0187 * Math.sin(a),
          -0.132 + 0.005 * Math.cos(a),
        ])
      }
      cordon(0x573922, points, 0.0025)
      cordon(
        0x5f3c23,
        [
          [s * 0.061, 0.151, -0.128],
          [s * 0.081, 0.157, -0.064],
          [s * 0.091, 0.153, 0.002],
        ],
        0.0026,
      )
    }
    cordon(
      0xbb8053,
      [
        [-0.011, 0.15, -0.137],
        [0, 0.156, -0.139],
        [0.011, 0.15, -0.137],
      ],
      0.0021,
    )
    bind(rig.head, brass)
  }
  if (look.hair === 'toque') {
    loft(
      ivory,
      [
        [0.192, 0.101, 0.126, -0.005],
        [0.227, 0.106, 0.129, -0.007],
      ],
      18,
    )
    loft(
      cord,
      [
        [0.203, 0.105, 0.13, -0.005],
        [0.21, 0.106, 0.131, -0.005],
      ],
      18,
    )
    loft(
      flour,
      [
        [0.227, 0.109, 0.136, -0.006, 0, 0.84],
        [0.242, 0.122, 0.14, -0.004],
        [0.283, 0.127, 0.14, 0.012, -0.009],
        [0.315, 0.101, 0.108, 0.023, -0.016],
        [0.323, 0.051, 0.064, 0.022, -0.013],
      ],
      22,
      0.063,
    )
    bind(rig.head, cotton)
  }

  for (const side of [-1, 1]) {
    const arm = side === 1 ? rig.free : rig.carry
    loft(
      ivory,
      [
        [-0.357, 0.052, 0.054],
        [-0.298, 0.065, 0.068],
        [-0.272, 0.071, 0.074, 0.005, 0, 0.86],
        [-0.25, 0.067, 0.075],
        [-0.23, 0.059, 0.069, 0, 0, 0.83],
        [-0.208, 0.063, 0.073],
        [-0.135, 0.07, 0.082],
        [-0.046, 0.078, 0.086],
        [0.009, 0.068, 0.074],
        [0.044, 0.038, 0.052],
      ],
      11,
      0.042,
    )
    bind(arm.sleeve, cotton, arm.forearm, sleeve)
    if (!baker && look.cut !== 'work') {
      loft(
        shade(look.coat, 0.966),
        [
          [-forearm + 0.019, 0.044, 0.044],
          [-0.22, 0.049, 0.046],
          [-0.205, 0.046, 0.044, 0, 0, 0.81],
          [-0.168, 0.055, 0.052],
          [-0.097, 0.067, 0.062],
          [-0.036, 0.064, 0.064],
        ],
        12,
        0.03,
      )
      loft(
        shade(look.coat, 0.75),
        [
          [-forearm + 0.006, 0.044, 0.045],
          [-forearm + 0.031, 0.049, 0.047],
        ],
        12,
      )
      if (look.cut === 'jumper')
        loft(
          look.trim,
          [
            [-0.183, 0.054, 0.054],
            [-0.168, 0.057, 0.056],
          ],
          12,
        )
      bind(arm.forearm, cotton)
      loft(
        complexion,
        [
          [-forearm - 0.017, 0.03, 0.03],
          [-forearm + 0.02, 0.033, 0.033],
        ],
        9,
      )
      bind(arm.forearm, skin)
    } else {
      loft(
        complexion,
        [
          [-forearm - 0.016, 0.032, 0.031],
          [-0.213, 0.034, 0.031],
          [-0.16, 0.039, 0.04],
          [-0.089, 0.05, 0.048],
          [-0.049, 0.051, 0.053, 0, 0, 0.77],
        ],
        10,
      )
      bind(arm.forearm, skin)
      loft(
        flour,
        [
          [-0.113, 0.054, 0.058, 0, 0, 0.73],
          [-0.102, 0.063, 0.067],
          [-0.075, 0.062, 0.063, 0, 0, 0.93],
          [-0.066, 0.069, 0.071],
          [-0.038, 0.068, 0.071],
          [-0.027, 0.051, 0.055, 0, 0, 0.78],
        ],
        12,
        0.025,
      )
      loft(
        cord,
        [
          [-0.103, 0.064, 0.067],
          [-0.096, 0.064, 0.068],
        ],
        12,
      )
      bind(arm.forearm, cotton)
    }
    const foot = side === 1 ? rig.right : rig.left
    loft(
      denim,
      [
        [-thigh - shin + 0.013, 0.062, 0.065],
        [-0.77, 0.068, 0.071],
        [-0.755, 0.062, 0.063, 0, 0, 0.85],
        [-0.723, 0.064, 0.066],
        [-0.614, 0.073, 0.079, 0.008],
        [-0.5, 0.069, 0.071],
        [-0.46, 0.064, 0.074, 0, 0, 0.83],
        [-thigh, 0.07, 0.08, -0.003],
        [-0.417, 0.067, 0.079, 0, 0, 0.95],
        [-0.38, 0.066, 0.075],
        [-0.336, 0.072, 0.083],
        [-0.176, 0.085, 0.105],
        [-0.097, 0.079, 0.093],
        [-0.035, 0.074, 0.083],
        [0.029, 0.061, 0.072],
      ],
      12,
      0.022,
    )
    bind(foot.thigh, cotton, foot.calf, thigh)
    loft(
      baker ? 0x455664 : shade(denim, 1.28),
      [
        [-0.401, 0.067, 0.071],
        [-0.368, 0.068, 0.074],
      ],
      11,
      0.019,
    )
    bind(foot.calf, cotton)
    loft(
      0x281e1b,
      [
        [0, 0.061, 0.132],
        [0.012, 0.067, 0.14],
        [0.029, 0.068, 0.14],
      ],
      16,
    )
    loft(
      welt,
      [
        [0.024, 0.069, 0.141],
        [0.033, 0.068, 0.14],
      ],
      16,
    )
    loft(
      baker ? 0x5c3629 : look.id % 3 === 0 ? 0x54382d : look.id % 3 === 1 ? 0x27323a : 0x684338,
      [
        [0.033, 0.067, 0.14],
        [0.056, 0.064, 0.134, 0, 0, 1.15],
        [0.073, 0.06, 0.115, 0.009],
        [0.108, 0.057, 0.077, 0.037],
        [0.137, 0.053, 0.066, 0.042],
      ],
      14,
    )
    for (let i = 0; i < (baker ? 3 : 2); i++)
      tube(
        0xceb08a,
        [-0.032, 0.079 + i * 0.012, -0.068 + i * 0.014],
        [0.032, 0.084 + i * 0.012, -0.063 + i * 0.014],
        0.0038,
        0.0038,
        5,
      )
    bind(foot.sole, leather)
  }

  loft(
    complexion,
    [
      [-0.048, 0.011, 0.024, 0.049, 0.035],
      [-0.025, 0.019, 0.053, 0.052, 0.035],
      [0.023, 0.022, 0.047, 0.047, 0.035],
      [0.046, 0.012, 0.028, 0.035, 0.035],
    ],
    10,
  )
  bind(rig.free.palm, skin)
  for (const [j, finger] of rig.free.fingers.entries()) {
    for (let i = 0; i < 4; i++) {
      const y = 0.03 - 0.0193 * i
      const length = j === 0 ? 0.035 : j === 1 ? 0.025 : i === 3 ? 0.014 : 0.023
      tube(
        shade(complexion, j === 1 ? 1.048 : 1),
        [0, y, 0.005],
        [0, y, -length - 0.004],
        0.0105 - i * 0.0004,
        (j === 2 ? 0.008 : 0.01) - i * 0.0004,
        7,
      )
    }
    bind(finger, thin)
  }
  cordon(
    complexion,
    [
      [0.008, -0.01, 0.012],
      [0, 0.005, -0.036],
      [0.004, -0.005, -0.069],
    ],
    0.0128,
  )
  bind(rig.free.thumb, thin)
  loft(
    complexion,
    [
      [-0.034, 0.021, 0.028, -0.021],
      [0, 0.034, 0.052, -0.03],
      [0.038, 0.023, 0.03, -0.042],
    ],
    9,
  )
  bind(rig.carry.palm, skin)
  for (let i = 0; i < 4; i++)
    cordon(
      complexion,
      [
        [0.001, 0.026 - i * 0.016, -0.034],
        [0, 0.028 - i * 0.017, -0.096],
        [0.017, 0.022 - i * 0.017, -0.12],
      ],
      0.0097,
    )
  tube(
    baker ? 0xc87e57 : shade(complexion, 1.07),
    [0.018, 0.019, -0.017],
    [0.033, 0.016, -0.081],
    0.015,
    0.011,
    7,
  )
  bind(rig.carry.palm, thin)

  if (look.item !== 'none' && look.item !== 'apron') {
    luggage(kit, look)
    bind(rig.apron, look.item === 'satchel' || look.item === 'coffee' ? leather : cotton)
  }
  if (look.item === 'apron') {
    // Two folded lengths of linen fall on opposite sides of the carrying arm.
    loft(
      0xe4ccac,
      [
        [-0.187, 0.105, 0.025, 0.064],
        [-0.114, 0.11, 0.032, 0.066],
        [-0.054, 0.116, 0.031, 0.058],
        [0.018, 0.1, 0.039, 0.023],
      ],
      15,
      0.034,
    )
    loft(
      flour,
      [
        [-0.259, 0.103, 0.026, -0.092, -0.012, 0.82],
        [-0.248, 0.106, 0.029, -0.092, -0.012],
        [-0.154, 0.112, 0.033, -0.083, -0.006],
        [-0.073, 0.12, 0.032, -0.072],
        [-0.034, 0.12, 0.042, -0.051],
        [0, 0.113, 0.078],
        [0.027, 0.092, 0.049, 0.004],
      ],
      18,
      0.066,
    )
    for (const y of [-0.23, -0.206])
      loft(
        cord,
        [
          [y, 0.107, 0.03, -0.093, -0.012],
          [y + 0.009, 0.108, 0.032, -0.093, -0.012],
        ],
        18,
        0.033,
      )
    loft(
      scarf,
      [
        [-0.18, 0.112, 0.034, -0.086, -0.008],
        [-0.176, 0.113, 0.034, -0.086, -0.008],
      ],
      18,
    )
    bind(rig.apron, cotton)
    wheat(0, -0.145, -0.121, 1.36)
    bind(rig.apron, brass)
  }

  function animate(coords: Float32Array, normals: number[], vertices: Float32Array, ns: Float32Array) {
    const left = Math.max(0, rig.left.thigh.up.dot(rig.coat.back))
    const right = Math.max(0, rig.right.thigh.up.dot(rig.coat.back))
    for (const { frame: f, from, to, joint: g, pivot } of parts) {
      const { right: r, up: u, back: v, origin: p } = f
      for (let j = from; j < to; j += 3) {
        const x = coords[j] ?? 0
        let y = coords[j + 1] ?? 0,
          z = coords[j + 2] ?? 0
        if (f === rig.coat && y < 0.14 && z < 0) {
          const raised = (x > 0 ? right : left) * smooth(-z / 0.101)
          y += (0.14 - y) * raised * 0.78
          z -= 0.053 * raised * smooth((0.14 - y) / 0.134)
        }
        if (j >= eyeFrom && j < eyeTo) y += (eyes - y) * rig.blink * 0.93
        const nx = normals[j] ?? 0,
          ny = normals[j + 1] ?? 0,
          nz = normals[j + 2] ?? 0
        let px = p.x + x * r.x + y * u.x + z * v.x
        let py = p.y + x * r.y + y * u.y + z * v.y
        let pz = p.z + x * r.z + y * u.z + z * v.z
        let a = nx * r.x + ny * u.x + nz * v.x
        let b = nx * r.y + ny * u.y + nz * v.y
        let c = nx * r.z + ny * u.z + nz * v.z
        if (g && y < -pivot + 0.058) {
          const dy = y + pivot,
            t = smooth(0.5 - dy / 0.116)
          const { right: h, up: k, back: l, origin: q } = g
          px += t * (q.x + x * h.x + dy * k.x + z * l.x - px)
          py += t * (q.y + x * h.y + dy * k.y + z * l.y - py)
          pz += t * (q.z + x * h.z + dy * k.z + z * l.z - pz)
          a += t * (nx * h.x + ny * k.x + nz * l.x - a)
          b += t * (nx * h.y + ny * k.y + nz * l.y - b)
          c += t * (nx * h.z + ny * k.z + nz * l.z - c)
        }
        vertices[j] = px
        vertices[j + 1] = py
        vertices[j + 2] = pz
        ns[j] = a
        ns[j + 1] = b
        ns[j + 2] = c
      }
    }
  }
  return { id: look.id + 1, start, lastIndex: b.indices.length, animate }
}
