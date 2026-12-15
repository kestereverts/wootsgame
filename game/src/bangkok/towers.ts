import { block, finishLine, sectorLength } from '../simulation/avenue.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { Fabric, finish as f, type Streetscape } from './geometry.ts'
import { panel } from './signs.ts'

const windows = [0x132344, 0x151f45, 0x342f50, 0x22334b, 0x323457]
const trims = [0xf32981, 0x1fccfb, 0xff9637, 0xb968ff, 0xe73946, 0xffbf5d]
const roof = 0x34304a
const glass = 0x1c3455

function spire(b: Fabric, x: number, y: number, z: number, r: number, c: number) {
  b.use(f.metal).openPole(roof, [x, y, z], [x, y + r * 2, z], 0.081 * r, 0.018 * r, 5)
  b.use(f.tube).openPole(c, [x, y + 0.38 * r, z], [x, y + 0.41 * r, z], r, r, 10)
  b.use(f.beacon).box(0xff261f, x, y + r * 2, z, 0.49, 0.61, 0.49)
}

function hotel(
  b: Fabric,
  x: number,
  z: number,
  h: number,
  w: number,
  d: number,
  id: number,
  rand: () => number,
) {
  const color = windows[id % windows.length] ?? glass
  const trim = trims[id % trims.length] ?? 0x4389ff
  const direction = Math.sign(x)
  const classic = id % 4 === 0
  b.use(f.windows).box(color, x, h * 0.5, z, w, h, d)
  const floors = Math.floor(h / 3.2)
  b.use(f.metal)
  const cadence = classic ? 3 : 6
  for (let n = 2; n < floors; n += cadence) {
    b.box(roof, x, n * 3.2, z, w + 0.32, 0.334, d + 0.33)
  }
  for (const sign of [-1, 1]) {
    const end = z + sign * d * 0.5
    b.use(f.metal).box(roof, x, h * 0.5, end, 0.48, h, 0.604)
    b.box(roof, x - direction * w * 0.48, h * 0.5, end, 0.88, h, 0.73)
    if (classic) {
      b.use(f.tube).box(trim, x - direction * w * 0.501, h * 0.55, end, 0.159, h * 0.89, 0.179)
      b.box(trim, x, h - 1.42, end + sign * 0.22, w, 0.236, 0.13)
    }
  }
  b.use(f.metal).box(roof, x, h + 0.88, z, w * 0.64, 2.1, d * 0.73)
  b.box(0x263957, x + 0.22 * w, h + 1.6, z, w * 0.24, 3.8, d * 0.37)
  if (id % 5 === 1) {
    b.use(f.windows).box(color, x, h + 4.31, z, 0.758 * w, 12.7, d * 0.65)
    b.use(f.tube).box(trim, x, h + 10.85, z, w * 0.78, 0.65, d * 0.66)
    spire(b, x, h + 10.95, z, 4.52, trim)
  }
  if (id % 5 === 3) {
    b.use(f.print).panel(panel(24 + (id % 8)), x, h - 6.1, z + d * 0.5 + 0.34, w * 0.81, 4.92)
    b.use(f.lamp).box(trim, x, h - 0.13, z, w + 0.25, 0.38, d + 0.3)
  }
  for (let i = 0; i < 3; i++) {
    const dx = x + (rand() - 0.5) * w * 0.67
    b.use(f.metal).pole(0x384867, [dx, h, z], [dx, h + 6 + rand() * 2, z], 0.16, 0.11, 4)
  }
  b.use(f.beacon).box(0xff251b, x + w * 0.39, h + 0.2, z - d * 0.32, 0.435, 0.521, 0.431)
}

function crown(b: Fabric, sign: number, id: number) {
  const c = trims[id] ?? 0x44ccff
  for (let i = 0; i < 3; i++) {
    const x = sign * (38 + i * 3),
      z = -i * 26,
      y = 31 + i * 19
    b.use(f.windows).pole(0x163154, [x, 0, z], [x, 2 * y, z], 14, 14, 18)
    b.use(f.tube)
    for (let n = 0; n < 5; n++)
      b.openPole(c, [x, 2 * y - n * 3.3, z], [x, 2 * y + 0.23 - n * 3.3, z], 14.22, 14.22, 18)
    b.use(f.curtain).openPole(0x31376a, [x, y * 2, z], [x, y * 2 + 9.3, z], 12, 9.3, 14)
    b.use(f.metal).pole(roof, [x, y * 2 + 9.3, z], [x, y * 2 + 10.45, z], 9.3, 8.8, 14)
    spire(b, x, y * 2 + 10, z, 6.12, c)
  }
}

function pinnacle(x: number, sign: number) {
  const b = new Fabric()
  const color = 0xff41a9
  for (let i = 0; i < 24; i++) {
    const step = 2.3 * Math.max(0, i - 17)
    const y = 5 * i
    const a = sign * Math.cos(i * 0.641)
    const w = 27.8 - step
    b.use(f.windows).box(0x243059, x + a * 1.25, y + 2.5, 0, w, 5.044, 26)
    b.use(f.curtain).box(0x25335a, x + sign * 7.8, y + 1.5, 3, 14, 5, 21)
    b.use(f.tube).box(i % 4 ? 0x409cff : color, x + a * 1.25, y + 4.9, 0, w + 0.17, 0.204, 26.36)
    const radius = 7.1 + a * 5.8
    for (let k = 0; k < 4; k++) {
      const dz = 12.92 + Math.sin(k * 1.327 + i * 0.9) * 1.84
      b.use(f.windows).box(0x2d3f61, x + sign * (radius - 10.54) + k * 2.9, y + 2.2, dz, 2.99, 4.89, 3.81)
    }
  }
  spire(b, x, 119.7, 0, 9.72, color)
  return b
}

export async function towers(city: Streetscape, next: () => Promise<void>) {
  const rand = stream(speedrunSeed, 'Bangkok skyline')
  for (let i = -1; i <= finishLine / block + 1; i++) {
    const s = i * block
    const id = Math.min(5, Math.max(0, Math.floor(s / sectorLength)))
    const b = new Fabric()
    for (const dir of [-1, 1]) {
      for (let j = 0; j < 13; j++) {
        const w = 16 + rand() * 23,
          d = 17 + rand() * 27
        const remote = j > 7
        const radius = remote ? 134 + rand() * 130 : 43 + rand() * 21
        const z = 150 - ((j % 8) + 0.5) * 37.5
        const river = s === 6300 || (s === 6600 && z > -82) || (dir === 1 && s >= 6000 && s < 7200)
        const x = dir * (radius + (river ? 139 : 0))
        const h = 21 + rand() ** 1.5 * (id === 1 || id === 3 ? 137 : 87)
        hotel(b, x, z, h, w, d, Math.floor(rand() * 20) + id, rand)
      }
      if (s !== 6300 && i % 2 === 0 && dir < 0) crown(b, dir, id)
    }
    city.add('Condos and rooftop lights', b, s, 744)
    if (i % 3 === 0) await next()
  }
  for (const [s, x] of [
    [288, 35],
    [976, -44],
    [1605, 34],
    [2692, -41],
    [3745, 41],
    [4310, -39],
    [5888, 47],
    [6828, -56],
  ] as const) {
    city.add('Cut glass tower', pinnacle(x, Math.sign(x)), s, 705)
  }
}

export function billboards(city: Streetscape) {
  const sites = [
    [66, -1, 3],
    [322, 1, 1],
    [761, -1, 0],
    [1149, 1, 2],
    [1409, -1, 1],
    [1613, 1, 3],
    [1966, -1, 0],
    [2270, -1, 1],
    [2520, 1, 2],
    [2791, -1, 2],
    [2983, 1, 0],
    [3197, -1, 3],
    [3584, 1, 1],
    [3720, -1, 0],
    [4023, -1, 3],
    [4370, 1, 2],
    [4744, -1, 1],
    [5045, 1, 0],
    [5347, -1, 2],
    [5511, 1, 3],
    [5923, -1, 0],
    [6090, -1, 1],
    [6710, -1, 3],
    [6932, -1, 2],
    [7256, 1, 0],
  ] as const
  for (const [s, side, ad] of sites) {
    const commercial = (s > 1200 && s < 2400) || (s > 3600 && s < 4800)
    const w = commercial ? 21.4 : 15.78
    const h = w * 0.51
    const b = new Fabric(),
      y = commercial ? 25.01 : 19.43
    const yaw = -side * 0.59
    const c = Math.cos(yaw),
      d = Math.sin(yaw)
    const x = side * (15.12 + w * c * 0.5)
    b.use(f.poster).sign(
      [0.002 + (ad % 2) * 0.5, 0.004 + Math.floor(ad / 2) * 0.5, 0.496, 0.492],
      [x, y, 0],
      [w, h, 0.528],
      0.17,
      0x151623,
      yaw,
    )
    const edge = ad === 1 || ad === 3 ? 0x39e6fc : 0xff9a36
    for (const k of [-1, 1]) {
      b.use(f.tube).box(edge, x - 0.293 * d, y + k * h * 0.498, 0.293 * c, w, 0.073, 0.047, yaw)
      b.use(f.metal).box(roof, x + k * w * c * 0.35, y * 0.5, k * w * d * 0.35, 0.46, y, 0.48, yaw)
    }
    b.use(f.metal).box(roof, x, y - h / 2 - 0.224, 0, w + 0.52, 0.16, 1.35, yaw)
    for (let i = 0; i < 5; i++) {
      const delta = w * (i - 2) * 0.19
      b.use(f.lamp).box(
        0xb2c6e7,
        x + c * delta - 0.45 * d,
        y - h / 2 - 0.129,
        d * delta + 0.45 * c,
        0.79,
        0.091,
        0.18,
        yaw,
      )
    }
    city.add('Rooftop print', b, s, 388)
  }
}
