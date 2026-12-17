import { gzipSync } from 'node:zlib'
import { calculateNormals } from 'playcanvas'
import {
  armLength,
  flexBit,
  lampOffset,
  lampY,
  lampZ,
  mastInset,
  pivotY,
} from '../../src/bangkok/crossing.ts'
import { finish as f } from '../../src/bangkok/geometry.ts'
import { crossingSetback } from '../../src/simulation/avenue.ts'
import { Batch, type Point, shade } from '../../src/world/mesh.ts'
import { size, type Tile, tiles } from './crossing-layout.ts'

const black = 0x262832,
  iron = 0x464953,
  zinc = 0x93969a,
  edge = 0xbcb8ae,
  oxide = 0x864628,
  amber = 0xe09224
const { cos, sin, PI } = Math

class Part extends Batch {
  uv: number[] = []
  kind: number = f.metal
  use(kind: number) {
    this.kind = kind
    return this
  }
  override point(p: Point, c: number) {
    const i = super.point(p, c)
    this.colors[4 * i + 3] = this.kind
    this.uv.push(0, 0)
    return i
  }
  painted(p: Point, tile: Tile, u: number, v: number, tint = 0xffffff) {
    const i = this.point(p, tint)
    this.uv[2 * i] = (tile[0] + u * tile[2]) / size
    this.uv[2 * i + 1] = (tile[1] + v * tile[3]) / size
    return i
  }
  // Facing the approaching rider (+Z). The sign blades rotate about their shared rivet.
  plate(
    tile: Tile,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    angle = 0,
    kind: number = f.crossing,
  ) {
    const local = (u: number, v: number): Point => [
      x + cos(angle) * u - sin(angle) * v,
      y + sin(angle) * u + cos(angle) * v,
      z,
    ]
    this.use(kind)
    const i = this.painted(local(-w / 2, -h / 2), tile, 0, 1)
    this.painted(local(w / 2, -h / 2), tile, 1, 1)
    this.painted(local(w / 2, h / 2), tile, 1, 0)
    this.painted(local(-w / 2, h / 2), tile, 0, 0)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    this.use(f.metal)
  }
  rim(x: number, y: number, z: number, r: number, depth: number, c: number, sides = 16) {
    this.use(f.metal).pole(c, [x, y, z], [x, y, z + depth], r, r, sides)
  }
  bolt(x: number, y: number, z: number, r = 0.014) {
    this.rim(x, y, z, r * 1.35, 0.008, iron, 8)
    this.rim(x, y, z + 0.006, r, 0.014, edge, 6)
  }
  cable(points: Point[], r = 0.014, c = black) {
    this.use(f.matte)
    let prev: Point | undefined
    for (const p of points) {
      if (prev) this.pole(c, prev, p, r, r, 5)
      prev = p
    }
    this.use(f.metal)
  }
  lens(x: number, y: number, z: number, r: number, side: number, sides = 24) {
    this.use(side < 0 ? f.leftLens : f.rightLens)
    const tile = r > 0.1 ? tiles.lens : tiles.marker
    const centre = this.painted([x, y, z + 0.12 * r], tile, 0.5, 0.5)
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * PI) / sides
      this.painted([x + r * cos(a), y + r * sin(a), z], tile, 0.5 + cos(a) / 2, 0.5 - sin(a) / 2)
      this.indices.push(centre, centre + i + 1, centre + ((i + 1) % sides) + 1)
    }
    this.use(f.metal)
  }
}

function warning(b: Part, side: number) {
  const x = side * lampOffset,
    y = lampY,
    z = lampZ - crossingSetback
  b.pole(iron, [x, y, z - 0.44], [x, y, z - 0.2], 0.112, 0.213, 16)
  b.rim(x, y, z - 0.216, 0.311, 0.024, zinc, 32)
  b.rim(x, y, z - 0.197, 0.304, 0.014, black, 32)
  b.rim(x, y, z - 0.187, 0.236, 0.138, iron, 24)
  b.rim(x, y, z - 0.056, 0.232, 0.035, 0x15161a, 24)
  b.rim(x, y, z - 0.026, 0.198, 0.019, 0x5c514b, 24)
  b.rim(x, y, z - 0.014, 0.177, 0.012, 0x170e13, 24)
  b.lens(x, y, z, 0.161, side)
  for (const s of [-1, 1]) {
    b.bolt(x + s * 0.262, y, z - 0.185, 0.012)
    b.box(zinc, x + s * 0.232, y, z - 0.093, 0.026, 0.074, 0.082)
  }
  b.bolt(x, y - 0.26, z - 0.185, 0.013)
  // The cutaway visor is open underneath and catches a dull rim of sky.
  function visor(t: number, depth: number): Point {
    const a = PI * (0.012 + t * 0.976)
    const r = 0.207 + depth * 0.008
    return [x + r * cos(a), y + r * sin(a), z - 0.034 + depth * (0.074 + 0.124 * sin(a))]
  }
  for (let i = 0; i < 16; i++) {
    const u = i / 16,
      v = (i + 1) / 16
    b.face(shade(0x31343c, 0.75 + 0.48 * sin(PI * u)), visor(u, 0), visor(v, 0), visor(v, 1), visor(u, 1))
    b.face(0x898582, visor(u, 0.92), visor(v, 0.92), visor(v, 1.01), visor(u, 1.01))
  }
}

function post() {
  const b = new Part()
  const z = -mastInset
  b.use(f.cement).box(0xa6a19a, 0, 0.094, -0.477, 0.97, 0.188, 1.04, 0, 0.97)
  b.use(f.metal).box(iron, 0, 0.206, -0.443, 0.804, 0.052, 0.891)
  for (const x of [-0.351, 0.351]) {
    for (const q of [-0.84, -0.064]) b.pole(zinc, [x, 0.215, q], [x, 0.284, q], 0.032, 0.032, 6)
  }
  const r = 0.091
  b.pole(iron, [0, 0.2, z], [0, 1.1, z], 0.133, r, 12)
  b.use(f.crossing)
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8,
      c = ((i + 1) * PI) / 8
    const j = b.painted([r * cos(a), 0.88, z + r * sin(a)], tiles.mast, 0, i / 16)
    b.painted([r * cos(a), 4.94, z + r * sin(a)], tiles.mast, 1, i / 16)
    b.painted([r * cos(c), 4.94, z + r * sin(c)], tiles.mast, 1, (i + 1) / 16)
    b.painted([r * cos(c), 0.88, z + r * sin(c)], tiles.mast, 0, (i + 1) / 16)
    b.indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  b.use(f.metal)
  for (const h of [1.32, 1.42, 1.88, 2.38, 2.733, 2.876, 3.54, 4.18, 4.762]) {
    b.pole(zinc, [0, h, z], [0, h + 0.046, z], 0.108, 0.108, 12)
    b.box(iron, -0.094, h + 0.021, z, 0.071, 0.059, 0.084)
  }
  b.pole(black, [0, 4.836, z], [0, 4.885, z], 0.172, 0.172, 16)
  b.pole(iron, [0, 4.877, z], [0, 4.98, z], 0.133, 0.146, 16)
  b.pole(0x9c988b, [0, 4.98, z], [0, 5.08, z], 0.171, 0.086, 16)
  b.pole(black, [0, 5.078, z], [0, 5.116, z], 0.033, 0.033, 8)
  b.pole(zinc, [0, 3.235, z], [0, 3.406, z], 0.167, 0.157, 12)
  b.box(iron, 0, lampY + 0.037, z + 0.061, 1.146, 0.075, 0.123)
  b.box(black, 0, lampY + 0.085, z + 0.061, 1.18, 0.022, 0.138)
  b.box(zinc, 0, lampY, z + 0.185, 0.254, 0.244, 0.184)
  b.plate(tiles.panel, 0, lampY, z + 0.28, 0.245, 0.228)
  for (const s of [-1, 1]) {
    warning(b, s)
    b.cable([
      [0.15 * s, 2.76, z],
      [0.2 * s, 2.59, z - 0.026],
      [0.31 * s, 2.55, z - 0.053],
      [0.442 * s, 2.672, z],
    ])
  }
  b.cable([
    [0.107, 1.15, z],
    [0.107, 2.66, z],
    [0.262, 2.739, z],
  ])
  // Triangular locomotive plate.
  b.box(zinc, 0, 1.938, z + 0.118, 0.118, 0.49, 0.134)
  b.box(iron, 0, 3.94, z + 0.118, 0.157, 0.491, 0.145)
  const plateZ = z + 0.198
  b.use(f.crossing)
  const p = b.painted([-0.409, 1.62, plateZ], tiles.train, 0, 1)
  b.painted([0.409, 1.62, plateZ], tiles.train, 1, 1)
  b.painted([0, 2.346, plateZ], tiles.train, 0.5, 0)
  b.indices.push(p, p + 1, p + 2)
  b.use(f.metal)
  const backZ = plateZ - 0.017
  b.face(zinc, [-0.409, 1.62, backZ], [0.409, 1.62, backZ], [0, 2.346, backZ])
  for (const s of [-1, 1]) {
    const x = 0.409 * s
    b.face(iron, [x, 1.62, plateZ], [0, 2.346, plateZ], [0, 2.346, backZ], [x, 1.62, backZ])
    const turn = (s * PI) / 6
    const front = z + 0.237 + s * 0.033
    b.box(zinc, 0, 3.94, front - 0.056, 0.16, 0.19, 0.04)
    for (const dir of [-1, 1]) {
      const x = dir * 1.173 * cos(turn),
        y = dir * 1.173 * sin(turn)
      const u = -0.168 * sin(turn),
        v = 0.168 * cos(turn)
      b.face(
        0xafa99a,
        [x - u, 3.94 + y - v, front],
        [x + u, 3.94 + y + v, front],
        [x + u, 3.94 + y + v, front - 0.047],
        [x - u, 3.94 + y - v, front - 0.047],
      )
      b.face(
        dir < 0 ? 0x63554c : edge,
        [-x + dir * u, 3.94 - y + dir * v, front],
        [x + dir * u, 3.94 + y + dir * v, front],
        [x + dir * u, 3.94 + y + dir * v, front - 0.047],
        [-x + dir * u, 3.94 - y + dir * v, front - 0.047],
      )
      b.bolt(x * 0.955, 3.94 + y * 0.955, front, 0.014)
      b.bolt(x * 0.247, 3.94 + y * 0.247, front, 0.018)
    }
    b.plate(tiles.steel, 0, 3.94, front - 0.047, 2.346, 0.336, turn)
    b.plate(tiles.cross, 0, 3.94, front, 2.346, 0.336, turn)
  }
  b.rim(0, 3.94, z + 0.269, 0.092, 0.025, 0x565250)
  b.bolt(0, 3.94, z + 0.291, 0.041)
  // Motor, service door, hinges, cable gland and drive shaft.
  b.box(amber, 0, 0.801, -0.505, 0.637, 1.145, 0.564)
  b.box(0x5e3714, 0, 0.78, -0.22, 0.574, 1.006, 0.019)
  b.plate(tiles.cabinet, 0, 0.78, -0.209, 0.559, 0.977)
  b.box(oxide, 0, 1.366, -0.51, 0.713, 0.038, 0.572)
  b.box(0xecad34, 0, 1.416, -0.51, 0.728, 0.066, 0.588)
  for (const s of [-1, 1]) {
    b.box(zinc, s * 0.291, 0.812, -0.227, 0.036, 1.09, 0.059)
    for (let j = 0; j < 5; j++) b.box(iron, s * 0.321, 1.019 + j * 0.045, -0.511, 0.022, 0.021, 0.292)
  }
  for (const sign of [-1, 1]) {
    const x = sign * 0.32
    b.use(f.crossing)
    const side = b.painted([x, 0.276, -0.767], tiles.steel, 0, 1, amber)
    b.painted([x, 0.276, -0.223], tiles.steel, 1, 1, amber)
    b.painted([x, 1.341, -0.223], tiles.steel, 1, 0, amber)
    b.painted([x, 1.341, -0.767], tiles.steel, 0, 0, amber)
    b.indices.push(side, side + 1, side + 2, side, side + 2, side + 3)
    b.use(f.metal)
    for (const z of [-0.696, -0.297]) b.box(0xbb711e, sign * 0.323, 0.62, z, 0.018, 0.57, 0.034)
  }
  for (const h of [0.461, 0.97]) {
    b.box(black, -0.281, h, -0.203, 0.084, 0.069, 0.046)
    b.box(zinc, -0.274, h, -0.18, 0.068, 0.048, 0.022)
  }
  b.box(iron, 0.219, 0.692, -0.209, 0.082, 0.172, 0.029)
  b.box(zinc, 0.217, 0.69, -0.183, 0.031, 0.116, 0.043)
  b.rim(0, pivotY, -0.237, 0.172, 0.139, iron)
  b.rim(0, pivotY, -0.099, 0.119, 0.052, zinc)
  return b
}

function boom() {
  const b = new Part()
  b.box(iron, -0.176, 0, 0, 1.376, 0.153, 0.12)
  b.box(0x675f56, -0.777, 0, 0, 0.42, 0.353, 0.246)
  for (const x of [-0.95, -0.836, -0.721, -0.606]) b.box(black, x, 0, 0, 0.038, 0.365, 0.26)
  b.plate(tiles.collar, -0.781, 0, 0.137, 0.433, 0.142)
  b.box(zinc, 0.087, 0, 0, 0.694, 0.226, 0.148)
  b.plate(tiles.steel, 0.084, 0, 0.077, 0.674, 0.204)
  b.rim(0, 0, 0.081, 0.155, 0.032, black)
  b.rim(0, 0, 0.107, 0.131, 0.027, 0x948b7f)
  b.rim(0, 0, 0.133, 0.088, 0.014, iron)
  b.bolt(0, 0, 0.145, 0.053)
  for (let i = 0; i < 6; i++) b.bolt(cos((i * PI) / 3) * 0.108, sin((i * PI) / 3) * 0.108, 0.132, 0.012)
  const flexible = b.colors.length
  const span = armLength / 6
  for (let i = 0; i < 6; i++) {
    const x = (i + 0.5) * span
    b.box(i % 2 ? edge : 0xc2bdb2, x, 0, 0, span, 0.169, 0.117)
    b.plate(i % 2 ? tiles.tip : tiles.arm, x, 0, 0.061, span, 0.151)
    b.plate(tiles.arm, x, 0, -0.061, span, 0.151)
    b.box(zinc, x - span * 0.5 + 0.024, 0, 0, 0.048, 0.18, 0.143)
    for (const dir of [-1, 1]) {
      b.box(dir > 0 ? 0xc2b9ae : 0x544d4c, x, dir * 0.082, 0, span, 0.012, 0.13)
      b.bolt(x - span * 0.5 + 0.024, dir * 0.056, 0.068, 0.009)
    }
    const xx = i * span
    b.cable(
      [
        [xx, -0.085, 0],
        [xx + 0.6, -0.109, 0],
        [x, -0.118, 0],
        [xx + 1.53, -0.105, 0],
        [xx + span, -0.085, 0],
      ],
      0.008,
    )
    for (const dir of [-1, 1]) {
      const centre = x + 0.51 * dir
      b.box(0x681b1b, centre, 0, 0.065, 0.081, 0.05, 0.01)
      b.use(f.matte).box(dir < 0 ? 0xf62c20 : 0xffe6bf, centre, 0, 0.073, 0.068, 0.034, 0.012)
      b.use(f.metal)
    }
  }
  for (const [j, x] of [3.1, 7.15, 11.86].entries()) {
    b.box(black, x, 0, 0, 0.11, 0.188, 0.151)
    b.box(zinc, x, 0.1, 0, 0.196, 0.037, 0.131)
    b.rim(x, 0.176, -0.051, 0.084, 0.106, iron)
    b.rim(x, 0.176, 0.055, 0.075, 0.012, black)
    b.lens(x, 0.176, 0.069, 0.061, j === 1 ? 1 : -1, 12)
    b.bolt(x, -0.038, 0.071)
  }
  for (const x of [0.341, 0.481, armLength - 0.046]) {
    b.box(iron, x, 0, 0, 0.092, 0.197, 0.158)
    b.box(zinc, x, 0, 0.077, 0.075, 0.174, 0.013)
    for (const y of [-0.059, 0.059]) b.bolt(x, y, 0.083)
  }
  // Reserve the high bit for vertices that move with the flexible arm, including its lights and cable.
  for (let i = flexible + 3; i < b.colors.length; i += 4) b.colors[i] = (b.colors[i] ?? 0) | flexBit
  return b
}

function tracks() {
  const b = new Part()
  b.use(f.matte).box(0x373243, 0, 0.005, 0, 173, 0.011, 4.47)
  for (let j = -64; j <= 64; j++) if (Math.abs(j) >= 13) b.box(0x76615b, j, 0.017, 0, 0.284, 0.053, 3.26)
  for (const side of [-1, 1]) {
    b.use(f.metal).box(0xafa79f, 0, 0.033, 0.69 * side, 177, 0.049, 0.093)
    b.box(0x12141d, 0, 0.019, 0.576 * side, 177, 0.041, 0.09)
    for (let j = 0; j < 10; j++) {
      const x = side * (14.3 + j * 3.47)
      for (const dir of [-1, 1]) {
        b.box(iron, x, 0.616, dir * 3.55, 0.093, 1.308, 0.094)
        b.box(zinc, x, 1.206, dir * 3.55, 3.61, 0.09, 0.082)
      }
    }
  }
  return b
}

function build() {
  const bytes: Buffer[] = []
  const bufferViews: { buffer: number; byteOffset: number; byteLength: number }[] = []
  const accessors: {
    bufferView: number
    componentType: number
    type: string
    count: number
    normalized?: boolean
    min?: number[]
    max?: number[]
  }[] = []
  let length = 0
  function channel(data: Float32Array | Uint8Array | Uint16Array, size: number, position = false) {
    const chunk = Buffer.from(data.buffer)
    const view = bufferViews.push({ buffer: 0, byteOffset: length, byteLength: chunk.length }) - 1
    const pad = -chunk.length & 3
    bytes.push(chunk, Buffer.alloc(pad))
    length += chunk.length + pad
    const componentType = data instanceof Float32Array ? 5126 : data instanceof Uint16Array ? 5123 : 5121
    const type = size === 1 ? 'SCALAR' : `VEC${size}`
    const bounds = (initial: number, fn: (a: number, b: number) => number) => {
      const result = [initial, initial, initial]
      for (const [i, x] of data.entries()) result[i % 3] = fn(result[i % 3] ?? initial, x)
      return result
    }
    return (
      accessors.push({
        bufferView: view,
        componentType,
        type,
        count: data.length / size,
        ...(componentType === 5121 ? { normalized: true } : {}),
        ...(position ? { min: bounds(Infinity, Math.min), max: bounds(-Infinity, Math.max) } : {}),
      }) - 1
    )
  }
  const meshes = Object.entries({ Mast: post(), Arm: boom(), Tracks: tracks() }).map(([name, b]) => {
    if (b.p.length / 3 > 65535) throw new Error(`${name} needs wider indices`)
    const n = calculateNormals(b.p, b.indices)
    if (!n.every(Number.isFinite)) throw new Error('Invalid normal')
    const attributes = {
      POSITION: channel(new Float32Array(b.p), 3, true),
      NORMAL: channel(new Float32Array(n), 3),
      COLOR_0: channel(new Uint8Array(b.colors), 4),
      TEXCOORD_0: channel(new Float32Array(b.uv), 2),
    }
    console.log(name, b.p.length / 3, 'vertices', b.indices.length / 3, 'triangles')
    return { name, primitives: [{ attributes, indices: channel(new Uint16Array(b.indices), 1) }] }
  })
  const nodes = meshes.map(({ name }, mesh) => ({ name, mesh }))
  const json = JSON.stringify({
    asset: { version: '2.0', generator: 'game/assets/scripts/crossing.ts' },
    scenes: [{ nodes: [0, 1, 2] }],
    scene: 0,
    nodes,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: length }],
  })
  const header = Buffer.from(json.padEnd((json.length + 3) & ~3, ' '))
  const words = (...values: number[]) => Buffer.from(new Uint32Array(values).buffer)
  return Buffer.concat([
    words(0x46546c67, 2, 28 + header.length + length, header.length, 0x4e4f534a),
    header,
    words(length, 0x004e4942),
    ...bytes,
  ])
}
const file = process.argv[2]
if (!file) throw new Error('Supply crossing model output path')
await Bun.write(file, gzipSync(build(), { level: 9 }))
