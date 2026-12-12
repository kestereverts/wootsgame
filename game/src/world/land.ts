import type { Application } from 'playcanvas'
import { fenceX, fenceZ, trailerX } from '../simulation/field.ts'
import { campaignSeed, stream } from '../simulation/random.ts'
import { fieldHeight } from '../simulation/relief.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, type Site, shade } from './mesh.ts'
import { groves } from './trees.ts'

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
  return terraces + hills + ridges
}

export function lane(z: number) {
  return trailerX + smooth((-z - 67) / 43) * (-8 + 13 * sin(z * 0.049) + 4 * cos(z * 0.062))
}

export function terrain(app: Application, m: Surfaces) {
  const random = stream(campaignSeed, 'meadow')
  const b = new Batch()
  function axis(n: number) {
    const edge: number[] = []
    for (let i = n; i <= 670; i += i < 185 ? 4 : 10) edge.push(i)
    return edge
      .slice()
      .reverse()
      .map((v) => -v)
      .concat(edge)
  }
  function patch(xs: number[], zs: number[]) {
    for (const [j, z] of zs.entries())
      for (const [i, x] of xs.entries()) {
        const near = abs(x) <= fenceX && abs(z) <= fenceZ
        const plot = Math.floor((x + z * 0.26) / 55) + Math.floor((z - x * 0.25) / 58) * 17
        const colour = near
          ? 0x818a4c
          : x > 50 && x < 110 && abs(z) < 55
            ? 0xc6a855
            : plot % 4 === 0
              ? 0xc29d4d
              : plot % 3 === 0
                ? 0x70863d
                : 0x8c9e54
        const a = b.point(
          [x, elevation(x, z), z],
          shade(colour, 0.93 + 0.1 * sin(0.084 * x + 0.051 * z) + 0.16 * random()),
        )
        if (!i || !j) continue
        const k = a - xs.length
        b.indices.push(k - 1, a - 1, a, k - 1, a, k)
      }
  }
  function middle(n: number) {
    return Array.from({ length: 2 * n + 1 }, (_, i) => i - n)
  }
  const xs = axis(fenceX),
    zs = axis(fenceZ)
  patch(middle(fenceX), middle(fenceZ))
  const left = xs.slice(0, xs.length / 2),
    right = xs.slice(xs.length / 2)
  const all = left.concat(
    middle(fenceX).filter((x) => x % 4 === 0 && abs(x) < fenceX),
    right,
  )
  patch(all, zs.slice(0, zs.length / 2))
  patch(all, zs.slice(zs.length / 2))
  const across = middle(fenceZ).filter((z) => (z + fenceZ) % 4 === 0)
  patch(left, across)
  patch(right, across)
  draw(app, 'Sage hills', b.mesh(app), m.ground, false)
  const path = new Batch()
  for (let j = 0; j <= 540; j++) {
    const z = -310 + j * 0.5
    for (let i = 0; i < 9; i++) {
      const dx = (i - 4) * 0.847,
        x = lane(z) + dx
      const color = [0x8c904e, 0xb18a54, 0xd7b67e, 0xc0a067, 0x9a8b51][Math.abs(i - 4)] ?? 0xba9d68
      const a = path.point([x, elevation(x, z) + 0.04, z], shade(color, 0.86 + 0.22 * random()))
      if (i && j) path.indices.push(a - 10, a - 1, a, a - 10, a, a - 9)
    }
  }
  draw(app, 'Road to town', path.mesh(app), m.ground, false)
}

export function woodland(app: Application, m: Surfaces, layer: number) {
  const random = stream(campaignSeed, 'woodland')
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
  groves(app, m, layer, poplars, oaks, groups)
}
