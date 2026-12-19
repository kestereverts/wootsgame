import { type AppBase, Vec3 } from 'playcanvas'
import { fenceX, fenceZ, postSpacing, railEnd, railX, trailerX } from '../simulation/field.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { fieldHeight } from '../simulation/relief.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, only, type Point, shade } from './mesh.ts'

export function fence(app: AppBase, m: Surfaces, layer: number) {
  const current = rails(app, m, layer, true)
  const legacy = rails(app, m, layer, false)
  return (curved: boolean) => {
    current.wood.enabled = current.bolts.enabled = curved
    legacy.wood.enabled = legacy.bolts.enabled = !curved
  }
}

function rails(app: AppBase, m: Surfaces, layer: number, curved: boolean) {
  const endZ = curved ? railEnd : fenceZ
  const random = stream(speedrunSeed, 'split rails')
  const timber = new Batch(),
    iron = new Batch(),
    uv: number[] = []
  function beam(a: Point, b: Point, width: number, depth: number, colour: number) {
    const from = new Vec3(...a),
      to = new Vec3(...b)
    const axis = new Vec3().sub2(to, from)
    const length = axis.length()
    axis.normalize()
    const u = new Vec3().cross(axis, Math.abs(axis.y) > 0.9 ? Vec3.RIGHT : Vec3.UP).normalize()
    const v = new Vec3().cross(axis, u)
    const shift = random(),
      slide = random()
    const bevel = 0.008
    const base = timber.p.length / 3
    for (let i = 0; i < 9; i++) {
      const corner = Math.floor((i % 8) / 2)
      const x =
        (corner === 0 || corner === 3 ? 1 : -1) * (width * 0.5 - (i % 4 === 0 || i % 4 === 3 ? bevel : 0))
      const y = (corner < 2 ? 1 : -1) * (depth * 0.5 - (i % 4 === 1 || i % 4 === 2 ? bevel : 0))
      const dx = x * u.x + y * v.x,
        dy = x * u.y + y * v.y,
        dz = x * u.z + y * v.z
      for (const end of [false, true]) {
        const p = end ? to : from
        const level = axis.y > 0.9 && !end ? 0.52 : 0.94 + random() * 0.08
        timber.point([p.x + dx, p.y + dy, p.z + dz], shade(colour, level))
        uv.push(shift + i * 0.067, slide + (end ? length * 0.88 : 0))
      }
      if (i) {
        const j = base + 2 * i
        timber.indices.push(j - 2, j, j + 1, j - 2, j + 1, j - 1)
      }
    }
    for (let i = 2; i < 8; i++) {
      const j = base + 2 * i
      timber.indices.push(base, j, j - 2, base + 1, j - 1, j + 1)
    }
  }
  function line(x: number, z: number, dx: number, dz: number, count: number, nx: number, nz: number) {
    let previous: Point | undefined
    for (let i = 0; i <= count; i++) {
      const c = z + i * dz
      const a = curved && dz !== 0 ? railX(-nx, c) : x + i * dx
      const height = fieldHeight(a, c)
      const gate = z === -endZ && dz === 0 && Math.abs(a - dx * 0.5 - trailerX) < 4.5
      const top: Point = [
        a + random() * 0.044 - 0.022,
        height + 1.19 + 0.108 * random(),
        c + random() * 0.044 - 0.022,
      ]
      beam([a, height - 0.06, c], top, 0.163, 0.167, 0xffddb4)
      if (previous) {
        const tint = shade(gate ? 0xeed6aa : 0xffe6bd, 0.84 + random() * 0.16)
        for (const level of [0.46, 0.952]) {
          const start: Point = [
            previous[0] + nx * 0.119,
            level + previous[1] - 1.237,
            previous[2] + nz * 0.119,
          ]
          const end: Point = [top[0] + nx * 0.119, level + top[1] - 1.237, top[2] + nz * 0.119]
          beam(start, end, 0.071, 0.156, tint)
          if (gate && level < 0.55)
            beam(
              [start[0] - nx * 0.073, start[1] + 0.5, start[2] - nz * 0.073],
              [end[0] - nx * 0.073, end[1], end[2] - nz * 0.073],
              0.064,
              0.094,
              tint,
            )
          for (const sign of [-1, 1]) {
            const p = sign < 0 ? start : end
            const px = p[0] + sign * 0.04 * Math.sign(dx),
              pz = p[2] + sign * 0.04 * Math.sign(dz)
            iron.pole(0x736556, [px, p[1], pz], [px + 0.055 * nx, p[1], pz + 0.055 * nz], 0.017, 0.014, 6)
          }
        }
        if (gate) iron.box(0x3e3a32, a + 0.08, 0.89, c + 0.165, 0.18, 0.23, 0.043)
      }
      previous = top
    }
  }
  for (const s of [-1, 1]) {
    line(s * fenceX, -endZ, 0, postSpacing, (2 * endZ) / postSpacing, -s, 0)
    const z = s * endZ
    const left = curved ? railX(-1, z) : -fenceX
    const right = curved ? railX(1, z) : fenceX
    const count = Math.round((right - left) / 4)
    line(left, z, (right - left) / count, 0, count, 0, -s)
  }
  const suffix = curved ? '' : ' (legacy)'
  const wood = draw(app, `Boundary and gate${suffix}`, timber.mesh(app, false, uv), m.timber)
  const bolts = draw(app, `Rail coach bolts${suffix}`, iron.mesh(app), m.solid, false)
  only(bolts, layer)
  return { wood, bolts }
}
