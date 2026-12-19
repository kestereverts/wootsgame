import { avenueParking } from '../simulation/approaches.ts'
import type { BusView } from '../simulation/bus.ts'
import { elevation } from '../simulation/streets.ts'
import { Batch, draw, type Point, shade } from '../world/mesh.ts'
import { signCase } from '../world/signs.ts'
import type { Contacts } from './contact.ts'
import type { District } from './district.ts'

const rubber = 0x17181c,
  chrome = 0xc4bda9,
  glass = 0x203446
const colors = [0x287067, 0x823c2d, 0x394659, 0xe3d6c6, 0xc0ad88, 0x488692, 0x7b2932, 0x354e45]
function wheel(b: Batch, x: number, z: number, r: number) {
  const sign = Math.sign(x)
  b.pole(0x0d1016, [x - sign * 0.19, r, z], [x - sign * 0.052, r, z], r * 1.061, r * 1.05, 16)
  b.pole(rubber, [x - sign * 0.161, r, z], [x, r, z], r, r * 0.966, 16)
  b.pole(0x292829, [x, r, z], [x + sign * 0.013, r, z], r * 0.819, r * 0.734, 16)
  b.pole(chrome, [x + sign * 0.013, r, z], [x + sign * 0.021, r, z], r * 0.682, r * 0.61, 16)
  b.pole(0x5c5752, [x + sign * 0.021, r, z], [x + sign * 0.027, r, z], r * 0.341, r * 0.31, 10)
  b.pole(0xe4ddca, [x + sign * 0.027, r, z], [x + sign * 0.036, r, z], r * 0.237, r * 0.214, 8)
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3
    const y = r + 0.492 * r * Math.cos(angle),
      v = z + 0.492 * r * Math.sin(angle)
    b.pole(rubber, [x + sign * 0.021, y, v], [x + sign * 0.024, y, v], r * 0.082, r * 0.082, 5)
  }
}

// Each section is height, half-width and front/rear station. Shared vertices roll the highlight around the corners.
type Section = readonly [number, number, number, number]
function shell(b: Batch, color: number, rows: Section[], radius: number) {
  let last = -1
  const sides = 16
  for (const [y, x, front, back] of rows) {
    const first = b.p.length / 3
    for (let i = 0; i < sides; i++) {
      const j = Math.floor(i / 4),
        a = (j + (i % 4) / 3) * Math.PI * 0.5
      const c = Math.cos(a),
        s = Math.sin(a)
      const dx = (j === 0 || j === 3 ? 1 : -1) * (x - radius)
      const dz = j < 2 ? back - radius : front + radius
      b.point([dx + radius * c, y, dz + radius * s], color)
    }
    if (last >= 0) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides
        b.indices.push(last + j, first + j, last + k, first + j, first + k, last + k)
      }
    } else for (let j = 2; j < sides; j++) b.indices.push(first, first + j - 1, first + j)
    last = first
  }
  for (let j = 2; j < sides; j++) b.indices.push(last, last + j, last + j - 1)
}

function apron(b: Batch, width: number, body: number, axles: number[], r: number, length: number) {
  const sill = r * 2.19
  for (const sign of [-1, 1]) {
    const x = sign * width
    let edge = -length + 0.08
    for (const z of axles) {
      const radius = r * 1.127
      const stop = z - radius
      b.box(
        body,
        x - sign * 0.044,
        (sill + 0.219) * 0.5,
        (edge + stop) * 0.5,
        0.088,
        sill - 0.219,
        stop - edge + 0.011,
      )
      b.box(rubber, x - sign * 0.044, 0.24, (edge + stop) * 0.5, 0.098, 0.131, stop - edge - 0.026)
      for (let j = 0; j < 12; j++) {
        const a = (j * Math.PI) / 12,
          c = ((j + 1) * Math.PI) / 12
        const u = z + radius * Math.cos(a),
          v = z + radius * Math.cos(c)
        const p: Point = [x, r + radius * Math.sin(a), u],
          q: Point = [x, r + radius * Math.sin(c), v]
        b.face(body, p, q, [x, sill, v], [x, sill, u])
        b.face(shade(body, 0.64), p, q, [x - sign * 0.043, q[1], v], [x - sign * 0.043, p[1], u])
      }
      wheel(b, x - sign * 0.025, z, r)
      edge = z + radius
    }
    b.box(
      body,
      x - sign * 0.044,
      (sill + 0.219) * 0.5,
      (edge + length - 0.08) * 0.5,
      0.088,
      sill - 0.219,
      length - 0.08 - edge,
    )
  }
  b.box(0x24242a, 0, 0.382, 0, width * 1.71, 0.447, length * 2 - 0.55)
}

function plates(b: Batch, length: number, h: number) {
  for (const s of [-1, 1]) {
    const z = s * (length + 0.021)
    const registration = signCase(
      b,
      rubber,
      [0, h, z],
      [0.507, 0.126, 0.05],
      [0.023, 0.0125],
      s < 0 ? Math.PI : 0,
    )
    b.face(0xf5bd3e, ...registration.front)
    for (let i = 0; i < 7; i++) b.box(rubber, -0.176 + 0.059 * i, h, z + s * 0.034, 0.024, 0.064, 0.012)
  }
}

export function motorcar(body: number, hatch: boolean) {
  const b = new Batch()
  const roof = hatch ? 1.54 : 1.393,
    quarter = hatch ? 1.983 : 1.658
  apron(b, 0.902, body, [-1.353, 1.311], 0.322, 2.139)
  shell(
    b,
    body,
    [
      [0.683, 0.894, -2.131, 2.117],
      [0.776, 0.909, -2.15, 2.142],
      [0.846, 0.885, -2.035, 2.124],
      [0.926, 0.86, -1.189, 2.02],
    ],
    0.159,
  )
  shell(
    b,
    glass,
    [
      [0.87, 0.868, -1.177, quarter],
      [0.977, 0.831, -1.043, quarter - 0.044],
      [roof - 0.05, 0.713, -0.378, hatch ? 1.505 : 0.98],
    ],
    0.115,
  )
  shell(
    b,
    body,
    [
      [roof - 0.091, 0.738, -0.42, hatch ? 1.546 : 1.05],
      [roof, 0.72, -0.323, hatch ? 1.463 : 0.962],
      [roof + 0.041, 0.646, -0.236, hatch ? 1.374 : 0.84],
    ],
    0.177,
  )
  for (const s of [-1, 1]) {
    const z = s * 1.98
    b.box(body, 0, 0.526, z, 1.705, 0.439, 0.297, 0, 1.039)
    b.box(rubber, 0, 0.367, z, 1.756, 0.176, 0.346)
    b.box(shade(body, 0.92), 0, 0.323, z, 1.688, 0.111, 0.31)
    b.box(0x202226, s * 0.906, 0.719, 0.042, 0.016, 0.047, 3.892)
    b.box(chrome, s * 0.867, 0.914, 0.284, 0.037, 0.036, 2.417)
    for (const n of [-1, 1]) {
      const u = n < 0 ? -1.137 : quarter - 0.06
      const v = n < 0 ? -0.374 : hatch ? 1.513 : 0.971
      b.pole(body, [s * 0.809, 0.887, u], [s * 0.68, roof - 0.038, v], 0.056, n < 0 ? 0.034 : 0.099, 5)
      b.box(chrome, s * 0.893, 0.809, 0.116 + n * 0.554, 0.04, 0.027, 0.213)
    }
    b.pole(rubber, [s * 0.844, 0.933, 0.396], [s * 0.703, roof - 0.024, 0.393], 0.053, 0.06, 4)
    b.pole(rubber, [s * 0.882, 0.886, -0.697], [s * 0.982, 0.977, -0.731], 0.036)
    b.box(body, s * 0.986, 1.002, -0.742, 0.194, 0.116, 0.166, 0.126, 0.79)
    b.box(0xfce6b6, s * 0.603, 0.639, -2.135, 0.391, 0.15, 0.062)
    b.box(0xff9827, s * 0.82, 0.641, -2.117, 0.067, 0.145, 0.081)
    b.box(0xba2318, s * 0.641, 0.686, 2.124, 0.366, 0.166, 0.059)
    b.box(0xffab2f, s * 0.633, 0.734, 2.157, 0.335, 0.04, 0.013)
    if (s < 0) b.pole(0x2a292a, [0.613, 0.246, 2], [0.613, 0.246, 2.162], 0.048, 0.05, 8)
  }
  b.box(0x161a1c, 0, 0.596, -2.153, 0.829, 0.27, 0.024)
  for (let j = 0; j < 4; j++) b.box(0x8e8d83, 0, 0.506 + 0.06 * j, -2.169, 0.79, 0.023, 0.02)
  b.box(0x171f24, 0, 0.454, -2.166, 1.146, 0.108, 0.023)
  plates(b, 2.161, 0.421)
  return b
}

export function van(body: number) {
  const b = new Batch()
  apron(b, 0.905, body, [-1.35, 1.356], 0.33, 2.15)
  shell(
    b,
    body,
    [
      [0.716, 0.907, -2.149, 2.151],
      [0.933, 0.898, -2.117, 2.142],
      [1.949, 0.812, -1.276, 2.133],
      [2.012, 0.744, -1.232, 2.043],
    ],
    0.105,
  )
  b.face(glass, [-0.785, 1.07, -2.034], [0.785, 1.07, -2.034], [0.723, 1.81, -1.439], [-0.723, 1.81, -1.439])
  b.box(rubber, 0, 0.588, -2.066, 1.729, 0.391, 0.192)
  b.box(body, 0, 0.534, 2.064, 1.73, 0.42, 0.181)
  for (const s of [-1, 1]) {
    b.face(
      glass,
      [s * 0.903, 1.052, -1.86],
      [s * 0.903, 1.052, -0.331],
      [s * 0.836, 1.811, -0.331],
      [s * 0.836, 1.811, -1.329],
    )
    if (s < 0) b.box(0x484349, 0, 1.346, 2.141, 0.037, 1.252, 0.039)
    b.box(0x29413f, s * 0.899, 1.058, 0.84, 0.025, 0.165, 2.226)
    b.box(0xb65a28, s * 0.874, 1.486, 0.84, 0.021, 0.479, 1.51)
    for (let j = 0; j < 3; j++)
      b.pole(
        0xffce84,
        [s * 0.894, 1.313, 0.539 + 0.23 * j],
        [s * 0.894, 1.665, 0.66 + 0.23 * j],
        0.056,
        0.079,
        6,
      )
    b.box(0xe9bb5b, s * 0.646, 0.746, -2.168, 0.369, 0.216, 0.047)
    b.box(0xd42119, s * 0.769, 0.877, 2.136, 0.122, 0.631, 0.049)
    b.box(rubber, s * 0.978, 1.269, -1.48, 0.152, 0.246, 0.199)
    b.box(0x536069, s * 0.413, 1.46, 2.138, 0.69, 0.696, 0.033)
  }
  plates(b, 2.158, 0.512)
  return b
}

const glyphs: Record<string, string> = {
  '0': '75557',
  '1': '26227',
  '2': '71747',
  '3': '71717',
  '5': '74717',
  '7': '71111',
  A: '25755',
  B: '65656',
  C: '74447',
  D: '65556',
  E: '74647',
  G: '74657',
  H: '55755',
  I: '72227',
  K: '55655',
  L: '44447',
  M: '57755',
  N: '57775',
  O: '75557',
  R: '75655',
  S: '74717',
  T: '72222',
  ' ': '00000',
  W: '55775',
}
function matrix(b: Batch, destination: string) {
  const size = 0.0341
  for (let i = 0; i < destination.length; i++) {
    const rows = glyphs[destination.charAt(i)] ?? '00000'
    for (let k = 0; k < 5; k++)
      for (let j = 0; j < 3; j++) {
        if (!((Number(rows.charAt(k)) >> j) & 1)) continue
        const x = (destination.length * 2 - 4 * i + j - 2) * size,
          y = 2.443 - k * size,
          z = -5.703
        b.face(0xffae38, [x, y, z], [x, y + 0.026, z], [x + 0.026, y + 0.026, z], [x + 0.026, y, z])
      }
  }
}
function coach(body: number, destination: string) {
  const b = new Batch()
  apron(b, 1.254, body, [-3.134, 3.011], 0.485, 5.697)
  shell(
    b,
    body,
    [
      [1.026, 1.254, -5.684, 5.681],
      [1.239, 1.256, -5.697, 5.688],
    ],
    0.176,
  )
  shell(
    b,
    glass,
    [
      [1.215, 1.247, -5.673, 5.674],
      [2.643, 1.244, -5.578, 5.564],
    ],
    0.194,
  )
  shell(
    b,
    0xf7ddab,
    [
      [0.98, 1.257, -5.657, 5.69],
      [1.24, 1.259, -5.688, 5.693],
    ],
    0.189,
  )
  shell(
    b,
    body,
    [
      [2.596, 1.244, -5.654, 5.681],
      [2.842, 1.256, -5.645, 5.671],
      [2.976, 1.145, -5.526, 5.543],
      [3.016, 1.039, -5.43, 5.471],
    ],
    0.231,
  )
  b.box(0xefe1c5, 0, 3.084, -0.56, 1.839, 0.224, 3.849, 0, 0.916)
  b.box(rubber, 0, 2.421, -5.638, 2.134, 0.364, 0.099)
  matrix(b, destination)
  b.box(body, 0, 0.661, -5.587, 2.264, 0.788, 0.193)
  b.box(body, 0, 0.672, 5.574, 2.253, 0.805, 0.212)
  b.box(rubber, 0, 0.331, -5.57, 2.401, 0.228, 0.255)
  b.box(rubber, 0, 0.304, 5.57, 2.401, 0.216, 0.258)
  for (const z of [-4.33, 1.25]) {
    b.box(rubber, 1.264, 1.452, z, 0.026, 2.324, 1.28)
    for (const a of [-0.3, 0.3]) {
      b.box(glass, 1.281, 1.46, z + a, 0.025, 2.147, 0.513)
      b.box(chrome, 1.303, 1.24, z + a, 0.019, 0.084, 0.524)
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j <= 8; j++) b.box(rubber, s * 1.254, 1.926, -5.501 + j * 1.376, 0.043, 1.421, 0.089)
    b.box(0x2d2726, s * 1.256, 0.578, 0, 0.018, 0.062, 5.08)
    b.box(rubber, s * 1.346, 2.339, -5.528, 0.329, 0.074, 0.114)
    b.box(rubber, s * 1.519, 2.096, -5.568, 0.163, 0.479, 0.203)
    b.pole(rubber, [s * 0.735, 1.248, -5.692], [s * 0.68, 1.585, -5.685], 0.024)
    b.pole(rubber, [s * 0.19, 1.475, -5.69], [s * 0.998, 1.623, -5.657], 0.016)
    b.box(0xffd484, s * 0.803, 0.692, -5.703, 0.446, 0.173, 0.035)
    b.box(0xff9d19, s * 1.056, 0.695, -5.689, 0.071, 0.172, 0.07)
    b.box(0xed2816, s * 1.037, 0.825, 5.684, 0.181, 0.416, 0.064)
    b.box(0xf1c965, s * 1.037, 0.837, 5.721, 0.167, 0.089, 0.025)
  }
  for (let j = 0; j < 4; j++) b.box(rubber, 0, 0.681 + 0.087 * j, 5.698, 1.434, 0.051, 0.056)
  plates(b, 5.715, 0.435)
  return b
}

export function services(city: District, run: BusView, occlusion: Contacts) {
  const vehicles = [...run.traffic, run.coach].map((p, i) => {
    const layover = i === run.traffic.length
    const bus = layover || i === 0 || i === 5
    const color = colors[i] ?? 0xad4030
    const vehicle = bus
      ? coach(color, layover ? '15 OLD SAWMILL' : i === 5 ? '11 KIRCHBERG' : '17 GARE')
      : i === 3
        ? van(color)
        : motorcar(color, i === 4 || i === 7)
    const e = draw(
      city.app,
      layover ? 'Kirchberg · layover' : bus ? 'Night service' : `Traffic ${i}`,
      vehicle.mesh(city.app),
      city.light.traffic,
      true,
    )
    return { e, p, bus, layover }
  })
  const cars = new Batch()
  for (const [i, p] of avenueParking.entries()) {
    const body = motorcar([0x315860, 0xc3b6a0, 0x984f40, 0x364255][i] ?? 0x315860, i === 1 || i === 3)
    const y = elevation(p.x, p.z)
    const grade = (elevation(p.x, p.z + 1.33) - elevation(p.x, p.z - 1.33)) / 2.66
    for (let j = 1; j < body.p.length; j += 3) body.p[j] = (body.p[j] ?? 0) - grade * (body.p[j + 1] ?? 0)
    city.place(body, p.x, y, p.z, p.h, false, cars)
  }
  const parking = draw(city.app, 'Traffic · Avenue de la Liberté', cars.mesh(city.app), city.light.traffic)
  const parkedCars = parking.render?.meshInstances[0]
  let coachPose: BusView['coach'] | undefined
  return () => {
    for (const { e, p: site, bus, layover } of vehicles) {
      const p = layover ? run.coach : site
      const h = layover ? p.h : p.h + Math.PI
      if (!layover || coachPose !== p) {
        const c = Math.cos(h),
          s = Math.sin(h)
        const grade = Math.atan(
          (elevation(p.x + s * 2, p.z - c * 2) - elevation(p.x - s * 2, p.z + c * 2)) / 4,
        )
        e.setPosition(p.x, elevation(p.x, p.z), p.z)
        e.setEulerAngles((grade * 180) / Math.PI, (-h * 180) / Math.PI, 0)
        if (layover) coachPose = run.coach
      }
      const distance2 = (run.x - p.x) ** 2 + (run.z - p.z) ** 2
      e.enabled = distance2 < 355 ** 2
      if (distance2 < 80 ** 2)
        occlusion.place(p.x, 0.056, p.z, h, bus ? 1.77 : 1.284, bus ? 6.61 : 2.694, -0.913)
    }
    if (parkedCars) parkedCars.visible = run.revisedStops && (run.x - 535) ** 2 + (run.z + 82) ** 2 < 225 ** 2
    if (parkedCars?.visible)
      for (const p of avenueParking) {
        if ((run.x - p.x) ** 2 + (run.z - p.z) ** 2 < 80 ** 2)
          occlusion.place(p.x, 0.056, p.z, p.h, 1.284, 2.694, -0.913)
      }
  }
}
