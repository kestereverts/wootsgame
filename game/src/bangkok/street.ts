import {
  block,
  finishLine,
  halfMedian,
  junctionHalf,
  kerb,
  railways,
  sectorLength,
} from '../simulation/avenue.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { Fabric, finish as f, instance, type Streetscape } from './geometry.ts'
import { planting } from './planting.ts'
import { panel } from './signs.ts'
import type { StreetKit } from './street-kit.ts'

const cement = 0x9ca5af,
  tar = 0x202534,
  steel = 0x4a5061
const ivory = 0xf5ebd7,
  red = 0xc33134
const span = block - 2 * junctionHalf

function median(kit: StreetKit) {
  const b = new Fabric()
  const random = stream(speedrunSeed, 'median garden')
  const border = stream(speedrunSeed, 'at the kerb')
  b.use(f.cement).box(cement, 0, 0.194, 0, 2 * halfMedian, 0.388, span, 0, 0.94)
  b.use(f.cement).box(0x2d2822, 0, 0.389, 0, 3.13, 0.026, span - 0.34)
  for (const s of [-1, 1]) {
    for (let i = 0; i < span; i++) {
      const z = i - span / 2 + 0.5
      b.kerbBlock(i % 4 < 2 ? tar : ivory, s * 1.61, z, true, !i ? -1 : i === span - 1 ? 1 : 0)
      if (i % 8 === 0) {
        b.use(f.metal).box(0x282630, s * 1.675, 0.274, z, 0.05, 0.106, 0.23)
        b.use(f.tube).box(0xff9f23, s * 1.697, 0.281, z, 0.026, 0.057, 0.168)
      }
    }
    const z = s * (span / 2 - 0.48)
    b.use(f.metal).box(steel, 0, 1.22, z, 0.112, 1.84, 0.113)
    b.use(f.matte).box(tar, 0, 1.069, z, 1.25, 1.1, 0.15)
    for (let j = 0; j < 3; j++) {
      const y = 0.537 + j * 0.34
      for (const dx of [-1, 1]) {
        const v = z + s * 0.083
        b.use(f.tube).face(
          0xf6a01b,
          [0, y + 0.34, v],
          [dx * 0.61, y + 0.04, v],
          [dx * 0.61, y + 0.19, v],
          [0, y + 0.49, v],
        )
      }
    }
    b.use(f.lamp).box(0xff7229, 0, 2.12, z, 0.23, 0.21, 0.23)
  }
  b.use(f.matte)
  // Leave the skytrain plinths and access gaps bare.
  for (let z = -112.7; z < 113; z += 0.575) {
    if (Math.abs(z - 30 * Math.round(z / 30)) < 1.93) continue
    planting(b, kit, z, random)
    for (const side of [-1, 1]) {
      if (border() < 0.339)
        kit.edging(b, side * (1.17 + 0.114 * border()), 0.402, z, border() * 1.25, 1, 0.71 + border() * 0.71)
    }
  }
  return b
}

function medianCaster() {
  const b = new Fabric()
  b.use(f.cement).box(cement, 0, 0.194, 0, 2 * halfMedian, 0.388, span, 0, 0.94)
  for (const s of [-1, 1]) {
    const z = s * (span / 2 - 0.48)
    b.use(f.matte).box(tar, 0, 1.069, z, 1.25, 1.1, 0.15)
  }
  return b
}

function pavements(river: boolean, distant: boolean) {
  const b = new Fabric()
  const length = river ? 300 : 260
  for (const s of [-1, 1]) {
    b.use(f.tile).box(0x778698, s * (kerb + 3.03), 0.067, 0, 6.06, 0.233, length)
    for (let i = 0; i < length; i++) {
      const z = i - length / 2 + 0.5
      b.kerbBlock(
        i % 2 ? red : ivory,
        s * (kerb + 0.075),
        z,
        false,
        !i ? -1 : i === length - 1 ? 1 : 0,
        distant,
      )
    }
    if (!river) {
      for (const across of [-1, 1]) {
        b.use(f.tile).box(0x58728a, 32 * s, 0.073, across * 132, 39, 0.152, 4)
        b.use(f.metal)
        b.box(steel, s * 12.69, 0.75, across * 129, 0.109, 1.5, 1.57)
        for (let i = 0; i < 7; i++)
          b.box(steel, s * 12.647, 0.68, across * (128.2 - i * 0.95), 0.067, 1.04, 0.082)
        b.box(0x597884, s * 12.647, 1.19, across * 125.63, 0.068, 0.071, 7.36)
        b.use(f.tube).box(0xffcf56, s * 12.68, 1.44, across * 129, 0.145, 0.12, 1.24)
      }
    }
  }
  return b
}

function directions(b: Fabric, id: number, z: number) {
  b.use(f.metal)
  for (const sign of [-1, 1]) {
    const x = sign * 12.68
    b.pole(steel, [x, 0.19, z], [x, 8.34, z], 0.147, 0.119, 8)
    b.pole(steel, [x, 4.96, z], [x - sign * 2, 7.15, z], 0.097)
  }
  for (let j = 0; j < 2; j++) b.box(steel, 0, 7.21 + j * 0.94, z, 25.39, 0.13, 0.166)
  for (let i = -12; i < 12; i++)
    b.pole(steel, [i, 7.21 + (i % 2 ? 0.94 : 0), z], [i + 1, 7.21 + (i % 2 ? 0 : 0.94), z], 0.056, 0.056, 4)
  for (const sign of [-1, 1]) {
    const x = sign * 7.61
    b.use(f.roadSign).sign(panel(sign === -1 ? id : 23), [x, 7.34, z + 0.23], [7.85, 1.99, 0.204], 0.075, tar)
    for (const k of [-2, 2]) {
      b.use(f.metal).box(steel, x + k, 6.23, z + 0.79, 0.082, 0.08, 1.34)
      b.use(f.lamp).box(0xbbf4ff, x + k, 6.29, z + 1.41, 0.84, 0.062, 0.151)
    }
  }
}

function intersection(b: Fabric, random: () => number) {
  for (const side of [-1, 1]) {
    const x = side * 12.84
    const z = side * 22.3
    b.use(f.metal)
    b.pole(0x565467, [x, 0.1, z], [x, 6.49, z], 0.134, 0.099)
    b.box(steel, side * 9.39, 6.33, z, 7.11, 0.107, 0.166)
    b.pole(steel, [x, 5.08, z], [x - side * 2.08, 6.31, z], 0.054)
    for (let j = 0; j < 2; j++) {
      const a = side * (6.38 + j * 4.44)
      b.use(f.matte).box(tar, a, 5.87, z, 1.66, 0.606, 0.329)
      for (let k = 0; k < 3; k++) {
        const u = a + (k - 1) * 0.505
        b.use(f.metal).pole(tar, [u, 5.87, z], [u, 5.87, z + 0.32], 0.226, 0.226, 10)
        b.use(k === 2 ? f.lamp : f.matte).pole(
          k === 2 ? 0x1af890 : 0x171618,
          [u, 5.87, z + 0.321],
          [u, 5.87, z + 0.336],
          0.16,
          0.16,
          12,
        )
      }
    }
    b.use(f.matte)
    for (let j = 0; j < 4; j++) {
      const u = side * (18.61 + j * 6.42),
        v = side * 6.84
      b.box(0x414653, u, 0.67, v, 4.51, 0.91, 1.87)
      b.use(f.glass).box(0x15222e, u, 1.16, v, 2.48, 0.67, 1.7)
      for (const dz of [-0.61, 0.61]) {
        b.use(f.lamp).box(0xffdfb8, u - side * 2.27, 0.757, v + dz, 0.088, 0.173, 0.492)
        b.use(f.matte).pole(tar, [u + dz * 2, 0.294, v], [u + dz * 2, 0.294, v - side * 0.97], 0.32, 0.32, 10)
      }
    }
    // The cross-street leads start and finish on the lower racks.
    for (let i = 0; i < 8; i++) {
      const dz = 30 * side + (i - 3.5) * 0.024
      const y = 6.625 + i * 0.008
      b.use(f.wire).cable(
        0x171924,
        [-12.68, y, dz],
        [12.68, y, dz],
        0.014 + random() * 0.014,
        0.35 + random() * 0.79,
        13,
      )
    }
  }
}

export function streets(city: Streetscape, beam: number, garden: Streetscape['surface'], kit: StreetKit) {
  const paving = (river: boolean) => ({
    near: pavements(river, false).bake(city.app),
    far: pavements(river, true).bake(city.app),
    reach: 168,
  })
  const centre = { ...median(kit).distanceMeshes(city.app, 145, 0.101), surface: garden },
    centreShadow = medianCaster().bake(city.app),
    walk = paving(false),
    river = paving(true)
  const crossing = new Fabric()
  intersection(crossing, stream(speedrunSeed, 'soi'))
  const intersectionMesh = crossing.bake(city.app)
  const trains = railways()
  for (let i = -1; i <= finishLine / block + 1; i++) {
    const s = i * block
    const overRiver = s === 6300
    if (!overRiver && s !== 6600) {
      const strip = city.add('Median', centre, s, 416)
      instance(strip, 'Median · shadow', centreShadow, city.surface, beam)
    }
    city.add('Kerb and footpath', overRiver ? river : walk, s, 415, 0, s === 6600 ? 10 : 0)
    const junction = s + block / 2
    if (overRiver || trains.some((t) => t.s === junction)) continue
    city.add('Soi junction', intersectionMesh, junction, 322)
    const gantry = new Fabric()
    directions(gantry, 16 + Math.min(5, Math.max(0, Math.floor(junction / sectorLength))), 0)
    city.add('Overhead signs', gantry, junction - 49, 339)
  }
}
