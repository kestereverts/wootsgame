import { speedrunSeed, stream } from '../simulation/random.ts'
import { bridgeEnd, bridgeStart, bridgeZ, elevation } from '../simulation/streets.ts'
import { Batch, type Point, shade } from '../world/mesh.ts'
import { roof } from './blocks.ts'
import { type District, spire } from './district.ts'
import type { Lettering } from './lettering.ts'

const stone = 0xd6b489,
  cream = 0xffdeb0,
  shadow = 0x9d795a,
  slate = 0x3c4656,
  iron = 0x293342,
  glass = 0x203342

export function arch(
  b: Batch,
  x: number,
  spring: number,
  z: number,
  r: number,
  rise: number,
  depth: number,
  thickness: number,
  top: number,
  n: number,
) {
  const center = (i: number, outer: number, side: number): Point => [
    x + (r + outer) * Math.cos((i * Math.PI) / n),
    spring + (rise + outer) * Math.sin((i * Math.PI) / n),
    z + side * depth * 0.5,
  ]
  for (let j = 0; j < n; j++) {
    const color = shade(stone, 0.84 + 0.18 * Math.cos(8 * j))
    b.face(shadow, center(j, 0, 1), center(j + 1, 0, 1), center(j + 1, 0, -1), center(j, 0, -1))
    for (const s of [-1, 1]) {
      const a = center(j, thickness, s),
        c = center(j + 1, thickness, s)
      b.face(color, center(j, 0, s), center(j + 1, 0, s), c, a)
      if (top > spring + rise + thickness - 0.001)
        b.face(0xc29d7c, a, c, [c[0], top, c[2]], [a[0], top, a[2]])
      else {
        const d = center(j, thickness - 1.09, s),
          e = center(j + 1, thickness - 1.09, s)
        d[2] += 0.115 * s
        e[2] += 0.115 * s
        b.face(cream, d, e, c, a)
      }
    }
    if (top < spring + rise + thickness)
      b.face(
        0xc8ae89,
        center(j, thickness, 1),
        center(j, thickness, -1),
        center(j + 1, thickness, -1),
        center(j + 1, thickness, 1),
      )
  }
}

export function viaduct(city: District) {
  const b = new Batch(),
    details = new Batch()
  const z = bridgeZ,
    x = 184,
    deck = (bridgeStart + bridgeEnd) * 0.5
  b.box(0x937861, deck, -1.84, z, 248, 3.54, 16.91)
  b.box(cream, deck, -0.561, z, 248, 0.58, 17.42)
  b.box(0xb79770, deck, -3.39, z, 248, 0.52, 17.24)
  for (const side of [-1, 1]) {
    const sz = z + side * 5.36
    arch(b, x, -51, sz, 74, 45, 4.87, 4, -4.5, 50)
    for (const s of [-1, 1]) {
      b.box(shadow, x + s * 75.65, -62, sz, 7.93, 24, 5.25)
      for (let j = 0; j < 5; j++) {
        const u = x + s * (73 - j * 7.48)
        const floor = -51 + 49 * Math.sqrt(1 - ((u - x) / 78) ** 2)
        if (floor < -8.8) {
          b.box(stone, u, (floor - 6) * 0.5, sz, 1.88, -floor - 6.1, 4.33)
        }
      }
      for (let j = 0; j < 4; j++) {
        const u = x + s * (69.26 - j * 7.48)
        arch(b, u, -7.12, sz, 2.88, 2.84, 4.32, 0.594, -3.55, 9)
      }
      for (const direction of [-1, 1]) {
        const a = sz + direction * 2.15
        for (let j = 0; j < 20; j++) {
          const v = x + s * j * 2.31,
            c = x + s * (j + 1) * 2.31
          b.face(
            stone,
            [v, -2.55, a],
            [c, -2.55, a],
            [c, -51 + 48.94 * Math.sqrt(1 - ((c - x) / 78) ** 2), a],
            [v, -51 + 48.94 * Math.sqrt(1 - ((v - x) / 78) ** 2), a],
          )
        }
      }
    }
    const curb = z + side * 8.15
    b.box(0xd0ab7c, deck, 0.263, curb, 248, 0.285, 0.387)
    b.box(iron, deck, 1.208, curb, 248, 0.067, 0.079)
    b.box(iron, deck, 0.828, curb, 248, 0.035, 0.04)
    for (let i = 0; i <= 62; i++) b.box(0x4c4945, 90 + i * 4, 0.768, curb, 0.089, 0.959, 0.092)
    for (let j = 0; j < 8; j++) {
      const ribs = city.lot(106 + j * 31, z, true)
      for (let i = 0; i < 110; i++)
        ribs.box(iron, bridgeStart + 31 * j + i * 0.2818, 12.808, curb, 0.022, 0.795, 0.028)
    }
    for (const s of [-1, 1]) {
      const pier = x + s * 80
      b.box(0xb69575, pier, -30, z, 9, 54, 16.5, 0, 0.81)
      b.box(stone, pier, -4, z, 10.43, 2.5, 18.3)
      b.box(cream, pier, -5.43, z, 10.76, 0.465, 18.63)
      for (let i = 0; i < 3; i++) b.box(cream, pier, -22 - 10 * i, z, 10.23, 0.375, 17.43)
      b.box(stone, pier, 1.14, curb, 3.4, 1.86, 1.097)
      b.box(cream, pier, 2.16, curb, 3.59, 0.288, 1.35)
      arch(b, x + s * 100, -15, z, 14.58, 10, 16.28, 1.44, -3.5, 21)
      b.box(shadow, x + s * 118.9, -27, z, 9.96, 47, 16.86)
    }
  }
  for (let j = 0; j < 12; j++) {
    const a = 101 + j * 20.17
    details.pole(0x584638, [a, -4, z - 6.8], [a, -6.47, z + 6.8], 0.109)
  }
  b.box(0xa5856a, 320, -29, z, 37, 56, 16)
  b.box(0x52493f, deck, -6.32, z, 245, 0.646, 4.73)
  const span = city.add('Pont Adolphe · limestone arches', b, city.light.masonry)
  span?.setPosition(0, 12, 0)
  span?.render?.meshInstances[0]?.setParameter('archStone', 1)
  city.add('Footbridge', details, city.light.solid, 600, false)?.setPosition(0, 12, 0)
}

function steeple(b: Batch, x: number, y: number, z: number, w: number, h: number, tile: number) {
  const scale = w / 4
  b.box(stone, x, y + h * 0.49, z, w, h * 0.98, w)
  for (const sign of [-1, 1]) {
    b.box(cream, x + sign * w * 0.47, y + h * 0.49, z, w * 0.092, h, w * 1.07)
    for (const u of [-0.135, 0.135]) {
      b.box(0x253342, x + u * w, y + h * 0.831, z + sign * w * 0.509, w * 0.18, h * 0.194, 0.18)
      b.box(0x253342, x + w * 0.509 * sign, y + h * 0.831, z + u * w, 0.18, h * 0.194, w * 0.18)
    }
  }
  b.box(cream, x, y + h * 0.97, z, w * 1.17, w * 0.19, w * 1.17)
  b.box(0x6a5654, x, y + h, z, w * 1.26, w * 0.092, w * 1.26)
  spire(b, tile, x, y + h, z, w * 0.84, 1.9 * scale, w * 0.46)
  spire(b, tile, x, y + h + 1.9 * scale, z, w * 0.47, 12 * scale, w * 0.183)
  spire(b, tile, x, y + h + 13.9 * scale, z, w * 0.183, 7.8 * scale, 0.033)
  spire(b, 0xcca255, x, y + h + 21.05 * scale, z, 0.503 * scale, 0.83 * scale, 0.13)
  b.pole(iron, [x, y + h + 21.74 * scale, z], [x, y + h + 24 * scale, z], 0.081 * scale)
  b.box(iron, x, y + h + 23.31 * scale, z, 1.394 * scale, 0.122 * scale, 0.117 * scale)
}

export function cathedral(city: District) {
  const b = new Batch()
  b.box(0xb7a182, 0, 13, -40.75, 22, 26, 26.5)
  roof(b, 23, 26, 56, 14, slate)
  for (const side of [-1, 1]) {
    steeple(b, side * 7.4, 0, 1, 7.9, 37, 0x35384a)
    b.box(0xa58e74, side * 12, 8.5, -21, 6, 17, 50)
    for (let i = 0; i < 7; i++) {
      const z = -i * 6.86
      b.box(stone, side * 14, 10.44, z, 3.26, 20.88, 1.16, 0, 0.57)
      b.box(glass, side * 15.05, 10, z - 3, 0.263, 11, 2.64)
      b.box(cream, side * 15.2, 10, z - 3, 0.2, 11, 0.16)
      b.pole(shadow, [side * 14, 17, z], [side * 9.15, 26, z], 0.57, 0.344, 5)
    }
  }
  steeple(b, 2, 7, -39, 6.2, 29, 0x51736b)
  b.box(stone, 0, 13, -13, 22, 26, 29)
  for (let j = 0; j < 22; j++) {
    const a = (j * 2 * Math.PI) / 22
    b.pole(0x7d6851, [0, 20, 1.23], [Math.cos(a) * 4.41, 20 + Math.sin(a) * 4.41, 1.23], 0.126, 0.196)
  }
  b.pole(glass, [0, 20, 0.36], [0, 20, 1.19], 4.33, 4.33, 28)
  const landmark = city.add('Notre-Dame · three spires', b, city.light.masonry, 1100, false)
  landmark?.setPosition(113, 11, -326)
  landmark?.setEulerAngles(0, -29, 0)
}

export function station(city: District, signs: Lettering) {
  const b = new Batch()
  const w = 112
  b.box(0xe4c499, 0, 7, -7, w, 14, 14)
  roof(b, w, 14, 14, 5, slate)
  for (let j = -10; j <= 10; j++) {
    const x = j * 5.25
    const centre = Math.abs(j) < 3
    const h = centre ? 11 : 6.25
    b.box(0x314654, x, h * 0.5, 0.271, 3.92, h, 0.426)
    arch(b, x, h, 0.59, 1.926, 1.79, 0.786, 0.423, h + 2.357, 16)
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 16,
        c = ((k + 1) * Math.PI) / 16
      b.face(
        glass,
        [x, h, 0.565],
        [x + 1.923 * Math.cos(a), h + 1.79 * Math.sin(a), 0.565],
        [x + 1.923 * Math.cos(c), h + 1.79 * Math.sin(c), 0.565],
      )
    }
    for (const sign of [-1, 1]) {
      b.box(stone, x + sign * 2.21, h * 0.5, 0.588, 0.54, h, 0.785)
      b.box(iron, x + sign * 0.638, h * 0.5, 0.582, 0.104, h, 0.132)
      if (!centre) {
        b.box(glass, x + sign * 1.03, 11.316, 0.11, 1.294, 3.45, 0.242)
        b.box(cream, x + sign * 1.03, 9.471, 0.25, 1.653, 0.27, 0.54)
      }
    }
    if (j % 2 === 0) {
      b.pole(iron, [x, 0.04, 5.71], [x, 5.09, 5.71], 0.08)
      b.pole(iron, [x, 3.52, 5.71], [x, 5.12, 3.71], 0.06)
    }
  }
  b.box(iron, 0, 5.172, 3.345, w, 0.327, 6.27)
  b.box(cream, 0, 5.43, 6.34, w, 0.17, 0.23)
  const tower = -36
  b.box(stone, tower, 15, -0.96, 11, 30, 11)
  for (let i = 0; i < 4; i++) b.box(cream, tower, 12 + i * 5.77, -0.96, 12, 0.54, 12)
  spire(b, 0x4c8276, tower, 30, -0.96, 8, 7.02, 4.14)
  spire(b, 0x326860, tower, 37, -0.96, 4.21, 6.45, 0.146)
  b.pole(iron, [tower, 24, 4.59], [tower, 24, 4.925], 3.64, 3.64, 36)
  b.pole(0xffdf96, [tower, 24, 4.923], [tower, 24, 5.05], 3.232, 3.232, 36)
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6
    b.pole(
      iron,
      [tower + 2.48 * Math.sin(a), 24 + 2.48 * Math.cos(a), 5.08],
      [tower + 3.073 * Math.sin(a), 24 + 3.073 * Math.cos(a), 5.08],
      0.079,
    )
  }
  b.pole(iron, [tower, 24, 5.105], [tower, 26.625, 5.105], 0.096)
  b.pole(iron, [tower, 24, 5.106], [tower + 0.985, 22.26, 5.106], 0.162)
  const building = city.add('Gare Centrale · Saturday 05:00', b, city.light.masonry, 750)
  building?.setPosition(609, elevation(609, 416), 391)
  signs.sign('L U X E M B O U R G', 609, elevation(609, 416) + 6.686, 397.41, 0, 15.83, 1.925, '#183338')
}

export function skyline(city: District) {
  const rng = stream(speedrunSeed, 'Luxembourg skyline')
  const b = new Batch()
  for (let row = 0; row < 5; row++)
    for (let j = 0; j < 32; j++) {
      const x = -130 + j * 14.36 + 6 * rng(),
        z = -306 - row * 31 - 12 * rng()
      if ((x < 69 && z > -369) || (Math.abs(x - 90) < 23 && Math.abs(z + 342) < 38)) continue
      const w = 10 + 6 * rng(),
        h = 7.5 + rng() * 9,
        y = 10 + row * 3.4
      b.box(shade(0xe9c69d, 0.66 + 0.38 * rng()), x, y + h * 0.5 - 5, z, w, h + 10, 16)
      const roofY = y + h
      b.box(shade(slate, 0.69 + rng() * 0.7), x, roofY + 1.963, z, w + 0.61, 4.2, 17, 0.03, 0.44)
      b.box(0xa49078, x + 3, roofY + 3.149, z, 1.071, 4.7, 1.126)
      if (x < 151 && z > -423) {
        const q = city.lot(x, z)
        const bottom = 12.094
        for (const sign of [-1, 1]) {
          for (let i = 0; i < 4; i++)
            for (let k = 0; k < 6; k++) {
              const v = roofY - 1.864 - k * 3.228
              if (v < bottom + 0.871) continue
              const u = (i - 1.5) * 3.54
              const a = x + sign * (w * 0.5 + 0.039)
              q.face(
                glass,
                [a, v - 0.91, z + u - 0.62],
                [a, v - 0.91, z + u + 0.62],
                [a, v + 0.91, z + u + 0.62],
                [a, v + 0.91, z + u - 0.62],
              )
              q.face(
                cream,
                [a, v - 1.098, z + u - 0.84],
                [a, v - 1.098, z + u + 0.84],
                [a, v - 0.916, z + u + 0.84],
                [a, v - 0.916, z + u - 0.84],
              )
              const left = x + ((i - 1.5) * w) / 4
              q.face(
                glass,
                [left - 0.61, v - 0.91, z - 8.026],
                [left + 0.61, v - 0.91, z - 8.026],
                [left + 0.61, v + 0.91, z - 8.026],
                [left - 0.61, v + 0.91, z - 8.026],
              )
            }
        }
        q.box(0xd0a780, x, bottom + 0.511, z, w + 0.482, 1.128, 16.45)
        q.box(cream, x, roofY - 0.192, z, w + 0.412, 0.307, 16.41)
        q.box(cream, x, bottom + 4.357, z, w + 0.224, 0.213, 16.26)
        q.box(0x55412c, x - w * 0.5 - 0.073, bottom + 1.671, z, 0.22, 3.368, 2.184)
      }
      for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 3; k++)
          b.face(
            glass,
            [x + i * 2.37 - 4, roofY - 2 - k * 3, z + 8.05],
            [x + i * 2.37 - 2.85, roofY - 2 - k * 3, z + 8.05],
            [x + i * 2.37 - 2.85, roofY - 0.42 - k * 3, z + 8.05],
            [x + i * 2.37 - 4, roofY - 0.42 - k * 3, z + 8.05],
          )
      }
    }
  steeple(b, -72, 0, -295, 5.6, 22, 0x69757c)
  steeple(b, 327, 1, -313, 6, 24, slate)
  b.box(0xb7a380, 197, -21.14, -332, 268, 66.31, 76)
  for (let j = 0; j < 40; j++) b.box(shadow, 68 + j * 6.62, -14.068, -294, 2, 40, 3)
  city.add('Haute ville', b, city.light.masonry, 1100, false)
}
