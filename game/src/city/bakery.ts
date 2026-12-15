import { type Batch, shade } from '../world/mesh.ts'
import type { Lettering } from './lettering.ts'

const wood = 0x603322,
  trim = 0xca964d,
  paint = 0x224b4e,
  cream = 0xffdda8

function loaves(b: Batch, x: number, y: number, z: number) {
  for (let i = 0; i < 5; i++) {
    const u = x - 0.66 + 0.331 * i
    b.pole(0xe6973f, [u - 0.059, y + 0.025, z], [u + 0.027, y + 0.277, z - 0.079], 0.133, 0.096, 7)
    b.pole(0xffc971, [u - 0.069, y + 0.131, z + 0.106], [u + 0.081, y + 0.196, z + 0.066], 0.021, 0.014, 5)
  }
}
export function bakery(
  signs: Pick<Lettering, 'sign'>,
  b: Batch,
  d: Batch,
  w: number,
  x: number,
  y: number,
  z: number,
  h: number,
) {
  const width = w * 2
  b.box(0x9a7951, 0, 2.1, -6.75, width, 4.2, 5.95)
  b.box(wood, 0, 3.98, -1.91, width, 0.288, 4.106)
  b.box(0xa87251, 0, 0.026, -2.14, width, 0.131, 4.913)
  b.box(0xffe6bc, 0, 3.624, -3.611, width, 0.201, 0.226)
  b.box(paint, 0, 3.611, 0.182, width + 0.22, 0.886, 0.412)
  b.box(trim, 0, 4.031, 0.22, width + 0.33, 0.069, 0.481)
  b.box(trim, 0, 3.206, 0.22, width + 0.33, 0.069, 0.481)
  for (const s of [-1, 1]) {
    b.box(0xc89769, s * (w - 0.142), 1.914, -1.76, 0.33, 3.86, 3.846)
    for (const u of [1.207, w * 0.523, w - 0.38]) {
      b.box(paint, u * s, 1.596, 0.058, 0.197, 3.347, 0.243)
      b.box(trim, u * s, 1.647, 0.182, 0.034, 3.013, 0.018)
      b.box(trim, u * s, 0.215, 0.062, 0.293, 0.311, 0.291)
    }
    b.box(0x795332, (s * (w + 1.267)) / 2, 0.317, -0.097, w - 1.144, 0.61, 0.397)
    b.box(paint, (s * (w + 1.267)) / 2, 2.442, 0.05, w - 1.169, 0.101, 0.207)
    b.box(0x704121, s * 0.562, 1.517, -0.476, 1.094, 3.028, 0.137)
    b.box(0xffbc62, s * 0.562, 1.862, -0.386, 0.85, 1.943, 0.102)
    b.box(trim, s * 0.137, 1.465, -0.256, 0.064, 0.572, 0.063)
    for (let i = 0; i < 2; i++) {
      const a = s * (2.248 + 2.106 * i)
      b.box(0x794426, a, 0.529, -1.263, 2.074, 1.06, 0.796)
      b.box(cream, a, 1.067, -1.261, 2.096, 0.092, 0.843)
      b.box(0xf6b464, a, 1.911, -3.589, 2.051, 2.556, 0.174)
      for (let j = 0; j < 4; j++) {
        const shelf = 0.773 + j * 0.508
        b.box(wood, a, shelf, -3.383, 2.011, 0.086, 0.694)
        loaves(d, a, shelf + 0.095, -3.192)
      }
      loaves(d, a, 1.106, -0.982)
      d.box(cream, a, 1.132, -0.581, 0.407, 0.146, 0.014)
      d.box(0x654123, a, 1.138, -0.57, 0.268, 0.024, 0.016)
      d.pole(wood, [a, 3.882, -1.446], [a, 2.871, -1.446], 0.022)
      d.pole(0xffb345, [a, 2.462, -1.446], [a, 2.683, -1.446], 0.187, 0.242, 9)
      d.pole(0x835331, [a, 2.625, -1.446], [a, 2.973, -1.446], 0.417, 0.061, 10)
    }
    d.pole(0x47352c, [s * 1.23, 2.473, 0.16], [s * 1.23, 3.08, 1.31], 0.036)
    d.pole(0x47352c, [s * (w - 0.35), 2.473, 0.16], [s * (w - 0.35), 3.08, 1.31], 0.036)
  }
  for (let i = 0; i < 27; i++) {
    const u = -w + 0.278 + ((width - 0.556) * i) / 27,
      v = u + (width - 0.556) / 27
    const stripe = i % 2 ? 0xa03424 : 0xffe6b1
    d.face(stripe, [u, 3.2, 0.166], [v, 3.2, 0.166], [v, 2.774, 1.312], [u, 2.774, 1.312])
    d.face(
      shade(stripe, 0.903),
      [u, 2.774, 1.312],
      [v, 2.774, 1.312],
      [v, 2.576, 1.312],
      [(u + v) * 0.5, 2.491, 1.312],
      [u, 2.576, 1.312],
    )
  }
  for (let level = 0; level < 2; level++) {
    const y = 0.025 + 0.387 * level
    for (const k of [-1, 1]) {
      const u = 3.355 + k * 0.51
      d.box(wood, u, y + 0.162, 1.464, 0.898, 0.32, 0.626)
      for (let j = 0; j < 3; j++) d.box(0xa56c36, u, y + 0.089 + j * 0.116, 1.803, 0.949, 0.087, 0.067)
      for (let j = 0; j < 4; j++)
        d.pole(
          0xe09743,
          [u - 0.29 + j * 0.196, y + 0.256, 1.501],
          [u - 0.207 + j * 0.189, y + 0.872, 1.569],
          0.089,
          0.066,
          6,
        )
    }
  }
  b.box(0xbfab8d, 0, -0.17, 2.562, width, 0.34, 5.163)
  for (let i = -11; i < 12; i++) d.box(0x927966, i * 0.561, 0.004, 2.614, 0.016, 0.009, 5.03)
  const a = -w + 0.871
  b.box(0x3e3330, a, 5.836, 1.61, 0.088, 0.106, 3.036)
  for (const i of [1.473, 2.918]) d.pole(trim, [a, 5.441, i], [a, 5.843, i], 0.021)
  b.box(paint, a, 5.039, 2.141, 0.135, 1.021, 2.077)
  signs.sign('PAIN CHAUD', x - 2.141, y + 5.046, z + a + 0.077, 0, 2.019, 0.744, '#224b4e')
  signs.sign(
    'B O U L A N G E R I E',
    x - 0.399,
    y + 3.611,
    z,
    h,
    Math.min(width - 0.59, 9.403),
    0.711,
    '#224b4e',
  )
}
