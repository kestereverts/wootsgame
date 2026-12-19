import { type Batch, type Point, shade } from '../../world/mesh.ts'
import { ashlar, longQuoin, panel, shortQuoin, surround, wash } from './stone.ts'

const sandstone = 0xe7d2ae
const brass = 0xb18a4d
const iron = 0x25363a
const wood = 0x6a432f
const glass = 0x213b48
const strip = [0x90412e, 0x264c4a, 0x9b6b32, 0x263e48, 0x664935]
const projection = 0.171
const doorHead = 2.891
const rebate = 0.02

// One continuous inner face from the projecting trim to the frame. A closed
// trim box would put its inner side on top of this reveal in the depth buffer.
function jamb(
  b: Batch,
  tint: number,
  inner: number,
  side: number,
  trim: number,
  bottom: number,
  top: number,
  back: number,
) {
  const outer = inner + side * trim
  const center = (inner + outer) / 2
  panel(b, tint, center, (top + bottom) / 2, projection, trim, top - bottom)
  b.face(
    shade(tint, 0.754),
    [inner, bottom, projection],
    [inner, top, projection],
    [inner, top, back],
    [inner, bottom, back],
  )
  b.face(tint, [outer, bottom, 0], [outer, top, 0], [outer, top, projection], [outer, bottom, projection])
  b.face(
    tint,
    [inner, bottom, 0],
    [outer, bottom, 0],
    [outer, bottom, projection],
    [inner, bottom, projection],
  )
}

function fanlight(b: Batch, detail: Batch, x: number, y: number, width: number, stone: number) {
  const radius = width * 0.5
  const rise = 0.538
  const edge = (j: number, extra: number, z: number): Point => {
    const theta = (j * Math.PI) / 11
    return [x + (radius + extra) * Math.cos(theta), y + (rise + extra) * Math.sin(theta), z]
  }
  for (let j = 0; j < 11; j++) {
    const a = edge(j, 0, 0.171),
      c = edge(j + 1, 0, 0.171)
    const u = edge(j, 0.214, 0.171),
      v = edge(j + 1, 0.214, 0.171)
    b.face(0x887761, a, u, v, c)
    b.face(shade(stone, 0.64), a, c, edge(j + 1, 0, -0.317), edge(j, 0, -0.317))
    b.face(0x31464b, [x, y, -0.317], edge(j, 0, -0.317), edge(j + 1, 0, -0.317))
    b.face(stone, u, v, [v[0], 4.068, 0.171], [u[0], 4.068, 0.171])
    const z = j === 5 ? 0.241 : 0.189
    const h = j === 5 ? 0.313 : 0.205
    detail.face(
      j === 5 ? sandstone : shade(stone, 0.93 + 0.074 * Math.sin(37 * j)),
      edge(j + 0.022, 0, z),
      edge(j + 0.022, h, z),
      edge(j + 0.978, h, z),
      edge(j + 0.978, 0, z),
    )
    // The arch runs right to left. Crossing the bar ends cancels the normals on the shared diagonal.
    if (j % 2 === 1)
      detail.face(
        brass,
        [x - 0.023, y, -0.266],
        [x + 0.023, y, -0.266],
        edge(j + 0.438, 0, -0.266),
        edge(j + 0.562, 0, -0.266),
      )
  }
}

function entry(base: Batch, d: Batch, x: number, w: number, tint: number) {
  const depth = -0.331
  const half = w / 2
  panel(base, shade(tint, 0.57), x, 1.526, depth, w, 2.731)
  for (const dir of [-1, 1]) {
    const u = x + (dir * w) / 4
    panel(base, tint, u, 1.489, depth + 0.025, half - 0.028, 2.604)
    for (const [y, h] of [
      [0.783, 0.783],
      [1.971, 1.223],
    ] as const) {
      panel(d, y < 1 ? shade(tint, 0.77) : glass, u, y, -0.274, half - 0.278, h)
      surround(d, shade(tint, 1.17), u, y, -0.216, half - 0.278, h, 0.043, 0.058)
    }
    panel(d, brass, u, 0.301, -0.265, half - 0.069, 0.088)
    d.box(brass, x + dir * 0.096, 1.356, -0.173, 0.038, 0.368, 0.051)
    for (const k of [-1, 1]) d.box(brass, x + dir * 0.096, 1.356 + k * 0.154, -0.222, 0.049, 0.041, 0.147)
    base.box(tint, x + dir * (half - 0.047 + rebate / 2), 1.539, -0.192, 0.094 + rebate, 2.693, 0.274)
  }
  base.box(tint, x, doorHead - 0.077, -0.145, w + 2 * rebate, 0.154, 0.378)
  d.box(0x43332a, x + half + 0.108, 1.423, 0.218, 0.161, 0.383, 0.068)
  for (let j = 0; j < 4; j++) panel(d, brass, x + half + 0.108, 1.313 + j * 0.073, 0.259, 0.115, 0.033)
  base.box(0x95816e, x, 0.039, 0.082, w + 0.173, 0.167, 0.838)
  base.box(0xc8b69b, x, 0.157, -0.041, w + 0.044, 0.103, 0.614)
}

function awning(d: Batch, x: number, y: number, width: number, tint: number, plain: boolean) {
  const count = plain ? 1 : 9
  const z = 1.305
  for (let i = 0; i < count; i++) {
    const u = x + (i / count - 0.5) * width,
      v = u + width / count
    const col = i % 2 ? 0xe9d7b4 : tint
    d.face(col, [u, y, 0.155], [v, y, 0.155], [v, y - 0.47, z], [u, y - 0.47, z])
    d.face(
      shade(col, 0.853),
      [u, y - 0.47, z],
      [v, y - 0.47, z],
      [v, y - 0.648, z],
      [(u + v) / 2, y - (plain ? 0.648 : 0.697), z],
      [u, y - 0.648, z],
    )
  }
  for (const s of [-1, 1]) {
    const u = x + s * (width / 2 - 0.082)
    d.pole(iron, [u, y - 1.111, 0.089], [u, y - 0.486, z], 0.027, 0.027, 4)
  }
  d.box(iron, x, y - 0.478, z - 0.032, width, 0.044, 0.06)
}

const spines = [0x534135, 0xb28a4f, 0x5d6958, 0x6d3431, 0x1d3439, 0xc3b795]

function display(b: Batch, d: Batch, x: number, w: number, frame: number, kind: number, j: number) {
  const l = x - w / 2,
    r = x + w / 2
  const lit = 0xffc177
  const tint = kind % 2 ? 0xbb8150 : 0xcda16c
  wash(b, 0x402c25, tint, [l, 0.48, -1.32], [r, 0.48, -1.32], [r, 2.497, -1.32], [l, 2.497, -1.32])
  panel(b, glass, x, 2.84, -0.145, w, 0.699)
  b.box(frame, x, 2.514, -0.032, w + 2 * rebate, 0.095, 0.309)
  b.box(frame, x, 0.519, -0.048, w + 2 * rebate, 0.103, 0.431)
  b.box(frame, x, 1.853, -0.041, 0.068, 2.664, 0.167)
  for (const dir of [-1, 1]) {
    b.box(frame, x + dir * (w / 2 - 0.064), 1.843, -0.03, 0.129, 2.685, 0.26)
    panel(d, brass, x + dir * w * 0.326, 2.831, -0.07, 0.04, 0.634)
    const u = x + dir * w * 0.252
    d.box(iron, u, 2.241, -0.76, 0.015, 0.586, 0.016)
    d.pole(0x966843, [u, 1.945, -0.76], [u, 2.123, -0.76], 0.206, 0.064, 8)
    d.pole(lit, [u, 1.891, -0.76], [u, 1.946, -0.76], 0.129, 0.167, 8)
  }
  b.box(wood, x, 0.671, -0.903, w - 0.128, 0.429, 0.556)
  const books = kind % 11 === 1 || kind % 11 === 5
  const shelves = books ? 3 : 1
  for (let row = 0; row < shelves; row++) {
    const y = 0.911 + row * 0.391
    d.box(0xad815a, x, y, -0.79, w - 0.086, 0.055, 0.637)
    const count = books ? 15 : 5
    for (let i = 0; i < count; i++) {
      const u = x + ((i + 0.5) / count - 0.5) * (w - 0.281)
      const h = 0.197 + 0.126 * Math.abs(Math.sin(j * 3.707 + i * 7.13 + row * 0.43))
      if (books) {
        const col = spines[(i * 5 + j + row) % spines.length] ?? wood
        panel(d, col, u, y + h / 2, -0.546, (w - 0.331) / count, h)
        panel(d, brass, u, y + 0.14, -0.54, (w - 0.817) / count, 0.021)
      } else {
        d.pole(i % 2 ? 0x835134 : 0x916345, [u, y + 0.024, -0.685], [u, y + h, -0.685], 0.091, 0.137, 7)
        d.pole(
          kind % 11 === 3 ? 0x5c7433 : 0xc9844c,
          [u, y + h, -0.685],
          [u - 0.077, y + h + 0.111 + h * 0.24, -0.685],
          0.132,
          0.067,
          6,
        )
      }
    }
  }
  d.box(sandstone, x + 0.374, 0.679, -0.431, 0.289, 0.187, 0.033)
  for (const h of [0.647, 0.711]) panel(d, wood, x + 0.374, h, -0.409, 0.217, 0.021)
}

function apartment(b: Batch, d: Batch, x: number, w: number, frame: number, style: number) {
  const l = x - w / 2,
    r = x + w / 2
  const tint = style % 3 ? 0x564f43 : 0xe3d2af
  wash(b, 0x283740, glass, [l, 0.829, -0.343], [r, 0.829, -0.343], [r, 3.189, -0.343], [l, 3.189, -0.343])
  for (let j = -1; j <= 1; j++) b.box(tint, x + j * (w / 2 - 0.037), 2.009, -0.277, 0.078, 2.359, 0.148)
  b.box(tint, x, 2.604, -0.281, w - 0.074, 0.086, 0.139)
  b.box(frame, x, 0.756, -0.003, w + 0.531, 0.149, 0.747)
  for (const s of [-1, 1]) {
    panel(d, shade(frame, 0.882), x + s * w * 0.391, 1.706, -0.322, w * 0.14, 1.684)
    if (style % 2 === 0) panel(d, tint, x + s * w * 0.252, 2.001, -0.268, 0.037, 2.328)
  }
  if (style % 3 === 1) {
    for (let i = 0; i < 10; i++) panel(d, iron, l + ((i + 0.5) * w) / 10, 1.096, 0.187, 0.033, 0.53)
    d.box(iron, x, 1.358, 0.188, w + 0.188, 0.058, 0.062)
  }
}

export function frontage(
  b: Batch,
  detail: Batch,
  width: number,
  bays: number,
  shop: boolean,
  frame: number,
  kind: number,
  cloth: number,
) {
  const bay = width / bays
  const tint = strip[kind % strip.length] ?? iron
  const stone = shade(frame, 0.93)
  const backing = shade(stone, 0.748)
  const end = shop ? 3.343 : 4.068
  const limit = width / 2 - longQuoin - 0.18
  const pier = (left: number, right: number) => {
    const u = (left + right) / 2
    panel(b, backing, u, (end - 0.62) / 2, 0, right - left, end + 0.62)
    b.box(0xa58c72, u, 0.025, 0.063, right - left - 2 * rebate, 0.824, 0.139)
    const edge = width / 2 - shortQuoin
    ashlar(detail, stone, Math.max(left, -edge), Math.min(right, edge), 0.437, end, 0, shop ? 7 : 9, 0.911)
  }
  let previous = -width / 2
  for (let i = 0; i < bays; i++) {
    const center = (i + 0.5) * bay - width / 2
    const door = i === Math.floor(bays / 2)
    const half = Math.min(bay - 0.794, door ? 1.768 : shop ? 2.594 : 1.743 + 0.084 * (kind % 4)) / 2
    const left = Math.max(-limit, center - half),
      right = Math.min(limit, center + half)
    const x = (left + right) / 2,
      w = right - left
    pier(previous, left)
    previous = right
    const bottom = door ? 0.174 : shop ? 0.48 : 0.829
    const top = door && !shop ? doorHead : 3.188
    const trim = door && !shop ? 0.214 : 0.17
    const back = shop && !door ? -1.32 : -0.343
    for (const s of [-1, 1]) {
      const a = x + s * (w * 0.5 + trim / 2)
      jamb(b, shop ? tint : frame, s < 0 ? left : right, s, trim, bottom, top, back)
      b.box(shop ? shade(tint, 1.12) : stone, a, top - 0.092, 0.096, trim + 0.115, 0.173, 0.261)
    }
    panel(b, backing, x, bottom / 2 - 0.31, 0, w, bottom + 0.62)
    if (!door) ashlar(detail, stone, x - w / 2, x + w / 2, 0.023, bottom, 0, shop ? 1 : 2, 0.836)
    const head = door && !shop
    if (!head) {
      panel(b, backing, x, (top + end) / 2, 0, w, end - top)
      const bearing = -0.047,
        lip = 0.201
      b.box(shop ? tint : stone, x, top + 0.091, (bearing + lip) / 2, w + 2 * trim, 0.182, lip - bearing)
      b.face(0x605141, [left, top, bearing], [right, top, bearing], [right, top, back], [left, top, back])
      if (!shop) {
        ashlar(detail, frame, x - w / 2, x + w / 2, top + 0.186, end, 0, 2, 0.771)
        detail.box(frame, x, top + 0.135, 0.202, 0.221, 0.31, 0.204, 0, 1.44)
      }
    } else fanlight(b, detail, x, top, w, stone)
    if (door) {
      entry(b, detail, x, w, shop ? tint : kind % 2 ? wood : 0x3e4744)
      if (shop) panel(b, glass, x, 3.03, -0.192, w, 0.326)
    } else if (shop) display(b, detail, x, w, tint, kind, i)
    else apartment(b, detail, x, w, frame, kind)
    if (shop && kind % 4 !== 1) awning(detail, center, 3.362, bay - 0.127, cloth, kind % 4 === 2)
  }
  pier(previous, width / 2)
  if (shop) {
    panel(b, tint, 0, (end + 4.061) / 2, 0, width, 4.061 - end)
    detail.box(brass, 0, 3.358, 0.186, width - 0.728, 0.048, 0.356)
  }
}
