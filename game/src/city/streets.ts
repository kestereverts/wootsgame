import { approachWidths } from '../simulation/approaches.ts'
import type { BusView } from '../simulation/bus.ts'
import { signalState, signalZ } from '../simulation/bus.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import {
  approach,
  avenue,
  bay,
  boulevard,
  bridgeEnd,
  bridgeStart,
  elevation,
  halfRoad,
  offset,
  pointAt,
  type RoadPoint,
  roadDistance,
  roadLength,
  shortWay,
  stopBox,
  stops,
  streets,
} from '../simulation/streets.ts'
import { Batch, draw, only, type Point, shade } from '../world/mesh.ts'
import { signCase } from '../world/signs.ts'
import type { District } from './district.ts'
import type { Lettering } from './lettering.ts'
import { stopDetails } from './stop-details.ts'
import { staticSections } from './visible.ts'

function value(p: RoadPoint, side: number, y: number, d = 0): Point {
  const a = offset(p, side, d)
  return [a.x, elevation(a.x, a.z) + y, a.z]
}
function strip(
  b: Batch,
  color: number,
  a: RoadPoint,
  c: RoadPoint,
  left: number,
  right: number,
  h: number,
  rise = h,
) {
  b.face(color, value(a, left, h), value(a, right, rise), value(c, right, rise), value(c, left, h))
}
function line(
  b: Batch,
  color: number,
  p: RoadPoint,
  side: number,
  d: number,
  w: number,
  l: number,
  h = 0.018,
) {
  b.face(
    color,
    value(p, side - w / 2, h, d - l / 2),
    value(p, side + w / 2, h, d - l / 2),
    value(p, side + w / 2, h, d + l / 2),
    value(p, side - w / 2, h, d + l / 2),
  )
}
function curbHeight(x: number, z: number) {
  for (const stop of stops) if (Math.hypot(x - stop.x, z - stop.z) < 19) return stop.height
  return 0.155
}
function besideBridge(p: RoadPoint) {
  return Math.abs(p.z + 254) < 1 && p.x >= bridgeStart && p.x <= bridgeEnd
}
// Both roads own the outer pavement. Trim the inner kerbs to the crossing point and
// taper the paving to the common bisector where they meet.
function spare(path: RoadPoint[], point: RoadPoint, side: number, extra = 0) {
  const p = offset(point, side + extra * Math.sign(side))
  return roadDistance(p.x, p.z, undefined, path) - halfRoad - extra
}
function tip(path: RoadPoint[], a: RoadPoint, b: RoadPoint, side: number) {
  let l = 0,
    r = 1
  const p = { ...a }
  for (let k = 0; k < 14; k++) {
    const t = (l + r) / 2
    p.x = a.x + (b.x - a.x) * t
    p.z = a.z + (b.z - a.z) * t
    p.s = a.s + (b.s - a.s) * t
    p.h = a.h + Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)) * t
    if (spare(path, p, side) > 0) r = t
    else l = t
  }
  return p
}
function taper(path: RoadPoint[], point: RoadPoint, side: number, width: number) {
  if (spare(path, point, side, width) >= 0) return width
  let l = 0,
    r = width
  for (let k = 0; k < 12; k++) {
    const w = (l + r) * 0.5
    if (spare(path, point, side, w) > 0) l = w
    else r = w
  }
  return l
}
function stencil(b: Batch, p: RoadPoint) {
  const ochre = 0xffc460
  const x = -1.73
  const along = -5.936
  const glyphs = [
    ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
    ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  ]
  for (const [j, glyph] of glyphs.entries())
    for (const [row, bits] of glyph.entries()) {
      let start = -1
      for (let i = 0; i < 6; i++) {
        if (bits[i] === '1') {
          if (start < 0) start = i
        } else if (start >= 0) {
          line(
            b,
            ochre,
            p,
            x + (j - 1) * 0.753 + ((start + i - 1) * 0.5 - 2) * 0.12,
            along + (3 - row) * 0.368,
            (i - start) * 0.12,
            0.369,
            0.022,
          )
          start = -1
        }
      }
    }
}
function arrows(b: Batch, p: RoadPoint, side: number, turn: number) {
  const paint = 0xe6e1d3
  line(b, paint, p, side, -0.92, 0.166, 2.533)
  if (turn < 2)
    b.face(
      paint,
      value(p, side - 0.46, 0.026, 0.338),
      value(p, side, 0.026, 1.743),
      value(p, side + 0.46, 0.026, 0.338),
    )
  if (turn) {
    const u = turn < 0 ? -1 : 1
    const centre = side + u * 0.323
    line(b, paint, p, centre, 0.021, 0.681, 0.172, 0.028)
    b.face(
      paint,
      value(p, side + 0.586 * u, 0.028, -0.422),
      value(p, side + 1.415 * u, 0.028, 0.021),
      value(p, side + 0.586 * u, 0.028, 0.461),
    )
  }
}
function roadside() {
  return { paving: new Batch(), iron: new Batch(), markings: new Batch(), slabs: [] as number[] }
}

function installEdges(city: District, title: string, side: ReturnType<typeof roadside>) {
  return [
    city.add(`Pavements · ${title}`, side.paving, city.light.sidewalk, 900, false, city.rear, side.slabs),
    city.add(`Kerbs · ${title}`, side.iron, city.light.solid, 900, false, city.rear),
    city.add(`Markings · ${title}`, side.markings, city.light.paint, 900, false, city.rear),
  ].flatMap((entity) => entity?.render?.meshInstances ?? [])
}

export async function streetscape(city: District, signs: Lettering, next?: () => Promise<void>) {
  const rand = stream(speedrunSeed, 'Luxembourg paving')
  const tarmac = new Batch()
  const uv: number[] = []
  const shared = roadside(),
    original = roadside(),
    current = roadside()
  const { paving, markings, iron, slabs } = shared
  const common = [shared],
    versions = [original, current]
  for (const path of streets) {
    for (let i = 1; i < path.length; i++) {
      if (next && i % 96 === 0) await next()
      const a = path[i - 1],
        b = path[i]
      if (!a || !b) continue
      const ra = halfRoad + bay(a.x, a.z),
        rb = halfRoad + bay(b.x, b.z)
      const ha = curbHeight(a.x, a.z),
        hb = curbHeight(b.x, b.z)
      const roadH = path === boulevard ? 0.006 : 0
      tarmac.face(
        0x4e4b46,
        value(a, -halfRoad, roadH),
        value(a, ra, roadH),
        value(b, rb, roadH),
        value(b, -halfRoad, roadH),
      )
      uv.push(-halfRoad, a.s, ra, a.s, rb, b.s, -halfRoad, b.s)
      const first = a,
        last = b
      for (const direction of [-1, 1]) {
        let a = first,
          b = last
        const ea = direction < 0 ? -halfRoad : ra,
          eb = direction < 0 ? -halfRoad : rb
        const inner = (path === shortWay && direction < 0) || (path === boulevard && direction > 0)
        if (inner) {
          const u = spare(path, a, ea),
            v = spare(path, b, eb)
          if (u <= 0.001 && v <= 0.001) continue
          if (u <= 0.001) a = tip(path, a, b, ea)
          else if (v <= 0.001) b = tip(path, b, a, eb)
        }
        const width = besideBridge(a)
          ? 1.91
          : path === approach && direction === 1 && a.z < 91 && a.z > -119
            ? 1.75
            : 3.85
        const changed = direction > 0 && approachWidths.has(a) && approachWidths.has(b)
        const kerb = shade(0xe4cfad, 0.84 + rand() * 0.16)
        const start = ea,
          end = eb
        for (const surface of changed ? versions : common) {
          const { iron, paving, markings, slabs } = surface
          const ea = surface === current ? (approachWidths.get(a) ?? start) : start
          const eb = surface === current ? (approachWidths.get(b) ?? end) : end
          const wa = inner ? taper(path, a, ea, width) : width + (start - ea)
          const wb = inner ? taper(path, b, eb, width) : width + (end - eb)
          const edge = (x: number, y: number, p: RoadPoint, h: number) =>
            value(p, x + Math.min(p === a ? wa : wb, y) * direction, h)
          iron.face(
            0xb19d83,
            edge(ea, 0, a, -0.04),
            edge(ea, 0, a, ha - 0.028),
            edge(eb, 0, b, hb - 0.028),
            edge(eb, 0, b, -0.04),
          )
          iron.face(
            kerb,
            edge(ea, 0, a, ha - 0.028),
            edge(ea, 0.026, a, ha),
            edge(eb, 0.026, b, hb),
            edge(eb, 0, b, hb - 0.028),
          )
          iron.face(
            kerb,
            edge(ea, 0.026, a, ha),
            edge(ea, 0.257, a, ha),
            edge(eb, 0.257, b, hb),
            edge(eb, 0.026, b, hb),
          )
          paving.face(
            0xb5a490,
            edge(ea, 0.257, a, ha),
            edge(ea, wa, a, ha),
            edge(eb, wb, b, hb),
            edge(eb, 0.257, b, hb),
          )
          slabs.push(0, a.s, wa, a.s, wb, b.s, 0, b.s)
          iron.face(
            0x978370,
            edge(ea, wa, a, ha),
            edge(ea, wa, a, -0.82),
            edge(eb, wb, b, -0.82),
            edge(eb, wb, b, hb),
          )
          const rim = ea - direction * 0.235
          if (surface === current) {
            markings.face(
              0x302c30,
              value(a, ea - 0.19, 0.01),
              value(a, ea, 0.01),
              value(b, eb, 0.01),
              value(b, eb - 0.19, 0.01),
            )
            markings.face(
              0xe1d0ae,
              value(a, ea - 0.31, 0.017),
              value(a, ea - 0.23, 0.017),
              value(b, eb - 0.23, 0.017),
              value(b, eb - 0.31, 0.017),
            )
          } else if (Math.abs(ea - eb) < 0.01) {
            strip(markings, 0x353239, a, b, ea - direction * 0.19, ea, 0.01)
            strip(markings, 0xd3c4a4, a, b, rim - direction * 0.074, rim, 0.017)
          }
          if (i % 9 === 1 && wa > 0.58 && wb > 0.58) {
            const drain = surface === shared ? city.lot(a.x, a.z, true) : iron
            line(drain, 0x252327, a, ea - direction * 0.285, 0, 0.406, 0.716, 0.021)
            for (let j = 0; j < 10; j++)
              line(drain, 0x675e55, a, ea - direction * 0.285, j * 0.065 - 0.302, 0.38, 0.023, 0.024)
          }
        }
        if (path === approach && direction === 1 && a.z < 91 && a.z > -119) {
          const wall = city.lot(a.x, a.z)
          const high = (p: RoadPoint) => (p.z > 56 && (p.z < 72 || p.z > 78) ? 3.26 : 0.91)
          const foot = 8.12
          for (const [u, v, base, cap] of [
            [foot, foot, -0.38, 0],
            [foot + 0.5, foot + 0.5, -0.38, 0],
            [foot - 0.052, foot - 0.052, 0, 0.145],
            [foot - 0.052, foot + 0.56, 0.145, 0.145],
          ] as const) {
            const bottom = (p: RoadPoint) => (base < 0 ? base : high(p) + base)
            wall.face(
              cap ? 0xd4b992 : 0xb39a7d,
              value(a, u, bottom(a)),
              value(b, u, bottom(b)),
              value(b, v, high(b) + cap),
              value(a, v, high(a) + cap),
            )
          }
          if (i % 3 === 0 || Math.abs(high(a) - high(b)) > 1) {
            const [x, y, z] = value(a, foot + 0.23, high(a))
            wall.box(0xb59a74, x, y - 0.41, z, 0.674, 1.36, 0.61, a.h)
            wall.box(0xe6ca96, x, y + 0.31, z, 0.78, 0.126, 0.74, a.h)
          }
        }
      }
      if ((path !== boulevard || (a.s > 36 && b.s < roadLength(path) - 43)) && i % 3 === 0)
        strip(markings, 0xf5ebd6, a, b, -0.073, 0.073, 0.02)
      if (i % 21 === 5) {
        const patch = rand() * 3.5 + 0.5
        strip(markings, 0x38363c, a, b, patch, patch + 0.342, 0.012)
        strip(markings, 0x555259, a, b, patch + 0.018, patch + 0.33, 0.014)
      }
      if (i % 25 === 9) {
        const [x, y, z] = value(a, 1.41, 0.016)
        iron.pole(0x333237, [x, y - 0.013, z], [x, y + 0.006, z], 0.359, 0.359, 18)
        iron.pole(0x5b5753, [x, y + 0.006, z], [x, y + 0.009, z], 0.303, 0.303, 18)
        const tile = city.lot(x, z, true)
        for (let n = -4; n <= 4; n++) {
          const v = n * 0.062
          const r = Math.sqrt(0.285 * 0.285 - v * v)
          tile.box(0x363639, x, y + 0.012, z + v, r * 2, 0.004, 0.014)
          tile.box(0x463f39, x + v, y + 0.014, z, 0.012, 0.003, r * 2)
        }
      }
    }
  }
  if (next) await next()
  city.add('Carriageway', tarmac, city.light.asphalt, 900, false, city.rear, uv)
  city.add('Pavements', paving, city.light.sidewalk, 900, false, city.rear, slabs)
  const kerbs = city.add('Cut kerbs', iron, city.light.solid, 900, false, city.rear)
  staticSections(city.app, kerbs, iron, 3)
  if (next) await next()
  const detail = markings
  for (const stop of stops) {
    const p = stop.kerb
    stencil(markings, p)
    const tile = city.lot(p.x, p.z, true)
    const c = Math.cos(p.h),
      s = Math.sin(p.h)
    const [x, y, z] = value(p, 1.39, stop.height, 14.716)
    const signAngle = p.h
    tile.pole(0x253743, [x, y, z], [x, y + 2.681, z], 0.063)
    signCase(tile, 0x172b37, [x, y + 3.036, z], [2.3, 0.58, 0.122], [0.04, 0.065], signAngle)
    tile.box(0xf6c453, x, y + 3.466, z, 2.4, 0.15, 0.116, signAngle)
    signs.sign(`10   ${stop.name}`, x - s * 0.061, y + 3.036, z + c * 0.061, signAngle, 2.3, 0.58)
    for (const d of [9, -3]) {
      line(detail, 0xffc33f, p, -0.116, d, 0.23, 2.65, 0.026)
      for (let j = -4; j <= 4; j++)
        line(tile, 0xf3be46, p, 0.396, d + j * 0.23, 0.47, 0.168, stop.height + 0.008)
    }
    for (const t of [stopBox.start, stopBox.end]) {
      line(detail, 0xffc250, p, -1.746, t, 3.41, 0.105)
    }
    for (let t = stopBox.start + 1; t < stopBox.end; t += 2)
      line(detail, 0xfaca60, p, -stopBox.width, t, 0.104, 1.22)
    const shelter = offset(p, 3.015, 3.54)
    const base = elevation(shelter.x, shelter.z) + stop.height
    const local = new Batch()
    for (const u of [-2.84, -0.92, 0.92, 2.84]) {
      local.box(0x233541, u, 1.32, -0.61, 0.083, 2.64, 0.077)
      local.box(0x233541, u, 2.36, 0, 0.096, 0.082, 1.71)
    }
    local.box(0x1e3843, 0, 2.582, 0, 6.18, 0.196, 1.88)
    local.box(0xe9a235, 0, 2.54, 0.95, 6.15, 0.048, 0.036)
    local.box(0xffc65b, 0, 2.467, 0.59, 4.96, 0.024, 0.165)
    for (const pos of [-1.77, 0, 1.77]) local.box(0x1a2327, pos, 0.249, 0.05, 0.083, 0.498, 0.55)
    for (let i = 0; i < 5; i++) local.box(0x9d5730, 0, 0.531, i * 0.117 - 0.161, 4.18, 0.063, 0.099)
    signCase(local, 0x20404b, [2.6, 1.317, 0.13], [1.17, 1.93, 0.102], [0.13, 0.182], -Math.PI / 2, true)
    signCase(local, 0x314453, [0, 1.81, -0.65], [4.31, 0.41, 0.112], [0.66, 0.015])
    for (const direction of [-1, 1]) {
      const board = offset(p, 2.885, 0.94 + direction * 0.051)
      signs.board(stop.index, board.x, base + 1.317, board.z, p.h + (direction > 0 ? Math.PI : 0))
    }
    for (const k of [-1, 1]) {
      local.box(0xc48e45, 2.6, 1.319, k * 0.648 + 0.13, 0.126, 2.167, 0.051)
      local.box(0xc48e45, 2.6, 1.317 + k * 1.065, 0.13, 0.126, 0.055, 1.278)
    }
    for (let j = 0; j < 7; j++) local.box(0xba8542, -1.993 + 0.626 * j, 0.351, 0.286, 0.041, 0.506, 0.039)
    city.place(local, shelter.x, base, shelter.z, p.h + Math.PI / 2)
    signs.sign(
      stop.name,
      shelter.x + c * 0.594,
      base + 1.81,
      shelter.z + s * 0.594,
      p.h + Math.PI / 2,
      4.31,
      0.41,
    )
  }
  for (const s of [-135, 10]) {
    const p = { x: 535, z: s, h: Math.PI, s: 0 }
    for (let i = -6; i <= 6; i++) line(detail, 0xe8e0cb, p, i * 0.93, 0, 0.51, 3.48)
  }
  const signal = { x: 535, z: signalZ, h: Math.PI, s: 0 }
  line(detail, 0xfff4d2, signal, 3, 0, 5.64, 0.35)
  for (let i = -6; i <= 6; i++) line(detail, 0xe8e0cb, signal, i * 0.93, 4, 0.51, 3.48)
  const post = city.lot(535, signalZ)
  post.pole(0x233240, [527.6, -1.05, signalZ + 2], [527.6, 6.75, signalZ + 2], 0.109)
  post.pole(0x233240, [527.6, 6.75, signalZ + 2], [533, 6.75, signalZ + 2], 0.088)
  post.box(0x101a22, 532.3, 5.86, signalZ + 2, 0.85, 1.863, 0.43)
  const bulbs = ['red', 'amber', 'green'].map((state, i) => {
    const b = new Batch()
    b.pole(
      [0xff3611, 0xffac20, 0x3de7af][i] ?? 0,
      [532.3, 6.45 - i * 0.58, signalZ + 1.767],
      [532.3, 6.45 - i * 0.58, signalZ + 1.718],
      0.229,
      0.229,
      12,
    )
    // Share the street shader. Only the signal lenses use emissive vertex alpha.
    for (let n = 3; n < b.colors.length; n += 4) b.colors[n] = 0
    const entity = draw(city.app, `Feu ${state}`, b.mesh(city.app), city.light.solid, false)
    only(entity, city.detail)
    return { state, entity }
  })
  arrows(markings, pointAt(approach, roadLength(approach) - 8), 2.88, 1)
  arrows(markings, pointAt(shortWay, 18), 2.88, 0)
  arrows(markings, pointAt(boulevard, 45), 2.88, 0)
  const fork = pointAt(approach, roadLength(approach) - 20, -7.33)
  const forkY = elevation(fork.x, fork.z)
  const pole = city.lot(fork.x, fork.z)
  pole.pole(0x34404b, [fork.x, forkY, fork.z - 0.1], [fork.x, forkY + 4.8, fork.z - 0.1], 0.075)
  signs.sign('Boulevard  ↑', fork.x, forkY + 4.25, fork.z, 0, 4, 0.857, '#174069')
  signs.sign('Centre  →', fork.x, forkY + 3.31, fork.z, 0, 4, 0.857)
  for (const road of [shortWay, boulevard, avenue]) {
    for (let i = 4; i < road.length - 5; i++) {
      const a = road[i],
        b = road[i + 4]
      if (!a || !b) continue
      const turn = Math.sin(b.h - a.h)
      if (Math.abs(turn) < 0.175 || i % 4) continue
      const [x, y, z] = value(a, turn > 0 ? -7.22 : 7.22, 0.16)
      if (roadDistance(x, z) < 7.04) continue
      const tile = city.lot(x, z, true)
      const h = a.h + Math.sign(turn) * 0.33,
        c = Math.cos(h),
        s = Math.sin(h)
      tile.pole(0x393e3b, [x, y, z], [x, y + 1.85, z], 0.044)
      tile.box(0xf6edd7, x, y + 1.56, z, 1.05, 0.78, 0.081, h)
      for (const dir of [-1, 1])
        tile.pole(
          0xbc3524,
          [
            x - Math.sign(turn) * 0.256 * c - 0.075 * s,
            y + 1.56 + 0.294 * dir,
            z - Math.sign(turn) * 0.256 * s + 0.075 * c,
          ],
          [
            x + Math.sign(turn) * 0.216 * c - 0.075 * s,
            y + 1.56,
            z + Math.sign(turn) * 0.216 * s + 0.075 * c,
          ],
          0.078,
          0.078,
          5,
        )
    }
  }
  const markingsEntity = city.add('Platforms and lane paint', detail, city.light.paint, 900, false, city.rear)
  staticSections(city.app, markingsEntity, detail, 3)
  const legacy = installEdges(city, 'Original', original)
  const furniture = stopDetails(city, current.markings, current.iron)
  const revised = installEdges(city, 'Line 10', current)
  revised.push(...furniture)
  let active: boolean | undefined
  return (run: BusView) => {
    if (active !== run.revisedStops) {
      active = run.revisedStops
      for (const item of legacy) item.visible = !active
      for (const item of revised) item.visible = active
    }
    const phase = signalState(run.ticks)
    const visible = Math.hypot(run.x - 535, run.z - signalZ) < 140
    for (const b of bulbs) if (b.entity) b.entity.enabled = visible && phase === b.state
  }
}
