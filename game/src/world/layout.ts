import { fenceX, fenceZ, trailerX } from '../simulation/field.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { fieldHeight } from '../simulation/relief.ts'
import type { Site } from './mesh.ts'

export const azimuth = 0.41,
  altitude = 0.238
export const farmBuildings = [
  [-45, -88, 14, 22, 6.7, 0xd8bc99, 0x7f4733, true],
  [-63, -87, 11, 14, 7.4, 0xffe6bf, 0x474853, false],
  [61, 93, 14, 20, 6.9, 0xecd09f, 0x894930, true],
  [43, 102, 10, 14, 6.2, 0xe7d2ab, 0x454451, false],
  [-52, 94, 15, 20, 8, 0xe3c9ac, 0x954320, true],
] as const
const { sin, cos, hypot, max, abs } = Math
function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

export function elevation(x: number, z: number) {
  if (abs(x) < fenceX && abs(z) < fenceZ) return fieldHeight(x, z)
  const d = hypot(max(0, abs(x) - fenceX - 3), max(0, abs(z) - fenceZ - 3))
  const terraces =
    smooth(d / 54) *
    (7 + 4 * sin(0.037 * x - 0.024 * z) + 4 * cos(0.048 * z + 0.011 * x) + 2 * sin(0.097 * x))
  const hills =
    smooth((d - 75) / 140) *
    (21 + 9 * sin(0.025 * x + 0.015 * z) + 7 * cos(0.043 * z) + 8 * sin(0.019 * x - 0.034 * z))
  const ridges =
    smooth((d - 185) / 245) * (35 + 17 * cos(0.025 * x - 0.017 * z) + 17 * sin(0.02 * z + 0.012 * x))
  const north = smooth((-z - 108) / 80)
  const valley = smooth((x - 8) / 55) * north
  const shoulder = smooth((d - 230) / 235)
  const ridge =
    shoulder *
    (59 + 11 * sin(x * 0.023 + z * 0.016) + 7 * cos(x * 0.044 - z * 0.02) + 2.2 * sin(x * 0.091 + z * 0.084))
  const spur =
    north * 12.7 * Math.exp(-(((z + 315 + 41 * sin(0.021 * x)) / 40) ** 2)) * (0.81 + 0.23 * sin(x * 0.047))
  return (
    spur +
    terraces * (1 - 0.48 * valley) +
    hills * (1 - 0.47 * north) +
    ridges * (1 - 0.82 * north) +
    north * ridge
  )
}

export function lane(z: number) {
  return trailerX + smooth((-z - 67) / 43) * (-8 + 13 * sin(z * 0.049) + 4 * cos(z * 0.062))
}

export function planting() {
  const random = stream(speedrunSeed, 'woodland')
  const poplars: Site[] = [],
    oaks: Site[] = []
  function tree(list: Site[], x: number, z: number, size: number) {
    list.push([x, elevation(x, z) - 0.06, z, size, size * (0.85 + 0.22 * random()), random() * 6.28])
  }
  for (const z of [-75, -65, -52, -39, -24, -8, 6, 25, 48, 68]) {
    tree(poplars, 48 + random() * 3, z, 1.08 + random() * 0.55)
    if (z < -23) tree(poplars, lane(z - 46) - 5, z - 46, 1.27)
  }
  for (let i = 0; i < 70; i++) {
    const x = random() * 176 - 88,
      z = (random() < 0.5 ? -1 : 1) * (86 + random() * 28)
    if (z < 0 && (Math.abs(x - lane(z)) < 9 || (x < 21 && x > -76))) continue
    if (z > 0 && (Math.abs(x - 50) < 23 || Math.abs(x + 50) < 20)) continue
    tree(oaks, x, z, 0.59 + random() * 0.87)
  }
  for (let i = 0; i < 21; i++) tree(oaks, -52 - random() * 15, i * 7 - 72, 0.81 + random() * 0.98)
  for (let i = 0; i < 30; i++) {
    const x = -86 + random() * 190,
      z = -93 - random() * 64
    if (Math.abs(x - lane(z)) < 9 || Math.abs(x + 8) < 7) continue
    tree(oaks, x, z, 0.64 + random() * 0.81)
  }
  for (const x of [-84, -69, -53, -23, -17, 2, 11, 26, 38, 77]) {
    tree(oaks, x, -83 + random() * 12, 0.58 + random() * 0.5)
  }
  for (const [x, z, size] of [
    [48, -56, 1.05],
    [52, -35, 1.45],
    [49, -18, 1.25],
    [51, 31, 1.23],
    [-22, -103, 1.08],
    [-28, -101, 1.41],
  ] as const)
    tree(poplars, x, z, size)
  for (let i = 0; i < 38; i++) tree(oaks, -43 + random() * 54, -151 + random() * 14, 0.85 + random() * 0.72)
  const groups = new Map<string, Site[]>()
  for (let i = 0; i < 6500; i++) {
    const x = random() * 880 - 440,
      z = random() * 880 - 440
    if (
      hypot(x, z) > 430 ||
      (abs(x) < 118 && abs(z) < 175) ||
      abs(x - lane(z)) < 6 ||
      sin(0.043 * x + 0.023 * z) + cos(0.046 * z) < -0.55
    )
      continue
    const key = `${Math.floor(x / 142)},${Math.floor(z / 142)}`
    let group = groups.get(key)
    if (!group) {
      group = []
      groups.set(key, group)
    }
    tree(group, x, z, 0.83 + random() * 0.91)
  }
  const skyline: Site[] = []
  for (let i = 0; i < 1950; i++) {
    const x = random() * 920 - 460
    const z = i < 1100 ? -514 - random() * 95 : -308 - 41 * sin(x * 0.021) - random() * 27
    tree(skyline, x, z, 0.49 + 0.57 * random())
  }
  groups.set('Ridge', skyline)
  return { poplars, oaks, groups }
}
