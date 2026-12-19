import { avenueParking, stationCoach, stationIsland } from '../simulation/approaches.ts'
import { doorZ, frontDoor, rearDoor } from '../simulation/passengers.ts'
import {
  approach,
  elevation,
  offset,
  pointAt,
  type RoadPoint,
  stopBox,
  stops,
} from '../simulation/streets.ts'
import { Batch, type Point } from '../world/mesh.ts'
import { signCase } from '../world/signs.ts'
import type { District } from './district.ts'

const porcelain = 0xffefca,
  enamel = 0x174962,
  brass = 0xe7a644,
  iron = 0x22343a

function at(p: RoadPoint, side: number, along: number, height: number): Point {
  const q = offset(p, side, along)
  return [q.x, elevation(q.x, q.z) + height, q.z]
}

function stripe(
  b: Batch,
  p: RoadPoint,
  color: number,
  x: number,
  z: number,
  u: number,
  v: number,
  width: number,
  height = 0.023,
) {
  const f = width / (2 * Math.hypot(u - x, v - z))
  const dx = (v - z) * f,
    dz = (x - u) * f
  b.face(
    color,
    at(p, x - dx, z - dz, height),
    at(p, x + dx, z + dz, height),
    at(p, u + dx, v + dz, height),
    at(p, u - dx, v - dz, height),
  )
}

function platform(paint: Batch, stone: Batch, stop: (typeof stops)[number]) {
  const p = stop.kerb
  const y = stop.height
  const { start, end, width } = stopBox
  // The longitudinal ribs and the transverse entrance strip follow the Luxembourg tactile layout.
  stripe(stone, p, 0x524c49, 0.86, start, 0.86, end, 0.378, y + 0.003)
  stripe(stone, p, 0xdfd2b6, 0.86, start, 0.86, end, 0.3, y + 0.006)
  for (let i = -2; i <= 2; i++) {
    const x = 0.86 + 0.061 * i
    stripe(stone, p, porcelain, x, start, x, end, 0.031, y + 0.009)
  }
  for (let i = start; i < end; i++) {
    stripe(stone, p, 0x80776a, 0.03, i, 0.26, i, 0.017, y + 0.004)
    stripe(stone, p, 0x918679, 0.71, i, 1.01, i, 0.014, y + 0.011)
  }
  const front = doorZ(frontDoor)
  stripe(stone, p, 0x605752, 1.01, front, 3.34, front, 0.74, y + 0.004)
  stripe(stone, p, 0xe6d7b6, 1.01, front, 3.34, front, 0.67, y + 0.006)
  for (let i = -4; i <= 4; i++)
    stripe(stone, p, porcelain, 1.01, front + i * 0.076, 3.34, front + i * 0.076, 0.038, y + 0.01)

  for (const d of [front, doorZ(rearDoor)]) {
    // The amber returns remain visible to the left of the coach in chase view.
    for (const sign of [-1, 1]) {
      stripe(paint, p, 0xffbd42, -width, d + sign, -width + 0.58, d + sign, 0.122, 0.028)
      stripe(paint, p, 0xffbd42, -width, d + sign, -width, d + sign * 0.44, 0.122, 0.028)
    }
  }
  for (const sign of [-1, 1]) {
    const d = sign < 0 ? start : end
    stripe(paint, p, porcelain, -width, d, -1.41, d + 1.45 * sign, 0.137)
    stripe(paint, p, porcelain, -1.41, d + 1.45 * sign, -0.39, d + 0.63 * sign, 0.137)
  }
}

function busFlag(b: Batch) {
  b.box(iron, 0, 3.567, 0, 0.079, 0.29, 0.084)
  const frame = signCase(b, enamel, [0, 4.014, 0], [0.83, 0.694, 0.094], [0.071, 0.068])
  b.face(porcelain, ...frame.front)
  b.box(iron, 0, 4.041, 0.059, 0.689, 0.306, 0.019, 0, 0.936)
  for (let i = -2; i <= 2; i++) b.box(porcelain, i * 0.121, 4.085, 0.073, 0.1, 0.137, 0.011)
  for (const sign of [-1, 1]) {
    const x = sign * 0.213
    b.pole(iron, [x, 3.894, 0.051], [x, 3.894, 0.078], 0.073, 0.073, 12)
    b.pole(porcelain, [x, 3.894, 0.078], [x, 3.894, 0.081], 0.029, 0.029, 8)
  }
  for (const h of [0.36, 1.26, 1.4]) b.pole(brass, [0, h, 0], [0, h + 0.083, 0], 0.069)
  b.pole(iron, [0, 0, 0], [0, 0.294, 0], 0.121, 0.083, 10)
}

function bollard(b: Batch, p: RoadPoint) {
  const x = p.x,
    z = p.z,
    y = elevation(x, z) + 0.148
  b.pole(iron, [x, y, z], [x, y + 0.085, z], 0.154, 0.118, 10)
  b.pole(iron, [x, y + 0.082, z], [x, y + 0.842, z], 0.104, 0.087, 10)
  b.pole(porcelain, [x, y + 0.638, z], [x, y + 0.749, z], 0.096, 0.096, 10)
  b.pole(brass, [x, y + 0.835, z], [x, y + 0.891, z], 0.1, 0.064, 10)
}

function islandSign(b: Batch) {
  b.pole(iron, [0, 0, 0], [0, 1.461, 0], 0.065)
  b.pole(iron, [0, 1.543, -0.048], [0, 1.543, 0.047], 0.411, 0.411, 24)
  b.pole(porcelain, [0, 1.543, 0.047], [0, 1.543, 0.053], 0.399, 0.399, 24)
  b.pole(0x12528a, [0, 1.543, 0.053], [0, 1.543, 0.06], 0.365, 0.365, 24)
  b.face(
    porcelain,
    [-0.078, 1.383, 0.064],
    [0.226, 1.687, 0.064],
    [0.148, 1.765, 0.064],
    [-0.156, 1.461, 0.064],
  )
  b.face(porcelain, [-0.215, 1.33, 0.064], [0.089, 1.33, 0.064], [-0.215, 1.634, 0.064])
  for (let i = 0; i < 3; i++) b.pole(porcelain, [0, 0.248 + i * 0.27, 0], [0, 0.372 + i * 0.27, 0], 0.072)
}

export function stopDetails(city: District, paint: Batch, stone: Batch) {
  const flag = new Batch()
  busFlag(flag)
  const details = []
  for (const stop of stops) {
    const street = new Batch()
    const p = stop.kerb
    platform(paint, stone, stop)
    city.place(flag, ...at(p, 1.39, 14.716, stop.height), p.h, false, street)
    if (stop === stops[1]) {
      for (let d = -45; d < -22; d += 4) bollard(street, pointAt(approach, stop.s + d, 5.86))
    } else if (stop === stops[2]) {
      for (const car of avenueParking) {
        const d = car.s - stop.s
        stripe(paint, p, 0xe3dbc9, -4.55, d - 2.92, -4.55, d + 2.92, 0.083)
        stripe(paint, p, 0xe3dbc9, -4.55, d - 2.95, -2.63, d - 2.95, 0.09)
      }
    } else if (stop === stops[3]) {
      const sign = new Batch()
      islandSign(sign)
      const island = offset(p, 0, stationIsland)
      city.place(sign, ...at(island, -1.56, 5.68, 0.155), p.h, false, street)
      for (const d of [8, 11, 14, 17]) bollard(street, offset(island, -1.62, d))
      for (let i = 0; i < 4; i++)
        stripe(paint, stationCoach, 0xead8b8, -1.57, -6.4 - i * 1.58, 0.98, -7.89 - i * 1.58, 0.25)
      for (let i = 0; i < 3; i++)
        stripe(paint, island, porcelain, -3.64, 1.39 + 1.46 * i, -1.52 - i * 0.61, -0.1 + 1.46 * i, 0.22)
    }
    const group = city.add(`Arrêt · ${stop.name}`, street, city.light.solid, 175, true, city.rear)
    if (group?.render) details.push(...group.render.meshInstances)
  }
  return details
}
