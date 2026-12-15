import { block, divided, finishLine, junctionOffset } from '../simulation/avenue.ts'
import type { Point } from '../world/mesh.ts'
import { Fabric, finish as f, type Streetscape } from './geometry.ts'
import { alignment, elevated, transverse } from './guideway.ts'
import { panel } from './signs.ts'

const grey = 0x9ca5ba,
  shadow = 0x4a5565,
  ribs = 0x656e7e,
  rail = 0x474f5d,
  honey = 0xffac49
const pale = 0x68eaff,
  pink = 0xff4584

function pier(b: Fabric, x: number, z: number, y: number, junction: boolean) {
  b.use(f.cement)
  b.box(shadow, x, 0.441, z, 2.77, 0.882, 2.67, 0, 0.92)
  b.box(grey, x, y / 2 - 0.186, z, 1.98, y - 0.36, 1.74, 0, 1.064)
  b.box(ribs, x, y - 1.026, z, 2.16, 1.95, 2.12, 0, 1.56)
  b.box(grey, x, y - 0.311, z, 3.8, 1.057, 2.64, 0, 1.14)
  for (const s of [-1, 1]) {
    b.use(f.metal).pole(rail, [x + s * 1.065, 0.51, z + 0.417], [x + s * 1.085, y - 1.03, z + 0.417], 0.072)
    b.use(f.cement).box(ribs, x + s * 0.698, y * 0.48, z + 0.942, 0.071, y - 0.98, 0.131)
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const high = 1.169 + k * 1.41
      b.use(f.metal).box(0x595a58, x + s * 1.068, high, z + 0.414, 0.212, 0.077, 0.205)
      b.use(f.cement).box(0x716e67, x + s * 0.706, high, z + 0.953, 0.151, 0.093, 0.092)
    }
    b.use(f.metal).box(0x383c40, x + s * 0.926, y - 0.119, z, 1.09, 0.34, 1.785)
    b.box(0x6a6e73, x + s * 1.208, y + 0.04, z, 1.372, 0.118, 1.912)
    b.use(f.cement).box(0x7d7e78, x + s * 0.649, 1.252, z + 0.91, 0.327, 0.61, 0.112)
  }
  if (junction) {
    b.use(f.matte).box(0x171420, x, 1.66, z + 0.953, 1.88, 2.336, 0.075)
    for (let i = 0; i < 5; i++) {
      const h = 0.63 + i * 0.409
      for (const s of [-1, 1])
        b.use(f.train).face(
          0xffbd3d,
          [x, h + 0.33, z + 1],
          [x + s * 0.94, h, z + 1],
          [x + s * 0.94, h + 0.172, z + 1],
          [x, h + 0.501, z + 1],
        )
    }
  }
}

function girder(b: Fabric, a: Point, c: Point, color: number, brackets = true) {
  const x = c[0] - a[0],
    z = c[2] - a[2]
  const angle = Math.atan2(z, x),
    length = Math.hypot(x, z) + 0.13
  const dx = -Math.sin(angle),
    dz = Math.cos(angle)
  const px = (a[0] + c[0]) / 2,
    pz = (a[2] + c[2]) / 2
  function section(offset: number, y: number, w: number, h: number, tint: number, kind = f.cement, top = 1) {
    b.use(kind).box(tint, px + offset * dx, a[1] + y, pz + offset * dz, length, h, w, angle, top)
  }
  section(0, -0.55, 9.82, 0.729, grey)
  for (const side of [-1, 1]) {
    section(2.42 * side, -1.34, 2.66, 1.211, ribs, f.cement, 1.36)
    section(2.42 * side, -1.96, 2.86, 0.19, grey)
    section(4.591 * side, 0.276, 0.488, 1.145, grey)
    section(4.586 * side, 0.919, 0.535, 0.115, ribs)
    section(4.853 * side, 0.676, 0.099, 0.094, color, f.tube)
    section(4.034 * side, -0.991, 0.35, 0.162, rail, f.metal)
    for (const i of [-1, 1]) section((2.08 + i * 0.72) * side, -0.089, 0.094, 0.17, rail, f.metal)
    section(2.26 * side, -2.066, 0.136, 0.075, color, f.tube)
    section(3.975 * side, -1.129, 0.085, 0.064, 0x293547, f.metal)
    section(3.788 * side, -1.18, 0.096, 0.088, 0x423e42, f.metal)
    section(4.814 * side, -0.144, 0.176, 0.09, 0x494647, f.metal)
    section(3.576 * side, -1.902, 0.074, 0.108, 0x555654, f.metal)
    if (!brackets) continue
    for (let j = 0; j < 2; j++) {
      const t = (j + 0.3) / 2
      const u = a[0] + x * t + side * dx * 4.252,
        z0 = a[2] + z * t + side * dz * 4.252
      b.use(f.metal).box(0x48494a, u, a[1] - 1.241, z0, 0.102, 0.127, 1.482, angle)
      b.box(0x565654, u + side * dx * 0.369, a[1] - 0.708, z0 + side * dz * 0.369, 0.09, 1.203, 0.107, angle)
    }
  }
}

function flyoverDeck(b: Fabric, a: Point, c: Point, color: number) {
  const x = c[0] - a[0],
    z = c[2] - a[2]
  const angle = Math.atan2(z, x),
    length = Math.hypot(x, z) + 0.18
  const dx = -Math.sin(angle),
    dz = Math.cos(angle)
  const px = (a[0] + c[0]) / 2,
    pz = (a[2] + c[2]) / 2
  function section(offset: number, y: number, w: number, h: number, tint: number, kind = f.cement, top = 1) {
    b.use(kind).box(tint, px + offset * dx, a[1] + y, pz + offset * dz, length, h, w, angle, top)
  }
  section(0, -0.55, 9.82, 0.729, grey)
  for (const side of [-1, 1]) {
    section(2.42 * side, -1.34, 2.66, 1.211, ribs, f.cement, 1.36)
    section(2.42 * side, -1.96, 2.86, 0.19, grey)
    section(4.591 * side, 0.276, 0.488, 1.145, grey)
    section(4.853 * side, 0.676, 0.099, 0.094, color, f.tube)
    section(2.26 * side, -2.066, 0.136, 0.075, color, f.tube)
  }
}

function skywalk(b: Fabric, z: number, station: boolean) {
  const c = station ? 0xffba57 : 0x5cdcee
  b.use(f.cement)
  b.box(grey, 0, 6.52, z, 34, 0.729, station ? 7.5 : 3.73)
  for (const s of [-1, 1]) {
    b.use(f.cement).box(ribs, 14.18 * s, 3.2, z, 1.06, 6.36, 2.147, 0, 1.36)
    for (let j = 0; j < 20; j++) {
      b.box(grey, 14.3 * s, 6.103 - 0.313 * j, z + (j * 0.48 + 2.32) * s, 2.45, 0.47, 0.54)
    }
    const a = station ? 3.65 : 1.75
    b.use(f.metal)
    b.box(rail, 0, 8.16, z + s * a, 32.98, 0.075, 0.123)
    b.box(grey, 0, 7.23, z + s * a, 33, 0.53, 0.075)
    for (let i = -16; i <= 16; i++) b.box(rail, i, 7.66, z + s * a, 0.053, 1.34, 0.1)
    for (let i = -16; i <= 16; i += 4) b.box(grey, i, 8.655, z + s * a, 0.119, 3.69, 0.122)
    b.use(f.tube).box(c, 0, 6.52, z + s * (a + 0.137), 33.7, 0.105, 0.124)
  }
  b.use(f.metal).box(0x304355, 0, 10.36, z, 34.21, 0.179, station ? 8 : 4.079)
  for (let i = -15; i <= 15; i += 3) b.use(f.lamp).box(0xd5f3ff, i, 10.219, z, 0.108, 0.073, 1.83)
  b.use(f.placard).sign(
    panel(station ? 26 : 24),
    [-7.65, 7.25, z + (station ? 3.862 : 1.98)],
    [8.56, 2.01, 0.24],
    0.043,
    rail,
  )
}

function station(b: Fabric) {
  b.use(f.cement).box(grey, 0, 11.02, 0, 23.47, 1.14, 98)
  for (const s of [-1, 1]) {
    const x = s * 8
    b.use(f.cement).box(grey, x, 12.79, 0, 7.45, 2.56, 98)
    b.use(f.metal).box(rail, x, 18.48, 0, 8.74, 0.44, 104)
    b.use(f.tube).box(0x65f4ff, s * 11.83, 13.41, 0, 0.087, 0.291, 98)
    b.use(f.tube).box(0x359deb, s * 11.83, 12.92, 0, 0.092, 0.162, 98)
    for (let i = -44; i <= 44; i += 4) {
      b.use(f.metal).box(rail, s * 11.12, 16.18, i, 0.27, 4.76, 0.262)
      b.box(rail, x, 10.316, i, 7.9, 0.317, 0.23)
      b.use(f.lamp).box(0xc5efff, x, 10.137, i, 4.53, 0.08, 0.157)
      b.box(0xffdca2, x, 18.17, i, 4.03, 0.081, 0.224)
    }
  }
  skywalk(b, 28, true)
}

export async function viaducts(city: Streetscape, next: () => Promise<void>) {
  const shaped = new Fabric()
  station(shaped)
  const terminal = shaped.bake(city.app)
  for (const line of elevated) {
    await next()
    let straight: ReturnType<Fabric['distanceMeshes']> | undefined
    for (let base = line.start; base < line.end; base += block) {
      const bend = base === line.start || base + block === line.end
      if (!bend && straight) {
        city.add('Skytrain · twin viaduct', straight, base + 150, 550, 0, 150)
        continue
      }
      const b = new Fabric()
      const tint = base < 1350 ? pale : base < 3200 ? pink : base > 4750 ? honey : 0x8db4ff
      if (!bend) {
        girder(b, [0, 13.1, 0], [0, 13.1, -block], tint, false)
        for (let j = 0; j < block; j += 10) {
          for (const side of [-1, 1]) {
            b.use(f.metal).box(0x48494a, side * 4.252, 13.1 - 1.241, -j - 5, 1.482, 0.127, 0.102)
            b.box(0x565654, side * 4.621, 13.1 - 0.708, -j - 5, 0.107, 1.203, 0.09)
          }
        }
      } else if (base === line.start) {
        for (let j = 0; j < 120; j += 15) {
          const s = base + j
          girder(b, [alignment(line, s), 13.1, -j], [alignment(line, s + 15), 13.1, -j - 15], tint)
        }
        girder(b, [0, 13.1, -120], [0, 13.1, -block], tint, false)
      } else {
        girder(b, [0, 13.1, 0], [0, 13.1, -180], tint, false)
        for (let j = 180; j < block; j += 15) {
          const s = base + j
          girder(b, [alignment(line, s), 13.1, -j], [alignment(line, s + 15), 13.1, -j - 15], tint)
        }
      }
      for (let j = 0; j < block; j += 30) {
        const s = base + j
        const u = Math.abs(junctionOffset(s)) === 30 ? s + Math.sign(junctionOffset(s)) * 5 : s
        const x = alignment(line, u)
        if ((divided(u) && Math.abs(x) < 0.1) || Math.abs(x) > 14.2) {
          pier(b, x, base - u, 10.48, Math.abs(junctionOffset(u)) < 40)
          b.use(f.cement).box(grey, x, 10.76, base - u, 8.71, 0.868, 2.38)
          for (const k of [-1, 1])
            b.use(f.lamp).box(0xffefd0, x + k * 3.85, 10.24, base - u, 0.514, 0.194, 1.25)
        }
      }
      const mesh = b.distanceMeshes(city.app, 240, 0.25, [f.train])
      if (!bend) straight = mesh
      city.add('Skytrain · twin viaduct', mesh, base + 150, 550, 0, 150)
    }
    city.add('Station platforms', terminal, line.station, 443)
  }
  await next()
  const transverseDeck = new Fabric()
  girder(transverseDeck, [-146, 12.12, 0], [146, 12.12, 0], pale)
  for (const s of [-1, 1]) {
    for (const x of [15.2, 46, 78, 109]) pier(transverseDeck, s * x, 0, 9.78, false)
    transverseDeck.use(f.cement).box(grey, 15.2 * s, 9.85, 0, 2.38, 0.84, 8.52)
    transverseDeck.use(f.tube).box(0x5ca4ff, 15.2 * s, 10.22, 0, 2.54, 0.064, 8.92)
  }
  const span = transverseDeck.bake(city.app)
  for (const crossing of transverse) city.add('Crosstown viaduct', span, crossing.s, 415)
  const walk = new Fabric()
  skywalk(walk, 0, false)
  const foot = walk.bake(city.app)
  for (const s of [309, 907, 1678, 2467, 3003, 3570, 4234, 4691, 5170, 5716, 6044, 6807]) {
    city.add('Covered footbridge', foot, s, 372)
  }
}

function flyover(y: number, angle: number, curvature: number, color: number) {
  const b = new Fabric()
  function point(x: number): Point {
    return [x, y, angle * x + curvature * x * x]
  }
  for (let u = -126; u < 126; u += 18) {
    const a = point(u),
      d = point(u + 18)
    flyoverDeck(b, a, d, color)
    if (u % 36 === 0 && u !== 0) {
      pier(b, a[0], a[2], y - 2.1, false)
      b.use(f.metal).openPole(rail, [u, y, a[2]], [u, y + 5, a[2]], 0.087, 0.087, 5)
      b.use(f.lamp).box(honey, u, y + 5, a[2], 0.54, 0.21, 0.51)
    }
  }
  return b
}

export function interchanges(city: Streetscape) {
  const lower = flyover(21.3, 0.25, 0.005, 0xffbb60).bake(city.app)
  const upper = flyover(29.2, -0.54, -0.003, 0x50c2ff).bake(city.app)
  const single = flyover(21.6, -0.33, 0.0037, 0xf56b9b).bake(city.app)
  for (let i = 0; i < finishLine / block; i++) {
    const s = i * block + block * 0.5
    if (i === 20 || i === 21 || i === 23 || i === 16) continue
    if (i % 4 === 0 || i === 3 || i === 9 || i === 11 || i === 14 || i === 18) {
      city.add('Expressway crossbeam', lower, s, 483)
      city.add('Stack interchange', upper, s, 523)
    } else if (i % 3 !== 1) {
      city.add('Flyover', single, s, 485)
    }
  }
}
