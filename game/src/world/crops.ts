import type { AppBase } from 'playcanvas'
import { railEnd, railX } from '../simulation/field.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { elevation } from './layout.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, type Site } from './mesh.ts'

export function verge(app: AppBase, m: Surfaces, layer: number) {
  const rng = stream(speedrunSeed, 'verge')
  const blade = new Batch(),
    poppy = new Batch(),
    daisy = new Batch()
  for (let i = 0; i < 17; i++) {
    const x = rng() - 0.5,
      z = rng() - 0.5,
      h = 0.18 + rng() * 0.33,
      d = rng() * 6.28,
      dx = Math.sin(d),
      dz = Math.cos(d)
    const n = blade.point([x - 0.018 * dx, -0.024, z - 0.018 * dz], 0x38451d)
    blade.point([x + 0.018 * dx, -0.024, z + 0.018 * dz], 0x465323)
    blade.point([x - 0.01 * dx - 0.032 * dz, h * 0.67, z - 0.01 * dz + 0.032 * dx], 0x75802b)
    blade.point([x + 0.01 * dx - 0.032 * dz, h * 0.67, z + 0.01 * dz + 0.032 * dx], 0x97a443)
    blade.point([x - 0.137 * dz, h, z + 0.137 * dx], i % 3 === 0 ? 0xc6a454 : 0x9ca145)
    blade.indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4)
  }
  for (const flower of [poppy, daisy]) {
    const red = flower === poppy
    const h = red ? 0.46 : 0.4
    flower.pole(0x697524, [0, -0.015, 0], [0.045, h, 0], 0.006, 0.003, 4)
    for (const s of [-1, 1])
      flower.face(
        0x75822d,
        [0.018, h * 0.52, 0.012],
        [0.018, h * 0.52, -0.012],
        [0.018 + 0.115 * s, h * 0.76, 0.03],
      )
    const count = red ? 5 : 9,
      r = red ? 0.049 : 0.044
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count
      const x = Math.cos(a),
        z = Math.sin(a)
      const w = red ? 0.033 : 0.01
      const tip = h + (0.023 + 0.027 * rng()) * (red ? 1 : 0.4)
      const n = flower.point([0.045, h - 0.002, 0], red ? 0x83210a : 0xebc683)
      const c = red ? 0xf23813 : 0xfffce9
      flower.point([0.045 + r * x - w * z, tip, r * z + w * x], c)
      flower.point([0.045 + 1.23 * r * x, tip + 0.007, 1.23 * r * z], c)
      flower.point([0.045 + r * x + w * z, tip, r * z - w * x], c)
      flower.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
    flower.pole(red ? 0x321f12 : 0xffb629, [0.045, h + 0.002, 0], [0.045, h + 0.016, 0], 0.012, 0.011, 7)
  }
  for (const s of [-1, 1]) {
    for (const shape of [blade, poppy, daisy]) {
      const sites: Site[] = []
      const meadow = shape === blade
      for (let i = 0; i < (meadow ? 560 : 132); i++) {
        const z = 2 * railEnd * rng() - railEnd,
          x = railX(s, z) + s * (rng() * 2.58 - 1.2)
        sites.push([x, elevation(x, z) - 0.009, z, 0.69 + 0.45 * rng(), 0.66 + 0.6 * rng(), rng() * 6.28])
      }
      if (s < 0) {
        for (let i = 0; i < (meadow ? 80 : 17); i++) {
          const x = -31.7 + 4 * rng(),
            z = -railEnd - 0.72 + rng() * 0.58
          sites.push([x, elevation(x, z), z, 0.65 + rng(), 0.86 + rng() * 0.7, rng() * 6.28])
        }
      }
      const entity = draw(app, meadow ? 'Verge' : 'Wildflowers', shape.mesh(app, true), m.verge, false, sites)
      if (entity.render) entity.render.layers = [layer]
    }
  }
}
