import {
  approach,
  avenue,
  boulevard,
  elevation,
  pointAt,
  type RoadPoint,
  shortWay,
} from '../../simulation/streets.ts'
import { Batch, type Point, shade } from '../../world/mesh.ts'
import type { District } from '../district.ts'
import { ashlar, panel } from './stone.ts'

const sand = 0xcbb397
const coping = 0xead6ac
const iron = 0x263839

function court(b: Batch, path: RoadPoint[], side: number, start: number, end: number, reach: number) {
  const steps = Math.ceil((end - start) / 2.75)
  const edge = (i: number, d: number, drop = 0): Point => {
    const p = pointAt(path, start + ((end - start) * i) / steps, side * d)
    return [p.x, elevation(p.x, p.z) + 0.134 - drop, p.z]
  }
  for (let i = 0; i < steps; i++) {
    const a = edge(i, 10.214),
      c = edge(i + 1, 10.214),
      d = edge(i + 1, reach),
      e = edge(i, reach)
    b.face(0xb7a58d, a, c, d, e)
    b.face(0x75624e, e, d, edge(i + 1, reach, 1.15), edge(i, reach, 1.15))
    if (i === 0) b.face(sand, a, e, edge(i, reach, 1.15), edge(i, 10.214, 1.15))
    if (i === steps - 1) b.face(sand, c, d, edge(i + 1, reach, 1.15), edge(i + 1, 10.214, 1.15))
  }
}

function gatepost(b: Batch, x: number, height: number) {
  b.box(sand, x, height * 0.5 - 0.2, 0, 0.533, height + 0.4, 0.526)
  b.box(0x97795a, x, 0.214, 0, 0.644, 0.592, 0.63)
  b.box(0x867159, x, height - 0.164, 0, 0.573, 0.127, 0.563)
  b.box(coping, x, height + 0.034, 0, 0.71, 0.126, 0.697)
  b.box(sand, x, height + 0.176, 0, 0.628, 0.163, 0.632, 0, 0.548)
}

function fence(b: Batch, d: Batch, x: number, width: number, h: number, gate: boolean) {
  for (const y of [h + 0.116, h + 0.817]) b.box(iron, x, y, 0, width + 0.042, 0.056, 0.056)
  const count = Math.ceil(width / 0.173)
  for (let i = 0; i < count; i++) {
    const u = x + ((i + 0.5) / count - 0.5) * width
    const top = h + 0.946 + (gate ? 0.249 * Math.sin((i / count) * Math.PI) : 0)
    panel(d, iron, u, (h + top) / 2 + 0.026, 0.009, 0.033, top - h - 0.052)
    d.face(0x514839, [u - 0.045, top, 0], [u, top + 0.125, 0], [u + 0.045, top, 0], [u, top - 0.057, 0])
  }
}

function garden(city: District, path: RoadPoint[], s: number, side: number, span: number, gate: boolean) {
  const a = pointAt(path, s, side * 11.186)
  const b = new Batch(),
    d = new Batch()
  const w = span / 2,
    inner = gate ? 1.576 : 0
  gatepost(b, -w, 1.851)
  gatepost(b, w, 1.851)
  if (gate) {
    for (const dir of [-1, 1]) {
      gatepost(b, inner * dir, 2.622)
      b.box(iron, dir * 0.043, 1.092, 0, 0.076, 2.174, 0.086)
      b.box(0x39464a, dir * 0.652, 0.426, 0, 1.27, 0.617, 0.047)
      panel(d, 0x445752, dir * 0.652, 0.431, 0.041, 1.118, 0.463)
      d.box(0xb88857, dir * 0.102, 1.027, 0.063, 0.104, 0.126, 0.08)
    }
    fence(b, d, 0, inner * 2 - 0.51, 0.68, true)
  } else gatepost(b, 0, 1.881)
  for (const dir of [-1, 1]) {
    const x = (dir * (inner + w)) / 2
    const width = w - inner
    b.box(0x877363, x, -0.162, 0, width, 1.84, 0.354)
    b.box(coping, x, 0.821, 0, width, 0.134, 0.453)
    ashlar(d, sand, x - width / 2, x + width / 2, 0.042, 0.755, 0.177, 3, 0.598)
    fence(b, d, x, width - 0.478, 0.864, false)
    const n = Math.ceil(width / 0.58)
    for (let j = 0; j < n; j++) {
      const u = x + ((j + 0.5) / n - 0.5) * width
      const rise = 0.146 * Math.sin(61 * u)
      b.box(
        shade(0x475c34, 0.986 + rise),
        u,
        0.218,
        -0.874,
        width / n + 0.166,
        2.004 + rise,
        1.007,
        rise,
        0.867,
      )
      for (let k = 0; k < 5; k++) {
        const t = u + k * 0.13 - 0.253
        const v = 1.18 + rise * 0.373
        const col = shade(k % 2 ? 0x71813d : 0x617038, 0.939 + 0.224 * Math.cos(49.48 * t))
        d.face(
          col,
          [t - 0.194, v - 0.366, -0.298],
          [t + 0.166, v - 0.301, -0.272],
          [t + 0.107, v + 0.089 + 0.143 * Math.cos(5.89 * t), -0.336],
          [t, v + 0.039, -0.671],
        )
      }
    }
  }
  for (const mesh of [b, d]) {
    for (let i = 0; i < mesh.p.length; i += 3) {
      const p = pointAt(path, s - side * (mesh.p[i] ?? 0), side * (11.186 - (mesh.p[i + 2] ?? 0)))
      mesh.p[i] = p.x - a.x
      mesh.p[i + 1] = (mesh.p[i + 1] ?? 0) + elevation(p.x, p.z)
      mesh.p[i + 2] = p.z - a.z
    }
    city.place(mesh, a.x, 0.134, a.z, 0, mesh === d)
  }
}

export function courtyards(city: District) {
  const paving = new Batch()
  for (const [path, s, side, span, gate] of [
    [approach, 219.7, -1, 11.1, true],
    [approach, 283, -1, 11.8, false],
    [approach, 294, 1, 10.7, false],
    [boulevard, 23, -1, 19.9, false],
    [shortWay, 49.8, -1, 10.4, true],
    [shortWay, 112.3, 1, 14.55, false],
    [avenue, 258, -1, 10.7, false],
    [avenue, 1035.6, -1, 10.8, true],
    [avenue, 1066.4, 1, 10.8, true],
    [avenue, 1203.8, 1, 21.3, true],
    [avenue, 1196.6, -1, 11.4, false],
    [avenue, 1210, -1, 14.4, true],
    [avenue, 1225.8, -1, 15.6, false],
  ] as const) {
    garden(city, path, s, side, span, gate)
    court(paving, path, side, s - span / 2, s + span / 2, 14.41)
  }
  court(paving, avenue, -1, 901.46, 1002, 31.024)
  court(paving, avenue, 1, 902.451, 947.139, 30.68)
  court(paving, avenue, 1, 962.1, 996.35, 18.39)
  court(paving, avenue, 1, 1085.4, 1141.35, 30.13)
  const uv: number[] = []
  for (let j = 0; j < paving.p.length; j += 3) uv.push(120 + (paving.p[j] ?? 0), paving.p[j + 2] ?? 0)
  city.add('Cours · pierre bleue', paving, city.light.sidewalk, 455, false, city.detail, uv)
}
