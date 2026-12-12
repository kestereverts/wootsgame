import type { Plant } from '../../atmosphere/trees.ts'
import { valley } from './valley.ts'
import { Application } from 'playcanvas'
import { Shape } from './geometry.ts'
import { length, width, road, stops, halfPi, offset, type Pose } from './drive.ts'

const cream = 0xfff1d7,
  slate = 0x465269,
  iron = 0x293848,
  kerb = 0xdedbc8
function tree(b: Shape, x: number, z: number, r: number) {
  b.round(0x805443, x, 1.94, z, 0.21, 3.8, 7, 0.14)
  for (const [dx, dz, dy, size, color] of [
    [0, 0, 0, 1, 0x538e49],
    [0.48, 0.21, 0.03, 0.69, 0x82af45],
    [-0.3, -0.25, 0.59, 0.78, 0xa0c64c],
  ]) {
    const y = 3.88 + dy * r + 0.38 * Math.cos(x * 7 + z),
      radius = size * r
    b.round(color, x + dx * r, y - 0.38 * radius, z + dz * r, radius * 0.57, radius * 0.76, 7, radius)
    b.round(color, x + dx * r, y + 0.43 * radius, z + dz * r, radius, radius * 0.86, 7, radius * 0.47)
  }
}

function house(b: Shape, s: number, z: number, h: number, c: number, shop: number) {
  const x = s * 15.3
  b.box(c, x + s * 4, h / 2, z, 8, h, 10.96)
  b.box(slate, x + s * 4, h + 1.6, z, 8.5, 3.2, 11.1, 4, 9.3)
  b.box(cream, x + s * 4, h, z, 8.53, 0.29, 11.12)
  b.box(0x985e45, x + s * 3, h + 3.45, z + 3.6, 0.81, 1.82, 0.81)
  b.box(cream, x + s * 3, h + 4.4, z + 3.6, 1, 0.16, 1)
  b.box(0xb7aa99, x, 0.57, z, 0.36, 1.14, 10.98)
  for (let f = 0; f < h / 3.5; f++) {
    b.box(cream, x, 3.55 * f + 0.24, z, 0.34, 0.17, 10.99)
    for (let i = -1; i <= 1; i++) {
      const u = z + i * 3.4,
        y = f * 3.55 + 1.99
      b.box(cream, x, y, u, 0.32, 2.52, 2.05)
      b.box(0x385069, x - s * 0.18, y, u, 0.085, 2.14, 1.72)
      b.box(0x668496, x - s * 0.23, y + 0.65, u, 0.05, 0.79, 1.64)
      b.box(cream, x - s * 0.26, y, u, 0.076, 2.2, 0.087)
      b.box(cream, x - s * 0.26, y + 0.27, u, 0.078, 0.082, 1.81)
      b.box(cream, x - s * 0.18, y - 1.18, u, 0.54, 0.16, 2.34)
      if (!f) {
        b.box(cream, x + s * 0.73, h + 1, u, 1.4, 1.58, 1.64)
        b.box(slate, x + s * 0.73, h + 1.86, u, 1.7, 0.32, 1.89, 1.3, 1.5)
        b.box(iron, x, h + 1, u, 0.19, 1.12, 1.18)
      }
    }
  }
  for (let i = -8; i <= 8; i++) {
    const col = i % 2 ? shop : cream
    b.box(col, x - s * 0.74, 3.01, z + i * 0.58, 1.5, 0.19, 0.58)
    b.box(col, x - s * 1.45, 2.83, z + i * 0.58, 0.09, 0.28, 0.58)
  }
}

function shelter(b: Shape, z: number) {
  for (const d of [-3, 3]) {
    b.box(iron, 12.7, 1.67, z + d, 0.13, 3.1, 0.13)
    b.box(iron, 10.1, 1.67, z + d, 0.12, 3.1, 0.12)
  }
  b.box(0x6da8b7, 12.73, 1.8, z, 0.08, 2.47, 6)
  b.box(iron, 11.4, 3.25, z, 3.12, 0.24, 6.7)
  b.box(0xffc836, 11.4, 3.39, z, 3.16, 0.085, 6.75)
  b.box(0xce7639, 12, 0.73, z, 0.68, 0.19, 5.1)
  for (const d of [-2, 2]) b.box(iron, 12, 0.42, z + d, 0.21, 0.6, 0.24)
  b.round(iron, 9.61, 1.94, z + 4, 0.054, 3.77)
  b.box(0x186bae, 9.61, 3.42, z + 4, 0.87, 1.12, 0.1)
  b.box(cream, 9.61, 3.47, z + 3.93, 0.64, 0.65, 0.06)
  b.box(iron, 9.61, 3.52, z + 3.89, 0.51, 0.28, 0.05)
  for (const d of [-1, 1]) b.box(iron, 9.61 + d * 0.16, 3.19, z + 3.89, 0.1, 0.15, 0.05)
}

function avenue(app: Application, p: Pose, span: number, index: number, sites: Plant[]) {
  const park = new Shape()
  const b = new Shape(),
    paint = new Shape()
  for (const s of [-1, 1]) {
    b.box(kerb, s * (road + 0.16), 0.075, span / 2, 0.32, 0.15, span - road * 2)
    b.box(0xcac1b2, s * 12.32, 0.065, span / 2, 4.04, 0.13, span - road * 2)
    b.box(0x93bd5e, s * 9.81, 0.061, span / 2, 1.02, 0.122, span - road * 2)
    for (let z = 11; z < span - 9; z += 3) b.box(0xb5ab9b, s * 12.32, 0.132, z, 4.04, 0.01, 0.039)
    for (let z = 15; z < span - 10; z += 16) {
      if (s === 1 && Math.abs(z - span / 2) < 20) continue
      const radius = 2.06 + 0.55 * Math.sin(z * 45)
      tree(park, s * 10, z, radius)
      if (index !== 0 || s === -1) {
        const location = offset(p, s * 10, z)
        sites.push([location.x, 0, -location.y, radius * 0.41, 0.87 + Math.sin(z) * 0.13, z])
      }
      const post = index === 0 && s === 1 ? park : b
      post.round(iron, s * 9.51, 3.09, z + 5, 0.085, 6, 8, 0.066)
      post.box(iron, s * 8.74, 6.08, z + 5, 1.63, 0.09, 0.095)
      post.box(iron, s * 7.75, 6.03, z + 5, 0.91, 0.16, 0.37)
      post.box(cream, s * 7.75, 5.92, z + 5, 0.75, 0.08, 0.28)
    }
    const colors = [0xf2bc88, 0xeccf9d, 0xc0d4c6, 0xf5dfbd, 0xdf9684, 0xb7c9d6]
    for (let i = 0, z = 21; z < span - 16; z += 11, i++) {
      if (s === 1 && (index === 0 || (index === 2 && i % 4 === 0))) {
        tree(park, 18, z, 3.26)
        tree(park, 24, z + 4, 3.68)
        park.box(0x609848, 15, 0.62, z, 1.25, 1.24, 10.98)
      } else {
        house(
          b,
          s,
          z,
          3.55 * (2 + ((i * 7 + index) % 3)),
          colors[(i + 2 + index) % 6],
          [0xd95440, 0x268b86, 0xd18d37][i % 3],
        )
      }
    }
    paint.box(0xe8e4d3, s * 8.6, 0.011, span / 2, 0.14, 0.012, span - 20)
    for (let z = 14; z < span - 10; z += 7) paint.box(cream, s * 4, 0.014, z, 0.13, 0.01, 2.82)
  }
  paint.box(cream, 0, 0.014, span / 2, 0.16, 0.01, span - 20)
  for (const z of [14, span - 14]) {
    for (let i = -9; i <= 9; i++) paint.box(cream, i * 0.87, 0.027, z, 0.43, 0.01, 3.4)
  }
  if (index < 3) {
    const z = [70, 56, length - 54][index]
    shelter(b, z + 4)
    paint.box(0x465762, 6.1, 0.021, z + 1.45, 4.76, 0.009, 24.5)
    for (const s of [-1, 1]) {
      paint.box(0xffd054, 6.1 + s * 2.35, 0.034, z + 1.45, 0.14, 0.01, 24.5)
      paint.box(0xffd054, 6.1, 0.035, z + 1.45 + s * 12.18, 4.74, 0.01, 0.15)
    }
    // Advance arrows before each right turn.
    if (index < 2)
      for (const shift of [0, 6]) {
        const u = span - 22 - shift
        paint.box(cream, 3, 0.023, u, 0.33, 0.01, 3)
        paint.box(cream, 3.65, 0.023, u + 1.5, 1.63, 0.01, 0.33)
        paint.face(cream, [4.38, 0.03, u + 0.7], [5.76, 0.03, u + 1.5], [4.38, 0.03, u + 2.3])
      }
  }
  const trees = park.make(app, 'Original trees ' + index)
  for (const e of [trees, b.make(app, 'Street ' + index), paint.make(app, 'Markings ' + index, false)]) {
    e.setPosition(p.x, 0, -p.y)
    e.setEulerAngles(0, (-p.h * 180) / Math.PI, 0)
  }
  return trees
}

export function city(app: Application) {
  const base = new Shape()
  base.box(0x86b861, width / 2, -0.26, length / 2, 480, 0.3, 480)
  base.box(0x535e6c, width / 2, -0.055, length / 2, width + road * 2, 0.11, length + road * 2)
  base.box(0x91bd5b, width / 2, 0.055, length / 2, width - road * 2 - 0.08, 0.11, length - road * 2 - 0.08)
  // Continue the pavement around the outside bends so the edge of the
  // asphalt reads as a kerb, including from the overhead camera.
  for (const x of [-11.66, width + 11.66]) base.box(0xcac1b2, x, 0.02, length / 2, 5.32, 0.19, length + 28.64)
  for (const z of [-11.66, length + 11.66]) base.box(0xcac1b2, width / 2, 0.02, z, width + 18, 0.19, 5.32)
  base.make(app, 'Ground', false)
  const corners = [
    [0, 0],
    [0, length],
    [width, length],
    [width, 0],
  ]
  const sites: Plant[] = []
  const simple = corners.map(([x, y], i) =>
    avenue(app, { x, y, h: i * halfPi }, i % 2 ? width : length, i, sites),
  )
  const detail = valley(app, sites)
  const view = new Shape()
  for (let i = 0; i < 34; i++) {
    const a = (2 * Math.PI * i) / 34
    const x = width / 2 + Math.cos(a) * 156,
      z = length / 2 + Math.sin(a) * 163
    view.round(0x7da78d, x, 3, z, 42, 30 + 17 * Math.sin(i * 17), 9, 15)
  }
  for (const [x, z] of [
    [-5, 160],
    [31, 162],
    [147, 122],
    [149, 88],
    [109, -36],
    [74, -32],
  ]) {
    view.box(0xe9c69e, x, 10, z, 7, 20, 7)
    view.box(slate, x, 25, z, 8, 11, 8, 0.28, 0.28)
    view.box(cream, x, 18, z, 7.5, 0.48, 7.5)
    view.box(iron, x, 16, z, 7.08, 1.8, 2)
    view.box(iron, x, 16, z, 2, 1.8, 7.08)
  }
  for (let i = 0; i < 20; i++) {
    const z = -19 + i * 9.5
    tree(view, -26 - 4 * Math.sin(i), z, 2.4 + (i % 4) * 0.55)
    tree(view, width + 25, z, 2.8 + (i % 3))
    tree(view, z, length + 22 + 3 * Math.sin(i), 2.6 + (i % 3))
    tree(view, z, -22, 2.8 + (i % 4) * 0.7)
  }
  const backdrop = view.make(app, 'Hills and towers')
  const target = new Shape()
  for (const s of [-1, 1]) {
    target.box(0xbcff42, s * 2.27, 0.055, 1.45, 0.24, 0.02, 24.4)
    target.box(0xbcff42, 0, 0.054, 1.45 + s * 12.1, 4.76, 0.02, 0.28)
  }
  const zone = target.make(app, 'Active stop', false)
  const people = stops.map((stop, i) => {
    const group = new Shape()
    for (const [n, c] of [0xe8654e, 0x3577bd, 0xffcb49, 0x458363].entries()) {
      const z = 2.2 + n * 1.31
      for (const s of [-1, 1]) group.box(iron, 0, 0.56, z + s * 0.115, 0.21, 0.84, 0.17)
      group.box(c, 0, 1.21, z, 0.39, 0.69, 0.5)
      group.box(0xe0a47b, 0, 1.74, z, 0.36, 0.4, 0.36)
      group.box(iron, 0, 1.93, z, 0.39, 0.13, 0.39)
    }
    const e = group.make(app, 'Passengers ' + i)
    const p = offset(stop, 4.92, 0)
    e.setPosition(p.x, 0, -p.y)
    e.setEulerAngles(0, -90 * i, 0)
    return e
  })
  const highlight = (i: number) => {
    const t = stops[i]
    zone.enabled = !!t
    if (t) {
      zone.setPosition(t.x, 0, -t.y)
      zone.setEulerAngles(0, -90 * i, 0)
    }
    people.forEach((p, j) => (p.enabled = j >= i))
  }
  return {
    highlight,
    setStyle(on: boolean) {
      for (const trees of simple) trees.enabled = !on
      backdrop.enabled = !on
      detail(on)
    },
  }
}
