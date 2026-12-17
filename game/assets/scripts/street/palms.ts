import { Fabric, finish as f } from '../../../src/bangkok/geometry.ts'
import { speedrunSeed, stream } from '../../../src/simulation/random.ts'
import { type Point, shade } from '../../../src/world/mesh.ts'

const { cos, sin, PI } = Math

function band(b: Fabric, y: number, r: number, next: number, tip: number, c: number, lean = 0) {
  const n = lean ? 8 : 13
  const p = (j: number, t: number, w: number): Point => [
    w * cos((j * 2 * PI) / n) + lean * sin((t * PI) / 5.5),
    t,
    w * sin((j * 2 * PI) / n),
  ]
  for (let i = 0; i < n; i++)
    b.face(
      shade(c, 0.94 + 0.07 * cos(i * 4.137)),
      p(i, y, r),
      p(i, next, tip),
      p(i + 1, next, tip),
      p(i + 1, y, r),
    )
}

export function trunk() {
  const b = new Fabric()
  const random = stream(speedrunSeed, 'coconut stem')
  b.use(f.cement)
  band(b, 0, 0.531, 0.371, 0.64, 0x737371)
  band(b, 0.371, 0.658, 0.445, 0.679, 0x99978c)
  band(b, 0.445, 0.679, 0.445, 0.572, 0x877967)
  band(b, 0.445, 0.572, 0.378, 0.564, 0x544e41)
  b.use(f.matte).pole(0x362a23, [0, 0.345, 0], [0, 0.392, 0], 0.571, 0.581, 10)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39
    const c = cos(a),
      s = sin(a)
    const radius = 0.25 + random() * 0.16
    const color = shade(0x78604c, 0.59 + random() * 0.55)
    b.openPole(
      color,
      [radius * c, 0.383, radius * s],
      [0.151 * c - 0.045, 0.471 + 0.034 * random(), 0.151 * s],
      0.029,
      0.064,
      4,
    )
  }
  b.use(f.trunk)
  let y = 0.36,
    r = 0.247
  while (y < 4.66) {
    const h = y > 3.97 ? 4.66 : y + 0.389 + 0.243 * random()
    const t = 0.175 - 0.014 * h + 0.012 * sin(h * 5.31)
    band(b, y, r, h, t, shade(0x886e57, 0.89 + 0.2 * random()), -0.218)
    r = t
    y = h
  }
  band(b, y, r, 5.08, 0.189, 0x6a7645, -0.218)
  band(b, 5.08, 0.189, 5.53, 0.11, 0x939153, -0.218)
  for (let i = 0; i < 13; i++) {
    const a = i * 2.399
    const bend = i < 6 ? -1 : 1
    b.use(f.matte).openPole(
      i < 6 ? 0x765033 : 0x596c35,
      [0, 5.315, 0],
      [cos(a) * 0.314, 5.28 + bend * random() * 0.49, sin(a) * 0.314],
      0.105,
      0.038,
      5,
    )
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 2.399
    b.orb(
      i % 2 ? 0xa38c3b : 0x62853c,
      [cos(a) * 0.249, 5.12 + 0.185 * random(), sin(a) * 0.249],
      0.111,
      0.168,
      0.104,
      5,
      3,
    )
  }
  return b
}

// A live, horizontal and spent leaf each have a different arc. The local X
// coordinate runs along the midrib and sets how freely the tips move.
export function frond(layer: number) {
  const b = new Fabric()
  const random = stream(speedrunSeed, `pinnae ${layer}`)
  const rise = layer === 0 ? 2.36 : layer === 1 ? 1.646 : 0.31
  const drop = layer === 0 ? 1.18 : layer === 1 ? 2.16 : 2.34
  const span = layer === 0 ? 2.165 : layer === 1 ? 3.29 : 2.46
  const green = layer === 0 ? 0x8c994e : layer === 1 ? 0x627c49 : 0x756836
  const twist = 0.25 + random() * 0.42
  function p(t: number, z = 0, h = 0): Point {
    return [
      t * span,
      t * (rise - drop * t) + h + 0.157 * sin(PI * t) + z * twist * sin(4 * t),
      z + 0.249 * sin(t * PI * 1.35),
    ]
  }
  b.use(f.pinna)
  for (let i = 0; i < 8; i++) {
    const t = i / 8,
      u = t + 1 / 8
    b.face(
      0x939859,
      p(t, 0.038 - 0.031 * t),
      p(u, 0.038 - 0.031 * u),
      p(u, -0.032 + 0.027 * u, -0.02),
      p(t, -0.032 + 0.027 * t, -0.02),
    )
  }
  // The silhouette behind the fine leaflets stays in the distant and reflection meshes.
  b.use(f.frond)
  for (let i = 0; i < 5; i++) {
    const t = i * 0.2,
      u = t + 0.2
    const side = (t: number, s: number) => {
      const r = 0.018 + 0.157 * Math.sin(PI * t)
      return p(t + 0.039, r * s, -r * 0.52)
    }
    b.face(shade(green, 0.52 + 0.21 * random()), side(t, -1), side(u, -1), side(u, 1), side(t, 1))
  }
  b.use(f.pinna)
  for (const s of [-1, 1]) {
    const count = layer === 0 ? 29 : layer === 1 ? 36 : 31
    for (let j = 0; j < count; j++) {
      const t = 0.043 + (0.93 * (j + random() * 0.35)) / count
      if (random() < 0.049) continue
      const scale = Math.sin(t * PI) ** 0.63 * (0.71 + random() * 0.445)
      const w = scale * (0.499 + random() * 0.18)
      const sag = scale * (0.23 + random() * 0.38)
      const reach = scale * (0.048 + random() * 0.091)
      const tint = shade(green, 0.72 + random() * 0.49)
      const thick = 0.009 + random() * 0.012
      const start = b.point(p(t), shade(tint, 0.67))
      b.point(p(t + thick), shade(tint, 0.73))
      b.point(p(t + reach * 0.57, s * w * 0.62, -sag * 0.28), shade(tint, 1.14))
      b.point(p(t + reach * 0.57 + thick * 0.91, s * w * 0.6, -sag * 0.24), tint)
      b.point(p(t + reach, s * w, -sag), random() < 0.118 ? 0xa38a4b : shade(tint, 0.77))
      b.indices.push(
        start,
        start + 1,
        start + 2,
        start + 2,
        start + 1,
        start + 3,
        start + 2,
        start + 3,
        start + 4,
      )
    }
  }
  return b
}

export function bromeliad() {
  const b = new Fabric(),
    random = stream(speedrunSeed, 'strap leaves')
  for (let j = 0; j < 12; j++) {
    const a = j * 2.399
    const spread = 0.166 + (0.413 * j) / 12
    const rise = 0.519 + 0.21 * random() - (0.17 * j) / 12,
      fall = 0.19 + (0.494 * j) / 12
    const tint = j > 9 ? 0xa37741 : j < 5 ? 0x9dac52 : 0x617645
    const c = cos(a),
      s = sin(a)
    let previous = -1
    b.use(f.pinna)
    for (let i = 0; i < 3; i++) {
      const t = i / 3,
        h = t * (rise * 1.93 - fall * t)
      const w = 0.056 * sin(0.22 + t * 2.92)
      const x = c * t * t * spread,
        z = s * t * t * spread
      const color = shade(tint, 0.56 + t * 0.54)
      const v = b.point([x - s * w, h, z + c * w], color)
      b.point([x + s * w, h + 0.34 * w, z - c * w], shade(color, 1.31))
      if (i) b.indices.push(previous, v, previous + 1, previous + 1, v, v + 1)
      previous = v
    }
    // At millimetre precision a last pair of vertices would collapse to the same point.
    const tip = b.point([c * spread, rise * 1.93 - fall, s * spread], shade(tint, 1.1))
    b.indices.push(previous, tip, previous + 1)
  }
  return b
}

// Short arching leaves and spent blades break up the bare edge of the soil.
export function edging() {
  const b = new Fabric(),
    random = stream(speedrunSeed, 'fallen leaves')
  b.use(f.pinna)
  for (let i = 0; i < 10; i++) {
    const a = 2.399 * i,
      c = cos(a),
      s = sin(a)
    const w = i < 7 ? 0.022 : 0.033
    const l = 0.097 + 0.114 * random()
    const h = i < 7 ? 0.074 + 0.141 * random() : 0.013
    const k = i < 7 ? 0 : 0.2
    const z = (random() - 0.5) * 0.291
    const leaf = i < 3 ? 0x8b9b42 : i < 7 ? 0x52632d : i === 9 ? 0xa75a25 : 0x937643
    const x = (random() - 0.5) * 0.087
    const p = (u: number, y: number, v: number): Point => [x + l * u * c - v * s, y, z + l * u * s + v * c]
    const base = b.point(p(k, -0.008, -w * 0.31), shade(leaf, 0.33))
    b.point(p(k, -0.008, w * 0.31), shade(leaf, 0.54))
    b.point(p(0.51, h, -w), leaf)
    b.point(p(0.51, h * 0.78, w), shade(leaf, 0.73))
    b.point(p(1, h * (0.18 + 0.79 * random()), 0), shade(leaf, 0.78))
    b.indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4)
  }
  return b
}
