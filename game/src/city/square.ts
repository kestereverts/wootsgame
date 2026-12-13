import { campaignSeed, stream } from '../simulation/random.ts'
import { boulevard, elevation, offset, pointAt, roadDistance, roadLength } from '../simulation/streets.ts'
import { Batch, shade } from '../world/mesh.ts'
import { type District, spire } from './district.ts'
import { arch } from './landmarks.ts'
import type { Lettering } from './lettering.ts'

const iron = 0x304647,
  cap = 0xf5dfb6,
  limestone = 0xceae8d,
  glass = 0x294350

function palmHouse(city: District, signs: Lettering) {
  const b = new Batch(),
    d = new Batch(),
    y = elevation(6, -361)
  b.box(0xd5b890, 0, 5.483, -7, 44, 11.31, 14)
  b.box(0x484755, 0, 12.393, -7, 44.34, 2.911, 14.55, 0, 0.679)
  for (let i = 0; i < 5; i++) {
    const r = 6.486 - i * 0.638
    spire(b, shade(0x488075, 0.94 + i * 0.038), 0, 11.34 + i * 1.042, -2.16, r, 1.055, r - 0.595, 16)
  }
  spire(b, iron, 0, 16.56, -2.16, 3.396, 0.371, 3.407, 16)
  spire(b, 0x457a72, 0, 16.921, -2.16, 3.382, 2.216, 0.094, 16)
  spire(b, 0xb58843, 0, 19.103, -2.16, 0.172, 1.962, 0.033)
  for (let j = -5; j <= 5; j++) {
    const x = j * 3.823
    b.box(glass, x, 4.145, 0.073, 3.221, 7.898, 0.162)
    b.box(iron, x, 8.35, 0.055, 2.221, 1.87, 0.134)
    arch(b, x, 8.08, 0.352, 1.546, 1.626, 0.619, 0.292, 10.177, 10)
    for (const s of [-1, 1]) {
      const u = x + s * 1.738
      b.box(limestone, u, 4.146, 0.422, 0.346, 8.424, 0.842)
      b.box(cap, u, 8.12, 0.522, 0.589, 0.267, 1.114)
      b.box(cap, u, 0.537, 0.598, 0.587, 1.213, 1.127)
      b.box(iron, x + s * 0.544, 4.188, 0.264, 0.063, 7.818, 0.153)
    }
    for (const h of [2.774, 5.587, 8.009]) b.box(iron, x, h, 0.279, 3.285, 0.087, 0.134)
    for (let k = 0; k < 8; k++) d.box(0x776551, x, 1.107 + k * 1.076, 0.234, 3.253, 0.034, 0.114)
  }
  b.box(cap, 0, 10.495, 0.216, 44.351, 0.358, 0.982)
  b.box(0x826341, 0, 10.801, 0.237, 44.487, 0.116, 1.046)
  b.box(cap, 0, 11.052, 0.286, 44.561, 0.216, 1.108)
  b.box(iron, 0, 3.587, 1.711, 13.773, 0.281, 3.431)
  b.box(0x284747, 0, 4.381, 3.212, 13.766, 1.396, 0.194)
  for (const x of [-6.514, -2.97, 2.97, 6.514]) {
    spire(d, 0x343e3b, x, 0, 3.117, 0.102, 3.6, 0.096)
    spire(d, 0xe6b373, x, 3.298, 3.117, 0.137, 0.246, 0.264)
  }
  for (let i = 0; i < 4; i++)
    b.box(limestone, 0, -0.041 + i * 0.097, 4.12 - i * 0.391, 15.224 - i * 0.39, 0.117, 0.834)
  city.place(b, 9, y, -361, 0)
  city.place(d, 9, y, -361, 0, true)
  signs.sign('L’ O R A N G E R I E', 9, y + 4.398, -357.662, 0, 12.936, 1.264, '#284747')
}

export function cathedralSquare(city: District, signs: Lettering) {
  palmHouse(city, signs)
  const rng = stream(campaignSeed, 'Cathédrale')
  const b = city.lot(53, -341)
  b.box(0xb7a088, 8, 11.496, -358, 50, 1.16, 17.432)
  b.box(0x8e785b, 66.8, 11.475, -340, 33.48, 1.136, 43)
  b.box(0xbda387, 46, 11.449, -355.9, 39.46, 1.203, 20.47)
  for (let j = 0; j < 20; j++) {
    const x = -13.416 + j * 2.186
    b.box(0x896647, x, 12.081, -354.25, 0.069, 0.011, 9.7)
    if (j % 2 === 0) {
      b.box(iron, x, 12.557, -350.161, 0.163, 0.94, 0.171)
      b.box(cap, x, 13.063, -350.161, 0.19, 0.075, 0.195)
    }
  }
  for (const x of [-10.781, 29.24, 57.874, 80.145]) {
    const z = x < 32 ? -353.908 : -333.55
    spire(b, 0x9d764f, x, 12.06, z, 0.889, 0.401, 0.71)
    spire(b, cap, x, 12.461, z, 0.517, 2.101, 0.289)
    spire(b, iron, x, 14.556, z, 0.186, 2.432, 0.091)
    for (let i = -1; i <= 1; i++) {
      const h = i ? 16.386 : 17.088
      const u = x + 0.642 * i
      b.pole(iron, [x, 15.344, z], [u, h, z], 0.085, 0.106)
      spire(b, 0xffbb60, u, h, z, 0.252, 0.562, 0.33)
      spire(b, iron, u, h + 0.557, z, 0.392, 0.216, 0.067)
    }
  }
  for (let i = 0; i < 17; i++) {
    const z = -357 + i * 3.506
    b.box(limestone, 63.214, 12.226, z, 1.47, 1.027, 3.513)
    b.box(cap, 63.173, 12.794, z, 1.726, 0.183, 3.539)
    b.box(0xb38a5c, 62.961, 13.218, z, 0.678, 1.187, 0.731)
    b.box(cap, 62.98, 13.897, z, 0.806, 0.214, 0.867)
    if (i < 11 || i > 13)
      for (let k = 1; k < 11; k++) b.box(iron, 62.716, 13.249, z + 0.315 * k, 0.052, 0.749, 0.041)
  }
  for (let j = 0; j < 20; j++) {
    const x = -7.312 + j * 1.561,
      z = -353.547
    if (x > 1.17 && x < 17.31) continue
    b.box(0x825c43, x, 12.331, z, 1.55, 0.517, 1.023)
    b.box(shade(0x456832, 0.9 + rng() * 0.382), x, 12.894, z, 1.477, 1.336, 1.191, 0.12, 0.716)
  }
  const isle = city.lot(11, -315)
  const court = city.lot(23, -302, true)
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      x = 9.18 + 11.76 * Math.cos(a),
      z = -312.119 + 8.22 * Math.sin(a)
    isle.box(0x708338, x, 12.168, z, 6.21, 1.141, 1.202, a + Math.PI * 0.5, 0.819)
    for (let i = 0; i < 8; i++) {
      const u = x + Math.sin(a) * (0.76 * i - 2.67),
        v = z - Math.cos(a) * (0.76 * i - 2.67)
      court.box(0xb54636, u, 12.873, v, 0.244, 0.319, 0.34, rng(), 0.63)
    }
  }
  spire(isle, 0xb49b77, 9.18, 11.204, -312.119, 12.2, 0.835, 12.14, 24)
  spire(isle, 0xcac1ab, 9.18, 12.013, -312.119, 5.113, 0.489, 4.946, 16)
  spire(isle, 0x376168, 9.18, 12.49, -312.119, 4.677, 0.137, 4.677, 16)
  spire(isle, limestone, 9.18, 12.57, -312.119, 1.291, 3.728, 0.64, 10)
  spire(isle, 0x3f7868, 9.18, 16.283, -312.119, 2.4, 2.047, 0.212, 10)
  // Close the exposed edges of the two sloping streets, leaving access to the side courts.
  for (let s = 5; s < roadLength(boulevard) - 19; s += 2.835) {
    const p = pointAt(boulevard, s)
    if ((p.z > -305 && p.z < -232 && p.x < 0) || (p.z < -335 && p.x > -18 && p.x < 23)) continue
    const side = p.z < -317 || p.x > 0 ? 1 : -1
    const a = offset(p, side * 10.476)
    if (roadDistance(a.x, a.z) < 10.255) continue
    const wall = city.lot(a.x, a.z)
    const y = elevation(a.x, a.z)
    wall.box(0x967555, a.x, y - 0.216, a.z, 0.574, 1.666, 3.506, p.h)
    wall.box(0xdcc299, a.x, y + 0.622, a.z, 0.661, 0.174, 3.627, p.h)
    if (s % 11.34 < 3) {
      wall.box(0xb4926e, a.x, y + 0.587, a.z, 0.747, 0.851, 0.793, p.h)
      wall.box(cap, a.x, y + 1.054, a.z, 0.869, 0.123, 0.864, p.h)
    }
  }
}
