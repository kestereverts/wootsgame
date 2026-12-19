import { type Batch, type Point, shade } from '../../world/mesh.ts'
import { joint, slab } from './ironwork.ts'

const steel = 0x4c5c58
const rust = 0x754d38
const contact = 6.226
const step = 27.3
export const trackLength = 552

function portal(b: Batch, x: number, truss: boolean) {
  const y = 7.545
  for (const dir of [-1, 1]) {
    const z = dir * 3.38
    b.box(0x70685c, x, -0.085, z, 0.612, 0.75, 0.605)
    b.box(0x3e4744, x, 0.33, z, 0.547, 0.103, 0.536)
    b.box(steel, x, (y + 0.3) / 2, z, 0.142, y - 0.3, 0.184)
    for (const side of [-1, 1]) b.box(steel, x, (y + 0.3) / 2, z + side * 0.185, 0.102, y - 0.3, 0.072)
    b.pole(steel, [x, 5.79, z], [x, y, dir * 1.67], 0.052, 0.052, 4)
    if (!truss) continue
    for (let j = 0; j < 17; j++) {
      const end = (i: number): Point => [x - 0.074, 0.373 + i * 0.422, z + (i % 2 ? 0.184 : -0.184)]
      b.pole(0x748079, end(j), end(j + 1), 0.037, 0.037, 4)
    }
  }
  if (truss) {
    for (const h of [y, y + 0.44]) b.box(steel, x, h, 0, 0.198, 0.111, 7.25)
    for (let i = 0; i < 16; i++) {
      const a = i % 2 === 0 ? 0.44 : 0
      b.pole(
        steel,
        [x, y + a, -3.58 + 0.4475 * i],
        [x, y + 0.44 - a, -3.58 + 0.4475 * (i + 1)],
        0.044,
        0.044,
        4,
      )
    }
  } else b.box(steel, x, y + 0.129, 0, 0.198, 0.342, 7.25)
  b.box(steel, x, 7.21, 0, 0.063, 0.686, 0.063)
  for (let i = 0; i < 4; i++) b.box(0xa08263, x, y - 0.129 - i * 0.085, 0, 0.186, 0.049, 0.194)
  b.pole(steel, [x, 6.521, -3.37], [x, contact, 0], 0.031, 0.031, 5)
}

function line(b: Batch, x: number, span: number) {
  b.box(0x6d6055, x, slab + 0.323, 0, span, 0.186, 5.4)
  b.box(0x807269, x, -0.238, 0, span, 0.072, 4.614)
  for (const s of [-1, 1]) {
    b.box(rust, x, -0.071, s * 0.75, span, 0.098, 0.043)
    b.box(steel, x, -0.124, s * 0.75, span, 0.036, 0.152)
    b.box(0xbbafa0, x, -0.019, s * 0.75, span, 0.038, 0.071)
    b.box(0x8b7f6a, x, -0.256, s * 3.023, span, 0.407, 0.903)
    b.box(0x65594c, x, -0.158, s * 2.202, span, 0.17, 0.174)
  }
  b.box(0x594638, x, contact + 0.016, 0, span, 0.032, 0.034)
}

export function track(b: Batch, fittings: Batch, crossing: Batch) {
  const approach = trackLength / 2 - joint
  for (const dir of [-1, 1]) line(b, dir * (joint + approach / 2), approach)
  line(crossing, 0, joint * 2)
  for (let i = -86; i <= 86; i++) {
    const x = i * 0.631
    const ties = Math.abs(x) < joint ? crossing : fittings
    ties.box(shade(0x9b9080, 0.92 + 0.071 * Math.sin(i * 9.17)), x, -0.188, 0, 0.263, 0.092, 2.464)
  }
  for (let i = -10; i < 10; i++) {
    const x = (i + 0.5) * step
    portal(b, x, Math.abs(x) < 70)
    if (i === 9) break
    const wire = i === -1 ? crossing : b
    const height = (j: number) => 6.867 - 0.397 * Math.sin((j * Math.PI) / 6)
    for (let j = 0; j < 6; j++) {
      const u = x + (j * step) / 6
      wire.pole(0x403931, [u, height(j), 0], [u + step / 6, height(j + 1), 0], 0.018, 0.018, 4)
      wire.box(steel, u, (height(j) + contact) / 2, 0, 0.021, height(j) - contact, 0.021)
    }
  }
}
