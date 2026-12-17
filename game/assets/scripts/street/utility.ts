import { Fabric, finish as f } from '../../../src/bangkok/geometry.ts'
import { kerb } from '../../../src/simulation/avenue.ts'
import { speedrunSeed, stream } from '../../../src/simulation/random.ts'
import type { Point } from '../../../src/world/mesh.ts'

const iron = 0x46525b,
  zinc = 0x929897,
  asphalt = 0x28272d,
  black = 0x141820,
  ceramic = 0x87a9a0,
  oxide = 0x925632
const { cos, sin, PI } = Math

// A single strip of connected rings keeps the outside of tight bends closed.
function cable(b: Fabric, path: Point[], r = 0.016, tone = black) {
  b.use(f.matte)
  let last = -1
  for (const [i, p] of path.entries()) {
    const a = path[i - 1] ?? p,
      c = path[i + 1] ?? p
    const dx = c[0] - a[0],
      dy = c[1] - a[1],
      dz = c[2] - a[2]
    const flat = Math.hypot(dy, dz)
    const length = Math.hypot(dx, flat)
    if (!flat) throw new Error('Bad cable tangent')
    const sy = dy / flat,
      sz = dz / flat
    const base = b.p.length / 3
    for (let k = 0; k < 3; k++) {
      const u = cos((k * 2 * PI) / 3) * r,
        v = sin((k * 2 * PI) / 3) * r
      b.point(
        [
          p[0] + (u * flat) / length,
          p[1] + v * sz - (u * dx * sy) / length,
          p[2] - v * sy - (u * dx * sz) / length,
        ],
        tone,
      )
      if (last >= 0) {
        const l = (k + 1) % 3
        b.indices.push(last + k, base + k, last + l, last + l, base + k, base + l)
      }
    }
    last = base
  }
}

// Local +X faces the street. The two sides use the same hardware mirrored across the median.
export function pole() {
  const b = new Fabric()
  b.use(f.cement).box(0x83827a, 0, 5.63, 0, 0.301, 11.26, 0.31, 0, 0.61)
  b.box(0x5e6057, 0, 0.36, 0, 0.404, 0.72, 0.403, 0, 0.89)
  b.use(f.metal)
  for (const h of [1.046, 1.91, 2.77, 3.8, 4.52, 5.45, 5.94, 6.21, 6.56, 7.23, 8.69, 10.43]) {
    const w = 0.315 - 0.01 * h
    b.bar(h < 2 ? oxide : iron, 0, h, 0, w, 0.052, w + 0.011)
    b.box(zinc, w / 2, h, 0, 0.02, 0.062, 0.073)
  }
  for (let i = 0; i < 8; i++) {
    const h = 0.726 + i * 0.132
    b.use(f.matte).bar(i % 2 ? 0x232531 : 0xd9a524, 0, h, 0, 0.319 - i * 0.001, 0.132, 0.324 - i * 0.001)
  }
  b.use(f.metal)
  // Two levels of galvanized crossarms, stays, pins and glazed insulators.
  for (const h of [8.78, 10.53]) {
    b.box(iron, 0, h, 0, 2.062, 0.101, 0.107)
    b.box(zinc, 0, h + 0.056, 0, 2.085, 0.019, 0.131)
    for (const s of [-1, 1]) {
      b.openPole(iron, [0, h - 0.57, 0], [s * 0.82, h, 0], 0.032, 0.032, 4)
      for (const n of [0.366, 0.906]) {
        const x = n * s
        b.openPole(black, [x, h + 0.061, 0], [x, h + 0.371, 0], 0.034, 0.034, 5)
        for (let i = 0; i < 3; i++) {
          const y = h + 0.119 + i * 0.081
          b.openPole(i === 0 ? 0x52726d : ceramic, [x, y, 0], [x, y + 0.051, 0], 0.098, 0.058, 6)
        }
        b.box(asphalt, x, h + 0.359, 0, 0.103, 0.078, 0.09)
      }
    }
  }
  for (const h of [5.45, 5.94, 6.56]) {
    b.box(iron, 0.272, h, 0, 0.87, 0.058, 0.238)
    b.box(zinc, 0.685, h + 0.063, 0, 0.038, 0.17, 0.239)
    b.openPole(iron, [0.103, h - 0.36, 0], [0.61, h, 0], 0.022, 0.022, 4)
  }
  b.box(0x343b46, 0.213, 5.033, 0, 0.227, 0.522, 0.399)
  b.box(0x8b8880, 0.329, 5.045, 0, 0.029, 0.48, 0.36)
  b.box(0x292f39, 0.35, 5.126, 0, 0.019, 0.221, 0.326)
  b.box(0xb9b497, 0.361, 5.17, -0.051, 0.011, 0.059, 0.161)
  b.bar(oxide, 0.361, 5.11, -0.066, 0.011, 0.017, 0.129)
  for (const i of [-1, 1]) {
    b.bar(iron, 0.356, 5.032, i * 0.171, 0.048, 0.107, 0.028)
    b.box(zinc, 0.378, 5.019, i * 0.171, 0.013, 0.032, 0.021)
  }
  for (let i = 0; i < 4; i++) {
    const p = -0.104 + i * 0.064
    b.use(f.metal).openPole(i & 1 ? iron : black, [p, 0.205, 0.18], [p, 4.53, 0.16], 0.026, 0.022, 5)
    cable(b, [
      [p, 4.495, 0.16],
      [p, 4.61, 0.212],
      [0.123 + i * 0.042, 4.67, 0.144],
      [0.178 + i * 0.03, 4.819, 0.127],
    ])
  }
  b.use(f.metal).box(0x968a72, 0.213, 2.36, 0.03, 0.134, 0.494, 0.25)
  for (let i = 0; i < 5; i++) b.bar(iron, 0.285, 2.427 + i * 0.024, 0.026, 0.027, 0.011, 0.168)
  b.box(0x222a39, 0.284, 2.25, 0.027, 0.03, 0.109, 0.154)
  b.box(0xb9c7d7, 0.306, 2.246, 0.027, 0.019, 0.06, 0.094)
  const tip = kerb + 0.95 - 9.56
  b.openPole(zinc, [0, 7.241, 0], [1.23, 8.259, 0], 0.075, 0.061)
  b.openPole(zinc, [1.23, 8.259, 0], [tip, 8.56, 0], 0.063, 0.051)
  b.openPole(iron, [0, 7.921, 0], [1.38, 8.271, 0], 0.027, 0.027, 4)
  b.box(0x354351, tip, 8.553, 0, 1.006, 0.165, 0.482, 0, 0.849)
  b.box(zinc, tip, 8.484, 0, 1.021, 0.044, 0.49)
  return b
}

export function transformer() {
  const b = new Fabric()
  b.use(f.metal).box(iron, -0.595, 6.942, -0.185, 1.404, 0.143, 1.64)
  b.openPole(iron, [0, 6.145, -0.04], [-1.035, 6.943, -0.04], 0.057, 0.057, 4)
  b.box(0x79878a, -0.704, 7.564, -0.18, 0.826, 1.151, 1.09)
  for (const y of [7.099, 8.163]) b.box(0x4f6162, -0.704, y, -0.18, 0.937, 0.072, 1.219)
  for (let j = 0; j < 10; j++) b.bar(0x566868, -0.271, 7.598, -0.635 + j * 0.1, 0.149, 0.8, 0.03)
  for (const i of [-1, 0, 1]) {
    const x = -0.704 + i * 0.265
    b.openPole(0x473632, [x, 8.18, -0.18], [x, 8.568, -0.18], 0.086, 0.051, 6)
    cable(
      b,
      [
        [x, 8.56, -0.18],
        [x - 0.044, 8.741, -0.19],
        [x - 0.222, 8.805, -0.19],
        [-0.906, 9.139, 0],
      ],
      0.02,
    )
  }
  return b
}

// Splice loops, one tethered to the trunk and one hanging from the rack.
export function slack() {
  const b = new Fabric()
  for (const s of [-1, 1]) {
    const rz = s < 0 ? 0.397 : 0.247,
      ry = s < 0 ? 0.328 : 0.433
    const y = s < 0 ? 5.56 : 5.86,
      z = s < 0 ? -0.663 : 0.457
    const turns = s < 0 ? 2 : 1,
      steps = 20 * turns
    const path: Point[] = [
      [0.444, y + 0.026, 0],
      [0.552, y + 0.048, z * 0.44],
    ]
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        a = t * turns * PI * 2
      const k = sin(a)
      path.push([
        0.591 + t * 0.076 + 0.054 * k,
        y + ry * (cos(a) - 1) + k * 0.052,
        z + s * k * rz + 0.049 * (1 - cos(a)),
      ])
    }
    path.push([0.49, y - 0.015, z * 1.32], [0.351, y + 0.032, z * 1.43], [0.213, 5.96, 0.041])
    cable(b, path, 0.021, s < 0 ? black : 0x24212a)
    b.use(f.metal).box(iron, 0.589, y + 0.011, z, 0.238, 0.101, 0.039)
    b.box(s < 0 ? zinc : oxide, 0.634, y - 2 * ry, z + 0.096, 0.112, 0.062, 0.032)
  }
  // Waterproof splice closure with sleeve, end boots, straps and feeder leads.
  b.use(f.matte).pole(0x252731, [0.497, 6.027, 0.69], [0.497, 6.027, 1.346], 0.119, 0.119, 8)
  for (const s of [-1, 1]) {
    const z = 1.018 + s * 0.26
    b.use(f.metal).openPole(iron, [0.497, 6.027, z], [0.497, 6.027, z + 0.043 * s], 0.132, 0.132, 8)
    b.use(f.matte).openPole(
      black,
      [0.497, 6.027, z + 0.066 * s],
      [0.497, 6.027, z + 0.175 * s],
      0.091,
      0.055,
      6,
    )
  }
  b.box(0xe4c977, 0.614, 6.021, 1.014, 0.016, 0.045, 0.147)
  const random = stream(speedrunSeed, 'tangled service loops')
  for (let j = 0; j < 7; j++) {
    const side = j % 2 ? 1 : -1
    const reach = side * (0.594 + random() * 0.91)
    const lift = 4.559 + random() * 0.825
    const y = j % 2 ? 6.643 : 6.025
    const x = 0.266 + random() * 0.31
    const path: Point[] = [[x, y, 0]]
    for (let i = 1; i <= 11; i++) {
      const t = i / 12
      const arc = sin(t * PI)
      path.push([
        x + (0.671 - x) * arc + 0.083 * sin(5 * t + j),
        y + (5.082 - y) * t - arc * (5.72 - lift),
        reach * arc * (1.3 - 0.58 * t),
      ])
    }
    path.push([0.213, 5.086, 0])
    cable(b, path, 0.014 + random() * 0.006, j === 2 ? 0x604536 : 0x161921)
  }
  return b
}

export function span(random: () => number, crossing = false) {
  const b = new Fabric()
  function line(x: number, y: number, r: number, sag: number, wave: number, main = false) {
    const tone = main ? 0x1a1c24 : random() < 0.76 ? 0x141721 : 0x39322f
    b.use(main ? f.wire : f.matte)
    let base = -1
    const steps = main ? 12 : 9
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      const arc = t * (1 - t) * 4
      const offset = arc * wave
      const dx = x + offset * cos(t * 5)
      const dy = y - arc * sag * (crossing ? 0.49 : 1) + offset * sin(t * 9)
      // Thin lines use a slanted strip. Keep the heavy cable round from every angle.
      const v = b.point([dx - r, dy - r, -30 * t], tone)
      if (main) b.point([dx + r, dy - r, -30 * t], tone)
      b.point([dx + (main ? 0 : r * 0.42), dy + r, -30 * t], main ? 0x30303a : tone)
      if (base >= 0) {
        const sides = main ? 3 : 1
        for (let k = 0; k < sides; k++) {
          const l = (k + 1) % 3
          b.indices.push(base + k, v + k, base + l, base + l, v + k, v + l)
        }
      }
      base = v
    }
  }
  // Both span variants share the same sockets, including the loose leads.
  for (const h of [8.78, 10.53])
    for (const x of [-0.906, -0.366, 0.366, 0.906]) {
      line(x, h + 0.361, 0.015, 0.384 + 0.255 * random(), 0.012)
    }
  for (const h of [5.45, 5.94, 6.56]) {
    const y = h + 0.104
    const sag = 0.507 + 0.47 * random()
    line(0.471, y, 0.049, sag, 0, true)
    for (let i = 0; i < 5; i++) {
      line(
        0.294 + i * 0.061,
        y + i * 0.012 - 0.033,
        0.011 + i * 0.0022,
        sag + 0.108 * random(),
        (random() - 0.5) * 0.24,
      )
    }
    for (let i = 0; i < 4; i++) {
      line(0.231 + i * 0.108, y - 0.025, 0.01 + 0.002 * i, 0.37 + 1.23 * random(), (random() - 0.5) * 0.55)
    }
    for (let i = 1; i < 6; i++) {
      const u = i / 6
      b.use(f.metal).bar(
        i === 2 ? oxide : iron,
        0.471,
        y - 4 * u * (1 - u) * sag * (crossing ? 0.49 : 1),
        -30 * u,
        0.136,
        0.132,
        0.066,
      )
    }
  }
  if (crossing) {
    // Hang the regular lamp from stays over the centre of the railway.
    const tip = kerb + 0.95 - 9.56
    for (const z of [0, -30]) {
      for (const x of [-0.143, 0.143])
        b.use(f.wire).cable(black, [x, 10.43, z], [tip, 8.914, -15], 0.021, 0.18, 7)
    }
    b.use(f.metal).openPole(iron, [tip, 8.56, -15], [tip, 8.916, -15], 0.042)
    b.box(iron, tip, 8.547, -15, 1.006, 0.156, 0.23, 0, 0.81)
    b.box(zinc, tip, 8.481, -15, 1.021, 0.044, 0.246)
    b.use(f.lamp).box(0xbfe9ff, tip, 8.45, -15, 0.9, 0.075, 0.195)
  }
  return b
}
