import { campaignSeed, stream } from '../simulation/random.ts'
import { elevation } from '../simulation/streets.ts'
import { Batch, draw, only, type Site, shade } from '../world/mesh.ts'
import { tree } from '../world/trees.ts'
import { type District, spire } from './district.ts'
import type { Lettering } from './lettering.ts'

const copper = 0x37746a,
  zinc = 0x34565c,
  iron = 0x283733,
  sandstone = 0xd9bf99,
  cap = 0xf3dbba

function bandstand(city: District, x: number, z: number) {
  const b = new Batch(),
    d = new Batch(),
    y = elevation(x, z)
  for (let i = 0; i < 5; i++) {
    const r = 6.12 - i * 0.269
    spire(b, i % 2 ? 0xa38b6d : sandstone, 0, -0.38 + i * 0.252, 0, r, 0.269, r, 12)
  }
  spire(b, 0x885735, 0, 0.849, 0, 4.906, 0.103, 4.94, 12)
  spire(b, iron, 0, 5.63, 0, 5.846, 0.181, 5.84, 12)
  spire(b, copper, 0, 5.81, 0, 6.178, 1.63, 2.38, 12)
  spire(b, zinc, 0, 7.44, 0, 2.395, 1.03, 1.47, 12)
  spire(b, copper, 0, 8.47, 0, 1.493, 0.49, 0.59, 12)
  spire(b, 0xbd8b42, 0, 8.97, 0, 0.21, 1.66, 0.018, 8)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      c = Math.cos(a),
      s = Math.sin(a)
    const u = c * 4.706,
      v = s * 4.706
    spire(b, zinc, u, 0.9, v, 0.246, 0.467, 0.18)
    spire(b, iron, u, 1.35, v, 0.118, 4.32, 0.091)
    spire(b, 0xffcb70, u, 4.791, v, 0.142, 0.089, 0.148)
    spire(b, copper, u, 5.39, v, 0.119, 0.243, 0.318)
    d.pole(zinc, [c * 6.166, 5.84, s * 6.166], [c * 2.35, 7.476, s * 2.35], 0.047, 0.063, 5)
    for (const k of [-1, 1]) {
      const j = a + (k * Math.PI) / 6
      b.pole(
        iron,
        [u, 4.79, v],
        [u * 0.61 + Math.cos(j) * 1.84, 5.615, v * 0.61 + Math.sin(j) * 1.84],
        0.069,
        0.041,
        5,
      )
    }
    if (i === 11 || i === 0) continue
    const dx = 4.706 * Math.cos(a + Math.PI / 6) - u,
      dz = 4.706 * Math.sin(a + Math.PI / 6) - v
    for (const h of [1.046, 1.928]) b.pole(iron, [u, h, v], [u + dx, h, v + dz], 0.048, 0.048, 5)
    for (let k = 1; k < 11; k++) d.box(iron, u + (dx * k) / 11, 1.474, v + (dz * k) / 11, 0.037, 0.92, 0.037)
  }
  const floor = city.lot(x, z, true)
  for (let i = 0; i < 8; i++) {
    const h = (i * Math.PI) / 4
    floor.pole(
      0xdbc677,
      [x + Math.cos(h) * 3.49, y + 5.545, z + Math.sin(h) * 3.49],
      [x + Math.cos(h) * 3.49, y + 4.91, z + Math.sin(h) * 3.49],
      0.018,
    )
    spire(floor, 0xffbe66, x + Math.cos(h) * 3.49, y + 4.642, z + Math.sin(h) * 3.49, 0.129, 0.312, 0.202)
  }
  city.place(b, x, y, z, Math.PI / 12)
  city.place(d, x, y, z, Math.PI / 12, true)
}

function fountain(city: District, x: number, z: number, r: number) {
  const b = city.lot(x, z)
  const y = elevation(x, z)
  spire(b, 0xaa876a, x, y - 0.25, z, r + 0.23, 0.46, r, 24)
  spire(b, 0xe7d2ab, x, y + 0.21, z, r, 0.118, r + 0.096, 24)
  spire(b, 0x438791, x, y + 0.33, z, r - 0.27, 0.06, r - 0.27, 24)
  for (const i of [0, 1]) {
    const h = i * 1.49
    spire(b, 0xb29571, x, y + 0.361 + h, z, 0.53, 1.186, 0.22)
    spire(b, cap, x, y + 1.54 + h, z, 0.36, 0.33, 1.56 - i * 0.73, 18)
    spire(b, 0x5a9392, x, y + 1.87 + h, z, 1.42 - i * 0.71, 0.05, 1.42 - i * 0.71, 18)
  }
  spire(b, copper, x, y + 3.365, z, 0.159, 0.64, 0.029)
  const water = city.lot(x, z, true)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    const c = Math.cos(a),
      s = Math.sin(a)
    for (let j = 0; j < 5; j++) {
      const k = j / 5,
        l = (j + 1) / 5
      water.pole(
        0xbde2d7,
        [x + (1.42 + 0.669 * k) * c, y + 1.91 - k * k * 1.55, z + (1.42 + 0.669 * k) * s],
        [x + (1.42 + 0.669 * l) * c, y + 1.91 - l * l * 1.55, z + (1.42 + 0.669 * l) * s],
        0.014,
        0.025,
        4,
      )
    }
  }
}

function monument(city: District, signs: Lettering) {
  const x = -27,
    z = -203.5,
    y = elevation(x, z)
  const b = city.lot(x, z)
  spire(b, 0xbfa689, x, y - 0.624, z, 5.438, 0.749, 5.392, 12)
  for (let i = 0; i < 4; i++)
    b.box(
      i % 2 ? 0xd4c09a : 0xc2a276,
      x,
      y + 0.123 + i * 0.211,
      z,
      5.64 - i * 0.62,
      0.213,
      5.64 - i * 0.62,
      0.732,
    )
  b.box(0x998266, x, y + 1.822, z, 3.01, 2.312, 3.01, 0.732, 0.92)
  b.box(sandstone, x, y + 2.92, z, 3.252, 0.31, 3.252, 0.732)
  b.box(0xead6b2, x, y + 8.84, z, 1.904, 11.67, 1.904, 0.732, 0.59)
  b.box(cap, x, y + 14.76, z, 1.43, 0.246, 1.43, 0.732)
  const gold = 0xefbc55
  spire(b, gold, x, y + 14.88, z, 0.734, 2.12, 0.316)
  spire(b, gold, x, y + 17, z, 0.277, 0.674, 0.448)
  spire(b, gold, x, y + 17.674, z, 0.197, 0.49, 0.269)
  for (const side of [-1, 1]) {
    b.pole(gold, [x + side * 0.231, y + 17.44, z], [x + side * 0.612, y + 18.469, z + 0.144], 0.143, 0.085, 6)
  }
  for (let i = 0; i < 12; i++) {
    const u = (i * Math.PI) / 6,
      v = ((i + 1) * Math.PI) / 6
    b.pole(
      gold,
      [x + 0.63 * Math.cos(u), y + 18.847 + 0.6 * Math.sin(u), z + 0.144],
      [x + 0.63 * Math.cos(v), y + 18.847 + 0.6 * Math.sin(v), z + 0.144],
      0.061,
      0.067,
      5,
    )
  }
  signs.sign('LËTZEBUERG', x - 1.024, y + 1.911, z + 1.13, 0.732, 1.841, 0.479, '#39322b', '#f2d394')
}

export function gardens(city: District, signs: Lettering) {
  const rng = stream(campaignSeed, 'Jardin de la Liberté')
  monument(city, signs)
  bandstand(city, 505, -71)
  fountain(city, 507, -105, 4.34)
  const fenceX = 521.913
  const b = new Batch()
  for (let n = 0; n < 65; n++) {
    const z = -186 + n * 3.35,
      h = elevation(fenceX, z)
    const gap = Math.min(Math.abs(z + 71), Math.abs(z + 105), Math.abs(z + 3))
    if (gap < 3.41) continue
    const pier = gap < 7.11
    const k = pier ? 0.713 : 0.353
    const height = pier ? 2.176 : 1.425
    b.box(0x9b7e5d, fenceX, h + height * 0.5 - 0.129, z, k, height + 0.817, k)
    b.box(cap, fenceX, h + height + 0.364, z, k + 0.169, 0.182, k + 0.169)
    if (pier) {
      spire(b, iron, fenceX, h + height + 0.451, z, 0.112, 0.419, 0.072)
      spire(b, 0xffb654, fenceX, h + height + 0.87, z, 0.241, 0.414, 0.328)
      spire(b, iron, fenceX, h + height + 1.282, z, 0.38, 0.26, 0.061)
    }
    if (gap < 6.7 && (z < -105 || (z < -71 && z > -83) || (z < -3 && z > -14))) continue
    const next = elevation(fenceX, z + 3.35)
    b.box(0xb39877, fenceX, (h + next) * 0.5 - 0.336, z + 1.675, 0.31, 1.45, 3.354)
    for (const y of [0.496, 1.51])
      b.pole(iron, [fenceX, h + y, z], [fenceX, next + y, z + 3.35], 0.042, 0.042, 4)
    const close = city.lot(fenceX, z, true)
    for (let i = 1; i < 13; i++) {
      const u = i / 13
      close.box(iron, fenceX, h + 1.036 + u * (next - h), z + u * 3.35, 0.032, 1.202, 0.034)
    }
  }
  for (const z of [-71, -105, -3]) {
    const y = elevation(505, z)
    b.box(0xb79770, 506, y - 0.54, z, 35, 0.934, 5.38)
    for (const side of [-1, 1]) b.box(cap, 506, y - 0.46, z + side * 2.64, 35, 0.93, 0.205)
  }
  for (let i = 0; i < 5; i++) {
    const x = 492 + i * 4.587
    b.box(0x917d69, x, -1.44, -87.5, 0.189, 1, 39)
  }
  spire(b, 0xb99773, 505, -1.71, -71, 9.273, 0.6, 9.37, 24)
  spire(b, 0xc0ad8e, 507, -1.71, -105, 8.95, 0.6, 9.26, 24)
  city.add('Jardin de la Liberté · gates', b, city.light.masonry, 306, true)
  const trees: Site[] = []
  const bushes = city.lot(510, -93)
  for (let i = 0; i < 26; i++) {
    const z = -186 + i * 8.46
    if (Math.min(Math.abs(z + 105), Math.abs(z + 71), Math.abs(z + 3)) > 4)
      trees.push([515.344, elevation(515, z) - 0.23, z, 1.16, 1.12 + rng() * 0.37, 0.85 * i])
    trees.push([485, elevation(485, z) - 0.32, z + 3.22, 1.52, 1.5 + rng() * 0.48, i])
    for (let j = 0; j < 6; j++) {
      const u = z + j * 1.46
      if (Math.min(Math.abs(u + 105), Math.abs(u + 71), Math.abs(u + 3)) < 3.2) continue
      const y = elevation(519, u)
      bushes.box(
        shade(0x506923, 0.79 + 0.49 * rng()),
        519,
        y + 0.09,
        u,
        2.77,
        1.58 + 0.41 * rng(),
        2.84,
        rng() * 0.61,
        0.66,
      )
      const d = city.lot(519, u, true)
      for (let j = 0; j < 4; j++)
        d.box(
          rng() < 0.47 ? 0xdc4235 : 0xf1ad77,
          519.76 + rng() * 0.41,
          y + 0.79 + 0.21 * rng(),
          u + 0.53 * rng(),
          0.184,
          0.196,
          0.269,
          1.64 * rng(),
          0.67,
        )
    }
  }
  const poplar = tree(true, false)
  only(
    draw(city.app, 'Allée · foliage', poplar.crown(city.app), city.light.foliage, true, trees),
    city.detail,
  )
  only(
    draw(
      city.app,
      'Allée · trunks',
      poplar.wood.mesh(city.app, false, poplar.bark),
      city.light.bark,
      true,
      trees,
    ),
    city.detail,
  )
}
