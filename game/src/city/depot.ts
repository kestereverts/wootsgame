import { elevation } from '../simulation/streets.ts'
import { Batch } from '../world/mesh.ts'
import { type District, spire } from './district.ts'
import { arch } from './landmarks.ts'
import type { Lettering } from './lettering.ts'

const iron = 0x20303a,
  slate = 0x393e4c,
  coping = 0xf6d8aa,
  stone = 0xc4a279,
  bronze = 0x8c6137

// The opposing lane continues through the old gate. The driver's lane ends at the depot barrier.
export function depot(city: District, signs: Lettering) {
  const b = new Batch(),
    d = new Batch(),
    angle = Math.PI * 0.5
  const ground = elevation(700, 416)
  b.box(0x463f39, 0, -0.418, -17.5, 26.67, 0.812, 38.907)
  b.box(0x6a5845, 0, 9.976, -18.31, 26.99, 0.69, 34.01)
  b.box(0x18202d, 0, 4.52, -34.86, 23, 11, 1.22)
  for (let i = 0; i < 5; i++) {
    const z = -i * 6.66
    arch(b, 0, 4.587, z, 7.77, 4.67, 1.07, 0.786, 10.692, 24)
    for (const s of [-1, 1]) {
      b.box(stone, s * 8.27, 2.3, z, 1.42, 4.65, 1.226)
      b.box(coping, s * 8.26, 4.531, z, 1.772, 0.415, 1.514)
      b.box(0x7d604a, s * 8.726, 3.588, z - 3.316, 1.006, 9.975, 6.311)
      b.box(0xffbf4b, s * 4.57, 7.884, z - 2.987, 0.403, 0.164, 1.762)
    }
  }
  b.box(0xb49571, 0, 11.879, -2.16, 24.38, 3.266, 5.287)
  b.box(0xe4c49b, 0, 13.691, -2.16, 24.9, 0.353, 5.838)
  b.box(0x8d7050, 0, 10.424, -2.16, 24.576, 0.377, 5.654)
  for (let j = 0; j < 21; j++) b.box(stone, j * 1.142 - 11.42, 14.321, 0.342, 0.728, 1.049, 0.683)
  for (const s of [-1, 1]) {
    const x = s * 11.433
    spire(b, 0xbaa07a, x, -0.885, 0, 4.792, 17.119, 4.332, 16)
    spire(b, coping, x, 16.222, 0, 4.427, 0.552, 4.738, 16)
    spire(b, stone, x, 16.746, 0, 4.705, 2.734, 4.691, 16)
    spire(b, coping, x, 19.472, 0, 4.899, 0.517, 5.111, 16)
    spire(b, slate, x, 19.978, 0, 5.267, 2.46, 3.307, 16)
    spire(b, 0x3f454e, x, 22.407, 0, 3.313, 7.156, 0.216, 16)
    spire(b, bronze, x, 29.52, 0, 0.257, 1.644, 0.039)
    for (let i = 0; i < 8; i++) {
      const h = i * Math.PI * 0.25
      const c = Math.cos(h),
        k = Math.sin(h)
      for (let j = 0; j < 3; j++) {
        const r = 4.651 - j * 0.134
        b.box(0x23272e, x - r * k, 5.135 + 4 * j, r * c, 0.465, 1.781, 0.217, h)
        b.box(coping, x - r * k, 6.111 + 4 * j, r * c, 0.939, 0.178, 0.446, h)
      }
      b.box(iron, x - 4.674 * k, 17.963, 4.674 * c, 0.794, 1.867, 0.106, h)
    }
    for (const level of [1.71, 7.524, 12.068])
      spire(b, 0xb08b69, x, level, 0, 4.932 - level * 0.026, 0.412, 4.927 - level * 0.026, 16)
    const u = s * 5.87
    spire(d, 0xf6d7a2, u, 0, 4.3, 0.779, 0.884, 0.662)
    spire(d, iron, u, 0.838, 4.3, 0.353, 1.963, 0.361)
    spire(d, 0xffab3d, u, 2.766, 4.3, 0.275, 0.242, 0.275)
    spire(d, iron, u, 2.997, 4.3, 0.29, 0.117, 0.263)
  }
  d.box(coping, 3.12, 1.048, 4.424, 5.659, 0.195, 0.213)
  for (let i = 0; i < 6; i++) d.box(0xca3d29, 0.737 + i * 0.952, 1.054, 4.542, 0.451, 0.201, 0.06)
  city.place(b, 697, ground, 416, angle)
  city.place(d, 697, ground, 416, angle, true)
  signs.sign('DÉPÔT', 696.307, ground + 12.02, 416, angle, 7.844, 1.864, '#183338')
  signs.sign('hy woot', 692.256, ground + 1.236, 421.88, angle, 1.366, 0.39, '#142028', '#ffbc56')
}

export function terminusDetails(city: District) {
  const base = elevation(609, 416)
  const b = new Batch(),
    d = new Batch()
  for (let n = -10; n <= 10; n++) {
    const x = n * 5.25
    const shoulder = Math.abs(n) > 2
    const height = shoulder ? 6.25 : 11
    b.box(0xb78a60, x, 0.425, 1.129, 5.233, 0.887, 0.653)
    for (let j = -1; j < 2; j++) {
      const u = x + j * 1.24
      b.box(j === 0 && !shoulder ? 0xf9aa54 : 0x273b4a, u, 2.684, 0.661, 1.163, 3.399, 0.143)
      b.box(0xd3be96, u, 2.307, 0.74, 1.074, 0.042, 0.062)
      d.box(0x92663d, u - 0.472, 2.026, 0.774, 0.049, 0.52, 0.039)
    }
    for (const level of [height - 0.031, height - 1.163, 4.62])
      b.box(iron, x, level, 0.769, 3.83, 0.106, 0.157)
    for (let j = 0; j < 7; j++) {
      const a = (j * Math.PI) / 6
      b.pole(
        0x5b5e5b,
        [x, height, 0.797],
        [x + 1.875 * Math.cos(a), height + Math.sin(a) * 1.779, 0.796],
        0.046,
        0.044,
        4,
      )
    }
    for (const s of [-1, 1]) {
      b.box(0xc29d6f, x + s * 2.176, height * 0.507, 0.84, 0.114, height * 0.887, 0.395)
      b.box(coping, x + s * 2.218, height + 0.036, 0.798, 0.863, 0.295, 0.865)
      b.box(0xcfaa82, x + s * 2.214, 0.602, 0.734, 0.881, 1.361, 0.917)
      if (shoulder) {
        b.box(0xdac6a0, x + s * 1.03, 11.317, 0.276, 0.079, 3.449, 0.067)
        b.box(0xdac6a0, x + s * 1.03, 11.794, 0.276, 1.352, 0.097, 0.083)
        b.box(coping, x + s * 1.03, 13.204, 0.236, 1.628, 0.221, 0.374)
      }
    }
    if (n % 2 === 0) {
      b.box(iron, x, 4.632, 5.711, 0.174, 0.339, 0.174)
      b.box(0xffb35d, x + 1.426, 4.994, 5.76, 1.46, 0.096, 0.334)
      b.pole(iron, [x, 3.614, 5.714], [x + 1.309, 5.035, 5.714], 0.061, 0.097, 5)
      b.pole(iron, [x, 3.614, 5.714], [x - 1.309, 5.035, 5.714], 0.061, 0.097, 5)
      for (let j = 0; j < 7; j++) d.box(0xcf9660, x + 0.511 * j, 4.917, 6.05, 0.053, 0.468, 0.096)
    }
  }
  for (const level of [8.748, 13.928, 14.306]) {
    if (level > 9) b.box(coping, 0, level, 0, 112.49, 0.189, 1.077)
    else for (const s of [-1, 1]) b.box(coping, s * 34.74, level, 0.234, 42.446, 0.284, 1.336)
  }
  for (let i = -1; i <= 1; i++) b.box(0xa0734b, i * 11.83, 6.219, 6.258, 0.487, 2.146, 0.227)
  // Clock and copper lantern, visible from both ends of the station.
  const tower = -36
  for (const s of [-1, 1]) {
    b.box(coping, tower + s * 5.289, 15.18, 4.672, 0.74, 30.028, 0.617)
    b.box(coping, tower + s * 5.591, 15.18, -5.911, 0.71, 29.933, 0.643)
    for (let k = -1; k <= 1; k++) {
      const u = tower + k * 2.18
      if (s < 0) b.box(0x293d44, u, 15.344, 4.587, 1.267, 2.982, 0.236)
      if (s < 0) b.box(coping, u, 17.025, 4.706, 1.887, 0.294, 0.512)
      b.box(0x293d44, tower + s * 5.643, 15.344, -0.95 + k * 2.174, 0.299, 2.982, 1.272)
      b.box(coping, tower + s * 5.826, 17.025, -0.95 + k * 2.174, 0.398, 0.294, 1.878)
    }
    const pos = tower + s * 5.61
    b.pole(0x392c2b, [pos, 24, -0.96], [pos + s * 0.398, 24, -0.96], 3.646, 3.641, 32)
    b.pole(0xffdc92, [pos + s * 0.399, 24, -0.96], [pos + s * 0.47, 24, -0.96], 3.252, 3.252, 32)
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6,
        x = pos + s * 0.524
      b.pole(
        iron,
        [x, 24 + 2.446 * Math.cos(a), -0.96 + 2.446 * Math.sin(a)],
        [x, 24 + 3.01 * Math.cos(a), -0.96 + 3.01 * Math.sin(a)],
        0.102,
        0.089,
        5,
      )
    }
    b.box(iron, pos + s * 0.566, 25.39, -0.96, 0.104, 2.797, 0.151)
    b.pole(iron, [pos + s * 0.581, 24, -0.96], [pos + s * 0.581, 22.24, -0.96 - 1.087 * s], 0.14)
  }
  b.box(0x997047, tower, 29.644, -0.96, 12.789, 0.512, 12.79)
  b.box(coping, tower, 30.164, -0.96, 13.134, 0.594, 13.134)
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI * 0.25
    b.pole(
      0x36554d,
      [tower + 8.044 * Math.cos(a), 30.39, -0.96 + 8.044 * Math.sin(a)],
      [tower + 4.223 * Math.cos(a), 37.022, -0.96 + 4.223 * Math.sin(a)],
      0.118,
      0.085,
      6,
    )
  }
  spire(b, bronze, tower, 42.981, -0.96, 0.534, 0.603, 0.236, 12)
  spire(b, 0xd39844, tower, 43.584, -0.96, 0.12, 3.275, 0.039, 6)
  b.box(0x9d6943, tower, 45.45, -0.96, 1.91, 0.158, 0.061)
  city.place(b, 609, base, 391, 0)
  city.place(d, 609, base, 391, 0, true)
}
