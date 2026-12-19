import { elevation } from '../../simulation/streets.ts'
import { Batch, type Point, shade } from '../../world/mesh.ts'
import { signCase } from '../../world/signs.ts'
import { type District, spire } from '../district.ts'
import type { Lettering } from '../lettering.ts'
import { rotonde } from './sites.ts'
import { ashlar, panel, wash } from './stone.ts'

const bays = 32
const angle = Math.PI / bays
const half = rotonde.radius * Math.sin(angle)
const radius = rotonde.radius * Math.cos(angle)
const stone = 0xcaa776
const trim = 0xead0a3
const iron = 0x293b3c
const zinc = 0x60696c
const rise = 1.77
const width = 1.836
const spring = 4.614
const cornice = 7.15

function lights(b: Batch, detail: Batch, entrance: boolean, lit: boolean) {
  const c = lit ? 0xf6b866 : 0x284451
  const l = -width,
    r = width
  const foot = entrance ? 0.02 : 0.904
  wash(b, 0x233136, c, [l, foot, -0.29], [r, foot, -0.29], [r, spring, -0.29], [l, spring, -0.29])
  const edge = (i: number, extra: number, z: number): Point => {
    const h = (Math.PI * i) / 13
    return [(width + extra) * Math.cos(h), spring + (rise + extra) * Math.sin(h), z]
  }
  for (let i = 0; i < 13; i++) {
    const a = edge(i, 0.359, 0),
      e = edge(i + 1, 0.359, 0)
    b.face(stone, a, e, [e[0], cornice, 0], [a[0], cornice, 0])
    b.face(0x967652, edge(i, 0, 0), a, e, edge(i + 1, 0, 0))
    b.face(0x947757, edge(i, 0, 0), edge(i, 0, -0.29), edge(i + 1, 0, -0.29), edge(i + 1, 0, 0))
    b.face(c, [0, spring, -0.29], edge(i, 0, -0.29), edge(i + 1, 0, -0.29))
    const z = i === 6 ? 0.147 : 0.064,
      h = i === 6 ? 0.468 : 0.356
    detail.face(
      shade(trim, 0.936 + 0.057 * Math.sin(i * 42.37)),
      edge(i + 0.024, 0, z),
      edge(i + 0.024, h, z),
      edge(i + 0.976, h, z),
      edge(i + 0.976, 0, z),
    )
    if (i % 2 === 0)
      b.face(
        iron,
        [-0.047, spring, -0.183],
        [0.047, spring, -0.183],
        edge(i + 0.569, 0, -0.183),
        edge(i + 0.431, 0, -0.183),
      )
    detail.face(
      iron,
      edge(i, -0.775, -0.185),
      edge(i + 1, -0.775, -0.185),
      edge(i + 1, -0.828, -0.185),
      edge(i, -0.828, -0.185),
    )
  }
  for (let j = -4; j <= 4; j++) {
    const x = (j * width) / 4
    const heavy = j % 2 === 0
    panel(b, iron, x, (foot + spring) / 2, -0.159, heavy ? 0.097 : 0.039, spring - foot)
    if (heavy) detail.box(0x344c49, x, (foot + spring) / 2, -0.122, 0.064, spring - foot, 0.112)
  }
  for (let row = 0; row <= 5; row++)
    panel(b, iron, 0, spring - row * 0.732, -0.137, width * 2, row % 3 ? 0.052 : 0.138)
  if (entrance) {
    for (const dir of [-1, 1]) {
      const x = dir * 0.633
      b.box(iron, x, 1.459, -0.065, 1.267, 2.92, 0.131)
      panel(b, 0x2d4551, x, 1.724, 0.009, 1.02, 2.078)
      detail.box(0xba8d54, dir * 0.163, 1.232, 0.094, 0.059, 0.527, 0.116)
    }
    b.box(iron, 0, 3.321, 0.824, 4.537, 0.164, 2.197)
    for (const s of [-1, 1])
      detail.pole(iron, [s * 2.044, 3.349, 1.758], [s * 2.044, 4.786, 0.038], 0.039, 0.039, 5)
  }
}

function bay(b: Batch, d: Batch, i: number) {
  const entrance = i === 10
  const tint = shade(stone, 0.968 + Math.cos(i * 2.84) * 0.041)
  b.box(0x9e8363, 0, -0.749, -0.218, 2 * half, 1.54, 0.663)
  if (!entrance) {
    b.box(0x95745b, 0, 0.422, -0.116, 2 * half, 0.844, 0.598)
    ashlar(d, tint, -half, half, 0.041, 0.836, 0.183, 3, 0.843)
    b.box(trim, 0, 0.893, -0.019, 2 * half, 0.154, 0.599)
  }
  for (const s of [-1, 1]) {
    b.box(tint, (s * (width + half)) / 2, spring / 2, -0.205, half - width, spring, 0.409)
    panel(
      b,
      tint,
      (s * (width + 0.359 + half)) / 2,
      (spring + cornice) / 2,
      0,
      half - width - 0.359,
      cornice - spring,
    )
    b.box(trim, (s * (width + half)) / 2, spring - 0.106, -0.058, half - width + 0.183, 0.212, 0.562)
    b.box(0xb3946e, s * (width + 0.117), 2.65, 0.057, 0.234, 3.67, 0.149)
  }
  lights(b, d, entrance, i === 8 || i === 11 || i === 14)
  b.box(tint, half, 3.613, 0.081, 0.512, 7.237, 0.596, 0, 0.905)
  b.box(trim, half, 0.519, 0.137, 0.736, 1.088, 0.788)
  b.box(0x997656, half, 6.986, 0.167, 0.673, 0.299, 0.617)
  b.box(trim, 0, 7.186, 0.148, 2 * half + 0.106, 0.274, 0.662)
  b.box(iron, 0, 7.373, 0.441, 2 * half + 0.124, 0.142, 0.154)
  if (!(i % 3)) {
    d.pole(zinc, [half - 0.177, -0.047, 0.519], [half - 0.177, 7.371, 0.519], 0.076, 0.087, 6)
    for (let j = 0; j < 4; j++) d.box(iron, half - 0.177, 0.551 + j * 2, 0.486, 0.185, 0.071, 0.255)
  }
  const top = 14.339 * Math.cos(angle) - radius
  const w = 28.678 * Math.sin(angle)
  panel(b, 0x2d4652, 0, 10.245, top, w, 1.82)
  for (let j = -2; j < 2; j++) panel(b, iron, (j * w) / 4, 10.245, top + 0.036, 0.089, 1.82)
  panel(b, zinc, 0, 10.632, top + 0.064, w, 0.087)
  d.pole(0x849292, [half, 7.454, 0.53], [w / 2, 9.519, top], 0.042, 0.04, 4)
  d.pole(0x849292, [0, 7.454, 0.53], [0, 9.519, top], 0.042, 0.04, 4)
}

export function roundhouse(city: District, signs: Lettering) {
  const { x, z } = rotonde
  const y = elevation(x, z) + 0.137
  const b = new Batch(),
    d = new Batch()
  for (let i = 0; i < bays; i++) {
    const h = (2 * i + 1) * angle
    const wall = new Batch(),
      fine = new Batch()
    bay(wall, fine, i)
    if (i === 10) {
      signCase(wall, iron, [0, 3.684, 1.816], [3.936, 0.561, 0.176], [0.143, 0.046])
      signs.sign(
        'R O T O N D E',
        x - (radius + 1.904) * Math.sin(h),
        y + 3.684,
        z + (radius + 1.904) * Math.cos(h),
        h,
        3.936,
        0.561,
        '#263a39',
      )
    }
    const a = -radius * Math.sin(h),
      c = radius * Math.cos(h)
    city.place(wall, a, 0, c, h, false, b)
    if (i < 20) city.place(fine, a, 0, c, h, true, d)
  }
  spire(b, zinc, 0, 7.329, 0, 26.55, 2.18, 14.214, bays)
  spire(b, iron, 0, 9.387, 0, 14.456, 0.195, 14.461, bays)
  spire(b, iron, 0, 11.004, 0, 14.807, 0.168, 14.771, bays)
  spire(b, 0x657879, 0, 11.172, 0, 14.847, 1.536, 6.32, bays)
  spire(b, zinc, 0, 12.708, 0, 6.32, 0.466, 1.568, bays)
  spire(b, iron, 0, 13.174, 0, 1.578, 0.421, 1.47, 16)
  spire(b, 0x6a7774, 0, 13.595, 0, 1.663, 0.572, 0.138, 16)
  city.add('Bonnevoie · railway roundhouse', b, city.light.masonry, 385)?.setPosition(x, y, z)
  city.place(d, x, y, z, 0, true)
  const mirror = new Batch()
  spire(mirror, stone, 0, -0.89, 0, 26, 8.267, 26, bays)
  spire(mirror, zinc, 0, 7.377, 0, 26.458, 3.956, 12, bays)
  city.reflect(mirror, x, y, z, 0)
}
