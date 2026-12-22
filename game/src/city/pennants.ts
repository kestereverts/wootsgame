import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { elevation } from '../simulation/streets.ts'
import { Batch, draw, only, setNormals, shade } from '../world/mesh.ts'
import type { District } from './district.ts'

const sites = [
  [-9.46, 65.34, 8.48],
  [-9.46, 54.64, 8.48],
  [-57.47, -161.25, 8.31],
  [-57.47, -148.18, 8.31],
  [-57.46, -236.532, 8.44],
  [-57.46, -251.441, 8.44],
  [544.422, -104.24, 8.414],
  [544.422, -87.212, 8.414],
  [14.3, -355.25, 7.23],
  [624.71, 397.31, 9.847],
  [593.25, 397.31, 9.847],
  [609, 397.31, 10.523],
] as const
const tints = [0xd83245, 0xf9f6ec, 0x33a7df]
export function pennants(city: District, run: BusView) {
  const fabric = new Batch()
  const data: number[] = []
  const up = 0.769
  for (const [id, p] of sites.entries()) {
    const [x, z, height] = p
    const y = elevation(x, z) + height
    const mast = city.lot(x, z)
    const dx = x < 0 ? 1 : x > 500 && z < 0 ? -1 : 0,
      dz = dx === 0 ? 1 : 0
    const scale = z > 350 ? 1.49 : 1
    const endX = x + dx * 2.479 * scale,
      endY = y + up * 2.479 * scale,
      endZ = z + dz * 2.479 * scale
    mast.pole(0x8c7449, [x - dx * 0.29, y, z - dz * 0.29], [endX, endY, endZ], 0.044, 0.031)
    mast.pole(0xffc257, [endX, endY - 0.074, endZ], [endX, endY + 0.081, endZ], 0.094, 0.067)
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j <= 12; j++) {
        const k = j / 12
        const base = fabric.p.length / 3
        for (let edge = 0; edge < 2; edge++) {
          const v = (i + edge) / 3
          const u = (2.368 - 1.713 * v) * scale
          const px = x + dx * u,
            pz = z + dz * u
          fabric.point([px, y + up * u, pz], shade(tints[i] ?? 0xeee7db, 1 - 0.142 * v))
          data.push(px, y + up * u, pz, dx, dz, k, v, id, scale)
        }
        if (j) fabric.indices.push(base - 2, base - 1, base, base, base - 1, base + 1)
      }
    }
  }
  const mesh = fabric.mesh(city.app)
  const positions = new Float32Array(fabric.p)
  const normals = new Float32Array(positions.length)
  const e = draw(city.app, 'Rout, wäiss, hellblo', mesh, city.light.solid, true)
  only(e, city.detail)
  function wave() {
    const time = run.ticks / hz
    for (let i = 0, j = 0; i < data.length; i += 9, j += 3) {
      const dx = data[i + 3] ?? 0,
        dz = data[i + 4] ?? 0,
        k = data[i + 5] ?? 0,
        v = data[i + 6] ?? 0
      const phase = data[i + 7] ?? 0,
        scale = data[i + 8] ?? 1
      const f = k * 9.38 - 3.148 * time + 0.51 * phase + 0.54 * v
      const breeze = 0.136 * Math.sin(f) + 0.043 * Math.sin(2.161 * f - 0.25)
      const billow = breeze * k * scale
      const lift = 2.15 * k * (0.43 + 0.028 * Math.sin(time * 1.52 + phase)) * scale
      positions[j] = (data[i] ?? 0) + dx * billow - dz * lift
      positions[j + 1] = (data[i + 1] ?? 0) - k * 1.71 * scale + billow
      positions[j + 2] = (data[i + 2] ?? 0) + dz * billow + dx * lift
      const rim = 0.71 + 0.533 * k * Math.cos(f)
      normals[j] = dx * rim - dz * 0.291
      normals[j + 1] = -0.326
      normals[j + 2] = dz * rim + dx * 0.291
    }
    mesh.setPositions(positions)
    setNormals(mesh, normals)
    mesh.update(undefined, false)
  }
  return wave
}
