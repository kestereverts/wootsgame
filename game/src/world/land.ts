import type { Application } from 'playcanvas'
import { fenceX, fenceZ } from '../simulation/field.ts'
import { campaignSeed, stream } from '../simulation/random.ts'
import { elevation, lane, planting } from './layout.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, only, shade } from './mesh.ts'
import { groves } from './trees.ts'

const { abs, sin } = Math
export function terrain(app: Application, m: Surfaces, layer: number, rear: number) {
  const random = stream(campaignSeed, 'meadow')
  const terrainMesh = new Batch()
  function axis(n: number) {
    const edge: number[] = []
    for (let i = n; i <= 670; i += i < 185 ? 4 : 10) edge.push(i)
    return edge
      .slice()
      .reverse()
      .map((v) => -v)
      .concat(edge)
  }
  function patch(xs: number[], zs: number[], b: Batch = terrainMesh) {
    for (const [j, z] of zs.entries())
      for (const [i, x] of xs.entries()) {
        const near = abs(x) <= fenceX && abs(z) <= fenceZ
        const plot = Math.floor((x + z * 0.26) / 55) + Math.floor((z - x * 0.25) / 58) * 17
        const colour = near
          ? 0x818a4c
          : x > 50 && x < 110 && abs(z) < 55
            ? 0xc6a855
            : plot % 4 === 0
              ? 0xc29d4d
              : plot % 3 === 0
                ? 0x70863d
                : 0x8c9e54
        const a = b.point(
          [x, elevation(x, z), z],
          shade(colour, 0.93 + 0.1 * sin(0.084 * x + 0.051 * z) + 0.16 * random()),
        )
        if (!i || !j) continue
        const k = a - xs.length
        b.indices.push(k - 1, a - 1, a, k - 1, a, k)
      }
  }
  function middle(n: number) {
    return Array.from({ length: 2 * n + 1 }, (_, i) => i - n)
  }
  const xs = axis(fenceX),
    zs = axis(fenceZ)
  patch(middle(fenceX), middle(fenceZ))
  const left = xs.slice(0, xs.length / 2),
    right = xs.slice(xs.length / 2)
  const all = left.concat(
    middle(fenceX).filter((x) => x % 4 === 0 && abs(x) < fenceX),
    right,
  )
  patch(all, zs.slice(0, zs.length / 2))
  patch(all, zs.slice(zs.length / 2))
  const across = middle(fenceZ).filter((z) => (z + fenceZ) % 4 === 0)
  patch(left, across)
  patch(right, across)
  only(draw(app, 'Sage hills', terrainMesh.mesh(app), m.ground, false), layer)
  const path = new Batch()
  for (let j = 0; j <= 540; j++) {
    const z = -310 + j * 0.5
    for (let i = 0; i < 9; i++) {
      const dx = (i - 4) * 0.847,
        x = lane(z) + dx
      const color = [0x8c904e, 0xb18a54, 0xd7b67e, 0xc0a067, 0x9a8b51][Math.abs(i - 4)] ?? 0xba9d68
      const a = path.point([x, elevation(x, z) + 0.04, z], shade(color, 0.86 + 0.22 * random()))
      if (i && j) path.indices.push(a - 10, a - 1, a, a - 10, a, a - 9)
    }
  }
  draw(app, 'Road to town', path.mesh(app), m.ground, false)
  const low = new Batch()
  function reduced(n: number) {
    const points = middle(n).filter((x) => x % 2 === 0)
    for (let d = 6; d <= 108; d += 6) {
      points.unshift(-n - d)
      points.push(n + d)
    }
    return points
  }
  patch(reduced(fenceX), reduced(fenceZ), low)
  only(draw(app, 'Reflected meadow', low.mesh(app), m.ground, false), rear)
}

export function woodland(app: Application, m: Surfaces, layer: number, rear: number) {
  const { poplars, oaks, groups } = planting()
  groves(app, m, layer, rear, poplars, oaks, groups)
}
