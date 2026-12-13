import { type Batch, shade } from './mesh.ts'

export function ring(b: Batch, c: number, sections: number[][], steps = 9) {
  let prev = -1
  for (const [x = 0, y = 0, z = 0, w = 0, d = 0] of sections) {
    const first = b.p.length / 3
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      b.point([x + w * Math.cos(a), y, z + d * Math.sin(a)], shade(c, 0.94 + 0.06 * Math.cos(a * 2)))
    }
    if (prev >= 0)
      for (let i = 0; i < steps; i++) {
        const j = (i + 1) % steps
        b.indices.push(prev + i, first + i, prev + j, first + i, first + j, prev + j)
      }
    else for (let j = 2; j < steps; j++) b.indices.push(first, first + j - 1, first + j)
    prev = first
  }
  for (let j = 2; j < steps; j++) b.indices.push(prev, prev + j, prev + j - 1)
}

export function readHead(bytes: ArrayBuffer) {
  const data = new DataView(bytes)
  const vertices = data.getUint16(4, true),
    triangles = data.getUint16(6, true)
  if (data.getUint32(0) !== 0x46414345 || bytes.byteLength !== 8 + (vertices + triangles) * 6)
    throw new Error('Missing passenger geometry')
  return { v: new Int16Array(bytes, 8, vertices * 3), indices: new Uint16Array(bytes, 8 + vertices * 6) }
}

export function face(b: Batch, id: number, skin: number, hair: number, mesh: ReturnType<typeof readHead>) {
  const w = 0.936 + (id % 4) * 0.036,
    h = 1.006 + ((id % 5) - 2) * 0.027
  const base = b.p.length / 3,
    beard = id % 5 === 0
  for (let j = 0; j < mesh.v.length; j += 3) {
    const x = (mesh.v[j] ?? 0) * 0.0001,
      y = (mesh.v[j + 1] ?? 0) * 0.0001,
      z = (mesh.v[j + 2] ?? 0) * 0.0001
    const side = Math.abs(x)
    const lip = y < -0.062 && y > -0.088 && side < 0.036 && z < -0.114
    const chin = beard && y < -0.084 + 0.39 * side && z < -0.059
    const brow = y > 0.014 && y < 0.031 && side < 0.062 && side > 0.017 && z < -0.09
    const cheek = side > 0.032 && z < -0.067 && y < -0.018 && y > -0.055
    const scalp = y > 0.075 - 0.41 * Math.max(0, z + 0.073) - 0.164 * side + 0.006 * Math.sin(58 * x + id)
    const tone = lip ? shade(skin, 0.729) : chin || brow || scalp ? hair : cheek ? shade(skin, 1.083) : skin
    b.point([x * w, 1.608 + y * h, z - 0.009], tone)
  }
  for (const i of mesh.indices) b.indices.push(base + i)
  for (const s of [-1, 1]) {
    const x = s * 0.034 * w
    b.pole(0xe6ccaa, [x - 0.012, 1.608, -0.116], [x + 0.012, 1.608, -0.116], 0.007, 0.008, 6)
    b.box(0x302320, x, 1.608, -0.125, 0.009, 0.011, 0.007)
    b.box(hair, x, 1.631, -0.116, 0.038, 0.007, 0.008)
    if (id % 7 === 1) {
      b.box(0x493932, x, 1.609, -0.132, 0.055, 0.029, 0.006)
      b.pole(0x493932, [x + s * 0.024, 1.617, -0.131], [s * 0.082, 1.618, -0.003], 0.003, 0.003, 4)
    }
  }
  if (id % 7 === 1) b.box(0x604829, 0, 1.617, -0.137, 0.023, 0.005, 0.009)
  if (beard) {
    ring(
      b,
      hair,
      [
        [0, 1.44, -0.074, 0.039, 0.037],
        [0, 1.496, -0.066, 0.072, 0.062],
        [0, 1.527, -0.06, 0.076, 0.067],
      ],
      9,
    )
    b.box(hair, 0, 1.552, -0.136, 0.056, 0.014, 0.013)
  }
  const style = id % 4
  ring(
    b,
    hair,
    [
      [0, 1.646, 0.006, 0.087 * w, 0.104],
      [0, 1.708, -0.004, 0.095 * w, 0.107],
      [0.008 * style, 1.752 + style * 0.005, 0.016, 0.063 * w, 0.071],
    ],
    11,
  )
  if (style === 0) {
    ring(
      b,
      hair,
      [
        [0, 1.571, 0.109, 0.041, 0.046],
        [0, 1.646, 0.126, 0.069, 0.076],
        [0, 1.713, 0.11, 0.052, 0.041],
      ],
      8,
    )
  } else if (id % 3 === 0) {
    ring(
      b,
      hair,
      [
        [0, 1.412, 0.077, 0.102 * w, 0.063],
        [0, 1.596, 0.058, 0.103 * w, 0.076],
        [0, 1.701, 0.041, 0.093 * w, 0.089],
      ],
      10,
    )
  } else if (style === 1) {
    for (const s of [-1, 1])
      b.pole(hair, [s * 0.071, 1.628, -0.018], [s * 0.055, 1.737, -0.013], 0.027, 0.047, 7)
  }
}
