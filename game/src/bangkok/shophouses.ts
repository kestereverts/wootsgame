import { finishLine, kerb, sectorLength } from '../simulation/avenue.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import type { Point } from '../world/mesh.ts'
import type { ShopLight } from './emitters.ts'
import { Fabric, finish as f, type Rect, type Streetscape } from './geometry.ts'
import { pavement } from './pavement.ts'
import { leakClub, panel } from './signs.ts'

const halfPi = Math.PI / 2
const tube = [0xff3769, 0x24dcee, 0xffac29, 0xff34bd, 0x4c79fe, 0xff7c42, 0x48ffd9, 0xef3351]
const canvas = [0xb43331, 0x14898d, 0xc96a32, 0xc13978, 0x326498, 0x822948, 0x269687, 0xed4953]
const trim = 0x323346,
  black = 0x14141e
function shop(
  b: Fabric,
  lights: ShopLight[],
  z: number,
  x: number,
  id: number,
  style: number,
  random: () => number,
) {
  const color = tube[id % 8] ?? 0xff396a
  const canopy = canvas[id % 8] ?? 0x992649
  const closed = random() < 0.18 && style !== 2
  const serial = Math.abs(Math.sin(z * 1.721 + x * 32.54))
  const menu = style === 3 && z === 21 && id === 2 ? leakClub : serial > 0.69 ? id + 8 : id
  const lamp = style === 1 || (!closed && serial > 0.46)
  b.use(f.cement).box(0x656159, x - 0.27, 2.38, z, 0.47, 4.76, 6)
  b.use(f.matte).box(trim, x - 0.22, 2.1, z, 0.35, 4.2, 5.91)
  b.use(f.tile).box(0x90867b, x + 0.19, 0.236, z, 0.822, 0.143, 5.63)
  b.use(f.cement)
  for (const dz of [-2.88, 2.88]) b.box(0x9a8f8c, x + 0.077, 2.28, z + dz, 0.47, 4.56, 0.24)
  if (!closed) {
    const cell = id
    const rect: Rect = [(cell % 4) * 0.25 + 0.002, Math.floor(cell / 4) * 0.5 + 0.004, 0.246, 0.492]
    b.use(f.shop).panel(rect, x - 0.022, 1.955, z, 5.58, 3.54, -halfPi, serial > 0.29 ? 0xffffff : 0xb3ada0)
    b.use(f.metal)
    for (const k of [-1, 1]) b.box(trim, x + 0.096, 1.73, z + 2.06 * k, 0.11, 3.64, 0.073)
    b.use(f.lamp).box(id % 2 ? 0xa4ecff : 0xffc478, x + 0.19, 3.52, z, 0.063, 0.046, 1.81 + serial * 1.49)
    for (const k of [-1, 1]) {
      b.use(f.cement).box(0x716966, x + 0.095, 2.016, z + k * 2.747, 0.51, 3.712, 0.171)
      b.use(f.metal).box(0x42464d, x + 0.186, 3.418, z + k * 1.41, 0.138, 0.049, 2.714)
    }
    if (id === 1 || id === 5 || id === 6) {
      for (const k of [-1, 1]) {
        b.use(f.metal).box(0x2d393f, x + 0.12, 1.746, z + k * 0.984, 0.074, 2.87, 0.071)
        b.use(f.metal).box(0xb9b5a3, x + 0.163, 1.368, z + k * 0.139, 0.078, 0.706, 0.038)
        b.use(f.glass).box(0x738a83, x + 0.196, 1.401, z + k * 1.58, 0.04, 0.031, 2.367)
      }
    }
  } else {
    b.use(f.metal).box(0x626778, x + 0.08, 1.92, z, 0.07, 3.48, 5.65)
    for (let i = 0; i < 18; i++) b.box(0x3f4356, x + 0.125, 0.3 + i * 0.186, z, 0.04, 0.05, 5.58)
  }
  const height = 0.779 + 0.524 * serial
  const width = serial < 0.216 ? 3.96 : 5.48 - 0.21 * Math.sin(z)
  const y = 4.36 + 0.19 * Math.sin(id + z)
  const lip = 0.36 + 0.39 * serial
  if (lamp) lights.push({ x: x + lip + 0.019, y, z, width, height, color })
  b.use(lamp ? f.print : f.enamel).sign(
    panel(menu),
    [x + lip / 2, y, z],
    [width, height, lip + 0.038],
    0.04,
    0x2d3237,
    -halfPi,
    false,
    closed ? 0xb8b3a1 : 0xffffff,
  )
  if (!lamp && !closed) {
    for (const k of [-1, 1]) {
      b.use(f.metal).box(trim, x + lip + 0.236, y + height * 0.56, z + 1.24 * k, 0.612, 0.048, 0.104)
      b.use(f.lamp).box(0xffdf99, x + lip + 0.52, y + height * 0.56, z + 1.24 * k, 0.179, 0.061, 0.435)
    }
  }
  if (serial > 0.63) {
    b.use(f.metal).box(0x454753, x + 0.423, 2.467, z - 2.85, 0.218, 0.526, 0.296)
    b.box(black, x + 0.543, 2.512, z - 2.85, 0.032, 0.144, 0.165)
    b.cable(black, [x + 0.398, 2.702, z - 2.84], [x + 0.463, 4.057, z - 2.67], 0.037, 0.091, 4)
  }
  if (random() < 0.84) {
    const eave = 1.08 + random() * 1.46
    const front = 3.12 - 0.41 * serial
    b.use(f.canvas)
    const strips = id % 3 === 0 ? 12 : 1
    const step = 5.76 / strips
    for (let j = 0; j < strips; j++) {
      const left = z - 2.89 + j * step,
        right = z - 2.89 + (j + 1) * step,
        paint = j % 2 || id % 3 > 0 ? canopy : 0xd9c899
      b.face(paint, [x, 3.82, left], [x, 3.82, right], [x + eave, front, right], [x + eave, front, left])
      b.face(
        paint,
        [x + eave, front, left],
        [x + eave, front, right],
        [x + eave, front - 0.162, right],
        [x + eave, front - 0.162, left],
      )
    }
    b.use(lamp && id % 3 === 0 ? f.tube : f.metal).box(
      lamp && id % 3 === 0 ? color : 0x938471,
      x + eave - 0.07,
      front - 0.173,
      z,
      0.052,
      0.034,
      5.68,
    )
    b.use(f.metal)
    for (const k of [-1, 1])
      b.openPole(trim, [x, 2.48, z + k * 2.7], [x + eave, front - 0.017, z + k * 2.7], 0.036, 0.036, 4)
  }
  if (!closed && random() < 0.47) {
    b.use(f.metal).box(0x82736b, x + 0.75, 0.682, z - 1.11, 1.08, 0.96, 2.35)
    b.box(0xe4cbb1, x + 0.75, 1.19, z - 1.11, 1.17, 0.094, 2.51)
    b.use(f.enamel).panel(panel(menu), x + 1.305, 0.799, z - 1.11, 1.82, 0.481, -halfPi)
    b.use(f.metal)
    for (const dz of [-2.143, -0.115]) {
      b.bar(0x7d817f, x + 1.12, 1.629, z + dz, 0.052, 0.91, 0.057)
    }
    b.box(0xa6a7a4, x + 0.929, 2.066, z - 1.124, 0.69, 0.038, 2.246)
    b.use(f.tube).box(0xffdda3, x + 1.211, 2.02, z - 1.11, 0.039, 0.037, 1.73)
    b.use(f.matte)
    for (let i = 0; i < 6; i++)
      b.pole(
        i % 2 ? 0x9f4f29 : 0xe8c577,
        [x + 1, 1.24, z - 2.1 + i * 0.36],
        [x + 1, 1.39, z - 2.1 + i * 0.36],
        0.15,
        0.124,
        5,
      )
    for (const dz of [0.86, 1.63]) {
      b.use(f.matte).box(canopy, x + 1.462, 0.667, z + dz, 0.39, 0.066, 0.379)
      for (const a of [-1, 1])
        for (const k of [-1, 1])
          b.bar(canopy, x + 1.46 + k * 0.151, 0.414, z + dz + a * 0.139, 0.04, 0.46, 0.045)
    }
  }
}

function blade(b: Fabric, x: number, y: number, z: number, h: number, id: number) {
  const w = h * 0.238
  const x0 = x + w * 0.58
  b.use(f.metal)
  for (const k of [-1, 1]) {
    b.box(0x222334, x + w * 0.4, y + k * h * 0.4, z, w * 0.98, 0.095, 0.098)
    b.pole(
      0x252739,
      [x - 0.1, y + k * h * 0.4 + 0.65, z],
      [x + 0.93 * w, y + k * h * 0.4, z],
      0.033,
      0.033,
      4,
    )
  }
  b.use(id % 5 === 1 ? f.enamel : f.print).sign(
    panel(32 + id),
    [x0, y, z],
    [w, h, 0.378],
    0.07,
    0x151827,
    0,
    true,
  )
  b.use(id % 3 === 1 ? f.metal : f.tube).box(
    tube[(id * 5) % 8] ?? 0xffdcca,
    x0 + w * 0.5 + 0.083,
    y,
    z,
    0.04,
    h,
    0.056,
  )
}

function flats(b: Fabric, x: number, z: number, height: number, index: number) {
  b.use(f.cement).box(0x746e6c, x - 5, 4.76 + height / 2, z, 10, height, 6)
  const u = index * 0.125 + 0.001
  b.use(f.home).panel([u, 0.003, 0.123, 0.994], x + 0.016, 4.76 + height / 2, z, 6, height, -halfPi)
  for (let i = 0; i < 3; i++) {
    const y = 4.94 + (i * height) / 3
    b.use(f.cement).box(0x928782, x + 0.37, y, z, 0.88, 0.18, 5.92)
    b.use(f.metal)
    for (const dz of [-2.69, 2.69]) b.bar(trim, x + 0.76, y + 0.49, z + dz, 0.072, 0.91, 0.071)
    b.box(trim, x + 0.76, y + 0.87, z, 0.071, 0.069, 5.46)
    for (let j = 0; j < 6; j++) b.bar(trim, x + 0.766, y + 0.46, z - 2.25 + j * 0.9, 0.038, 0.82, 0.039)
    const dz = z + (index % 2 ? 2.16 : -2.16)
    b.box(0x918c89, x + 0.48, y + 0.52, dz, 0.55, 0.72, 1.05)
    b.box(0x373d47, x + 0.761, y + 0.51, dz, 0.023, 0.55, 0.63)
    for (let j = 0; j < 2; j++) b.bar(0x757983, x + 0.79, y + 0.4 + j * 0.22, dz, 0.038, 0.048, 0.66)
  }
  b.use(f.cement).box(0x82797a, x - 0.4, 4.81 + height, z, 2.14, 0.28, 6.11)
  b.box(trim, x - 2.41, 5.14 + height, z, 1.4, 0.74, 2.25)
  b.use(f.metal).pole(trim, [x - 1.06, 5 + height, z - 2.71], [x - 1.06, 7.88 + height, z - 2.71], 0.032)
}

function arcade(index: number) {
  const lights: ShopLight[] = []
  const b = new Fabric(),
    random = stream(speedrunSeed, `arcade ${index}`)
  const style = index % 4
  const x = -17.32 - random() * 0.93
  const modern = style === 1
  let previous = -1
  for (let j = 0; j < 10; j++) {
    const z = j * 6 - 27
    const pick = Math.floor(random() * 8)
    const id = pick === previous ? (pick + 3) % 8 : pick
    previous = id
    const edge = x - random() * 0.35
    shop(b, lights, z, edge, id, style, random)
    const tall = 8.32 + random() * 5.13
    if (!modern) flats(b, edge, z, tall, Math.floor(random() * 8))
    if (random() < (style === 2 ? 0.86 : 0.48)) {
      const h = 4.11 + random() * 5.28
      const sign = style === 2 ? ([1, 4, 5, 12, 13, 25, 26, 28, 30][j % 9] ?? 1) : Math.floor(random() * 32)
      blade(b, edge + 0.44, 5.41 + h * 0.51 + random() * 2.77, z - 2.34, h, sign)
    }
    if (style === 2) {
      b.use(f.matte).box(0x99172b, edge + 0.83, 5, z, 0.86, 0.54, 6.11)
      for (let k = 0; k < 3; k++) {
        const tz = z - 2 + k * 2
        b.use(f.lantern).orb(0xff491d, [edge + 1.23, 4.36, tz], 0.35, 0.431, 0.35, 8, 4)
        b.use(f.metal).bar(0xffcb49, edge + 1.23, 3.85, tz, 0.075, 0.28, 0.075)
      }
    }
  }
  if (modern) {
    b.use(f.curtain).box(index % 2 ? 0x305da4 : 0x295174, x - 7, 14.18, 0, 14, 18.99, 60)
    b.use(f.metal)
    for (let i = 0; i <= 15; i++) b.box(0x899bae, x + 0.087, 14.19, -30 + 4 * i, 0.19, 18.95, 0.104)
    for (let j = 0; j < 4; j++) {
      b.use(f.metal).box(trim, x + 0.24, 5.4 + j * 5.49, 0, 0.67, 0.39, 60)
      b.use(f.tube).box(j % 2 ? 0x5cdcf9 : 0xef2e8c, x + 0.584, 5.52 + j * 5.49, 0, 0.044, 0.094, 60)
    }
    b.use(f.placard).sign(
      panel(24 + (index % 8)),
      [x + 0.612, 16.03, 0],
      [35, 7.98, 0.24],
      0.09,
      trim,
      -halfPi,
    )
  }
  pavement(b, index)
  return { b, lights }
}

export async function shophouses(city: Streetscape, sources: ShopLight[], next: () => Promise<void>) {
  const rows = []
  for (let i = 0; i < 16; i++) {
    const { b, lights } = arcade(i)
    rows.push({ mesh: b.distanceMeshes(city.app, 108, 0.081), lights })
    await next()
  }
  const random = stream(speedrunSeed, 'street frontages')
  for (let s = -210; s <= finishLine + 210; s += 60) {
    const district = Math.floor(s / sectorLength)
    for (const sign of [-1, 1]) {
      if (district === 5 && sign === 1 && s > 6240 && s < 7120) continue
      if (s > 6180 && s < 6660) continue
      if (s > 7050 && s < 7270) continue
      const junction = Math.abs(s) % 300 === 150
      const style =
        district === 4
          ? 2
          : district === 1 || (district === 3 && random() < 0.59)
            ? 1
            : random() < 0.45
              ? 0
              : 3
      const store = rows[style + 4 * Math.floor(random() * 4)]
      if (!store) throw new Error('Empty arcade')
      const row = city.add('Shop houses', store.mesh, s, 296, junction ? sign * 31 : 0)
      if (!junction) {
        for (const panel of store.lights)
          sources.push({ ...panel, x: -sign * panel.x, z: -s - sign * panel.z })
      }
      if (sign === 1) row.setLocalEulerAngles(0, 180, 0)
      if (junction) row.setLocalScale(1, 1, 0.62)
    }
  }
}

function bundle(b: Fabric, x: number, z: number, random: () => number) {
  b.use(f.cement).box(0x827f7c, x, 5.61, z, 0.245, 11.22, 0.246, 0, 0.7)
  const side = Math.sign(x)
  b.use(f.metal)
  for (const y of [5.82, 6.78, 9.12, 10.64]) {
    b.box(trim, x, y, z, 1.44, 0.106, 0.12)
    for (let k = 0; k < 4; k++) {
      const a = x - 0.59 + k * 0.396
      b.box(black, a, y + 0.138, z, 0.103, 0.272, 0.087)
      b.box(0x45535d, a, y + 0.201, z, 0.169, 0.103, 0.16)
      const sag = y > 8 ? 0.49 : 0.81
      b.cable(black, [a, y + 0.25, z], [a, y + 0.25, z - 30], y > 8 ? 0.022 : 0.038, sag + random() * 0.66, 9)
    }
  }
  b.box(trim, x + 0.025, 6.1, z + 0.216, 0.57, 0.45, 0.224)
  for (const h of [1.73, 3.98, 5.016, 6.047]) {
    b.box(0x373f42, x, h, z, 0.276, 0.071, 0.281)
    b.box(0x767676, x - side * 0.166, h, z + 0.074, 0.087, 0.088, 0.062)
  }
  b.box(0x676758, x - side * 0.17, 1.36, z, 0.116, 0.451, 0.269)
  b.box(0x151925, x - side * 0.233, 1.411, z, 0.013, 0.162, 0.148)
  for (let i = 0; i < 4; i++) {
    const u = x + 0.19 * side,
      v = z - 0.112 + i * 0.069
    b.openPole(black, [u, 0.197, v], [u, 4.617, v], 0.026, 0.027, 4)
    b.cable(black, [u, 4.617, v], [x + 0.522 * side, 6.047, z + i * 0.15], 0.029, 0.49, 4)
  }
  if (Math.abs(z % 60) < 1) {
    const u = x + side * 0.519,
      v = z - 0.247
    b.use(f.metal).box(0x7d7771, u, 7.85, v, 0.735, 1.36, 0.891)
    for (let i = 0; i < 6; i++) {
      b.bar(0x57595b, u - side * 0.391, 7.842, v - 0.35 + i * 0.14, 0.116, 1.098, 0.042)
    }
    for (const a of [-1, 0, 1]) {
      const e = z + a * 0.275 - 0.23
      b.openPole(0x29221e, [u, 8.48, e], [u, 8.87, e], 0.047, 0.062, 5)
      b.cable(black, [u, 8.88, e], [u - side * 0.51, 9.21, e + 0.338], 0.019, 0.31, 4)
    }
    b.box(0x493f3a, x + 0.36 * side, 7.082, v, 1.13, 0.157, 1.039)
  }
  for (let i = 0; i < 9; i++) {
    const y = 5.56 + i * 0.13
    b.cable(
      black,
      [x - side * 0.43, y, z],
      [x - side * (0.25 + random() * 0.45), y, z - 30],
      0.017 + random() * 0.037,
      random() + 0.636,
      9,
    )
    if (i % 3 === 0)
      b.cable(black, [x, y, z], [x + side * 4.4, 6.11 + random() * 3, z - 3 - i], 0.032, 0.57, 5)
  }
  for (const dz of [-1.12, -0.91, 0.54, 1.31, 1.44]) {
    const radius = 0.27 + random() * 0.27
    const y = 5.72 + random() * 0.42
    const dx = x - side * 0.35
    let last: Point = [dx, y - radius, z + dz]
    for (let i = 1; i <= 9; i++) {
      const a = (i / 9) * Math.PI * 2
      const curr: Point = [
        dx + 0.065 * Math.sin(a),
        y - radius * Math.cos(a),
        z + dz + radius * Math.sin(a) * 0.76,
      ]
      b.cable(black, last, curr, 0.043, 0, 1)
      last = curr
    }
  }
  b.pole(trim, [x, 7.41, z], [side * 11.87, 8.36, z], 0.063)
  b.pole(trim, [side * 11.87, 8.36, z], [side * 9.67, 8.56, z], 0.063)
  b.box(trim, side * 9.56, 8.55, z, 0.99, 0.156, 0.46)
  b.use(f.lamp).box(z % 60 === 0 ? 0xffce98 : 0xbfe9ff, side * 9.56, 8.45, z, 0.9, 0.075, 0.39)
}

export function wires(city: Streetscape) {
  const random = stream(speedrunSeed, 'utility poles')
  const b = new Fabric()
  for (const sign of [-1, 1]) for (let i = 0; i < 4; i++) bundle(b, sign * (kerb + 0.95), -i * 30, random)
  const mesh = b.distanceMeshes(city.app, 132, 0.125)
  for (let s = -240; s < finishLine + 360; s += 120) {
    if (s >= 6120 && s < 6660) continue
    city.add('Utility bundles', mesh, s + 60, 302, 0, 60)
  }
}
