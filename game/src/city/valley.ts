import { speedrunSeed, stream } from '../simulation/random.ts'
import {
  approach,
  avenue,
  bridgeEnd,
  bridgeStart,
  elevation,
  offset,
  pointAt,
  roadDistance,
  roadLength,
  smooth,
  streets,
} from '../simulation/streets.ts'
import { Batch, draw, only, type Site, shade } from '../world/mesh.ts'
import { Branches, tree } from '../world/trees.ts'
import { beyondCourt, plantCourts } from './architecture/sites.ts'
import { type District, spire } from './district.ts'

function valley(x: number, z: number) {
  const lip = -36 + 38 * smooth((z + 106) / 44) + 8 * smooth((z + 41) / 83) + 96 * smooth((-z - 128) / 92)
  const edge = Math.min(x - lip, 337 - x, (z + 282) * 2.1, 2.1 * (103 - z))
  const chasm = smooth(edge / 73)
  const bank = elevation(x, z) - 0.698
  const foothills = 7 * Math.cos(x * 0.054 + z * 0.03) + 3.6 * Math.cos(x * 0.038 - z * 0.073)
  const gate =
    1 - smooth((x - 660) / 30) * (1 - smooth((x - 745) / 32)) * (1 - smooth((Math.abs(z - 416) - 13) / 28))
  const distant = gate * smooth(Math.max(Math.abs(x - 302) - 380, Math.abs(z - 59) - 429) / 168)
  return (
    bank * (1 - chasm) +
    chasm * (-64 + foothills) +
    distant * (42 + 29 * Math.sin(x * 0.021 + z * 0.011) + 19 * Math.sin(z * 0.014) + foothills)
  )
}

export function valleyFloor(city: District) {
  const rng = stream(speedrunSeed, 'Pétrusse')
  const ground = new Batch()
  const xs: number[] = [],
    zs: number[] = []
  for (let x = -610; x <= 1140; x += x < -112 || x > 376 ? 23 : 5.5) xs.push(x)
  for (let z = -844; z <= 950; z += z < -330 || z > 145 ? 24 : 5) zs.push(z)
  for (const [j, z] of zs.entries())
    for (const [i, x] of xs.entries()) {
      const y = valley(x, z)
      const v = ground.point(
        [x, y, z],
        shade(y < -24 ? 0x637448 : y > 22 ? 0x47604d : 0x819452, 0.78 + 0.38 * rng()),
      )
      if (i && j) ground.indices.push(v - xs.length - 1, v - 1, v, v - xs.length - 1, v, v - xs.length)
    }
  city.add('Pétrusse gorge', ground, city.light.gardens, 1100, false, city.detail)
  const river = new Batch()
  for (let i = 0; i < 80; i++) {
    const z = -309 + i * 5,
      x = 211 + 14 * Math.sin(z * 0.056)
    const next = 211 + 14 * Math.sin((z + 5) * 0.056)
    river.face(0x3f6570, [x - 9, -57, z], [next - 9, -57, z + 5], [next + 9, -57, z + 5], [x + 9, -57, z])
  }
  city.add('Pétrusse', river, city.light.masonry, 550, false, city.detail)
  const walls = new Batch()
  for (let i = 1; i < approach.length; i++) {
    const a = approach[i - 1],
      b = approach[i]
    if (!a || !b || a.z > 91 || a.z < -126) continue
    const p = offset(a, 8.52),
      q = offset(b, 8.52)
    walls.face(
      0xab906c,
      [p.x, elevation(p.x, p.z) + 0.68, p.z],
      [q.x, elevation(q.x, q.z) + 0.68, q.z],
      [q.x, -61, q.z],
      [p.x, -61, p.z],
    )
    if (i % 8 === 0)
      walls.box(0x9e7958, p.x, -19, p.z, 2.4, 2 * (elevation(p.x, p.z) + 18.83), 2.71, a.h, 0.69)
  }
  for (const s of [-1, 1]) {
    const x = s < 0 ? 72 : 331
    walls.box(0x9a8066, x, -27, -259, 11, 76.45, 74)
    for (let i = 0; i < 8; i++) walls.box(0xbd9e74, x + 5 * s, -30, -291 + i * 9, 2, 58, 2.5)
  }
  city.add('Bastions', walls, city.light.masonry, 900, false)
}

const crownLift = 3.27,
  planeHeight = 1.24

export function planting() {
  const rng = stream(speedrunSeed, 'Boulevard trees')
  const canopy = new Branches()
  for (let j = 0; j < 7; j++) {
    const a = j * 2.39
    canopy.spray(
      Math.sin(a) * 2.46,
      4 + j * 0.83,
      Math.cos(a) * 2.46,
      4.212,
      4.362,
      a + 0.47,
      0.52 * Math.sin(2 * a),
      shade(0x739350, 0.8 + 0.26 * rng()),
      j % 4,
    )
  }
  const distance: Site[] = [],
    ridge: Site[] = []
  for (let i = 0; i < 3850; i++) {
    const x = -25 + rng() * 395,
      z = -321 + rng() * 488
    const h = valley(x, z)
    if (
      roadDistance(x, z) < 13 ||
      h > (z > -125 ? -16 : 5) ||
      Math.abs(x - (211 + 14 * Math.sin(z * 0.056))) < 12
    )
      continue
    const scale = 0.73 + rng() * 0.87
    distance.push([x, h - 0.65, z, scale, scale, rng() * 6.28])
  }
  for (let i = 0; i < 4200; i++) {
    const x = -256 + rng() * 1190,
      z = -495 + rng() * 1100
    if ((x > -75 && x < 365 && z < 160 && z > -385) || roadDistance(x, z) < 25) continue
    const scale = 0.75 + rng() * 1.41
    ridge.push([x, valley(x, z), z, scale, scale, rng() * 6.28])
  }
  for (let i = 0; i < 190; i++) {
    const x = -29 + 119 * rng(),
      z = -130 - 110 * rng()
    if (roadDistance(x, z) < 12 || (x > 38 && z > -166)) continue
    const h = valley(x, z)
    const size = 0.426 + rng() * 0.521
    distance.push([x, h - 0.47, z, size, size, rng() * 6.28])
  }
  for (let i = 0; i < 195; i++) {
    const x = 74 + rng() * 254,
      z = -283 + rng() * 7.65
    const k = 0.48 + rng() * 0.42
    ridge.push([x, 9.98, z, k, k, rng() * Math.PI])
  }
  for (let i = 0; i < 185; i++) {
    const x = 327 + rng() * 17.4,
      z = -216 + 302 * rng()
    const k = 0.57 + 0.65 * rng()
    ridge.push([x, elevation(342, z) - 0.1, z, k, k, rng() * Math.PI])
  }
  for (let i = 0; i < 393; i++) {
    const x = 88 + rng() * 231,
      z = -276 + rng() * 12
    const k = 0.48 + rng() * 0.742
    ridge.push([x, valley(x, z) - 0.175, z, k, k, rng() * Math.PI])
  }
  const trees = new Map<number, Site[]>()
  function plantAt(x: number, z: number, k: number) {
    const key = Math.floor(x / 217) * 100 + Math.floor(z / 217)
    let group = trees.get(key)
    if (!group) {
      group = []
      trees.set(key, group)
    }
    group.push([x, elevation(x, z) - 0.034, z, k, k * (0.89 + rng() * 0.24), rng() * 6.28])
  }
  for (const path of streets)
    for (let s = 7; s < roadLength(path); s += 18 + rng() * 11) {
      const p = pointAt(path, s)
      if ((path === avenue && p.x < bridgeEnd + 10) || path === approach) continue
      const side = rng() < 0.5 ? 1 : -1
      if (
        Math.abs(Math.sin(pointAt(path, s + 20).h - pointAt(path, s - 20).h)) > 0.18 ||
        (path !== approach && path !== avenue)
      )
        continue
      const a = offset(p, side * 7.71)
      if (
        roadDistance(a.x, a.z) < 7.46 ||
        Math.abs(p.z - 112) < 20 ||
        Math.abs(p.z + 156) < 19 ||
        Math.abs(p.z + 82) < 53 ||
        (p.z > 381 && p.x > 562)
      )
        continue
      plantAt(a.x, a.z, 0.84 + 0.47 * rng())
    }
  for (const s of [69, 214, 287]) {
    const p = offset(pointAt(approach, s), -7.64)
    plantAt(p.x, p.z, 1.08 + rng() * 0.42)
  }
  for (const [x, z, k] of [
    [-60, -204, 1.14],
    [-59, -218, 1.27],
    [-39, -212, 0.759],
    [-5, -351, 0.97],
    [23, -351, 1.15],
    [38, -352, 1.28],
    [48, -345, 1.07],
    [54, -327, 0.97],
    [58, -312, 1.42],
    [13, -323, 1.09],
    [17, -307, 1.16],
    [35, -278, 1.34],
    [37, -265, 0.815],
    [75, -274, 1.145],
    [79, -275, 0.846],
  ] as const) {
    if (roadDistance(x, z) > 9.1) plantAt(x, z, k)
  }
  const shadeTree: Site[] = []
  for (const distance of [134, 151, 186]) {
    const p = pointAt(approach, distance, -8.19)
    shadeTree.push([p.x, elevation(p.x, p.z) + crownLift, p.z, 1.16, planeHeight, distance])
  }
  return { canopy, distance, ridge, trees, shadeTree }
}

export function plant(city: District) {
  const { canopy, distance, ridge, trees, shadeTree } = planting()
  plantCourts(trees, distance)
  const leafCluster = canopy.crown(city.app)
  const { center, halfExtents } = leafCluster.aabb
  const radius = Math.hypot(Math.abs(center.x) + halfExtents.x, Math.abs(center.z) + halfExtents.z)
  const woodland = new Map<number, Site[]>()
  for (const list of [distance, ridge])
    for (const site of list) {
      if (list === ridge && !beyondCourt(city, site, radius)) continue
      const key = Math.floor((site[0] + 300) / 575) * 100 + Math.floor((site[2] + 510) / 550)
      let group = woodland.get(key)
      if (!group) {
        group = []
        woodland.set(key, group)
      }
      group.push(site)
    }
  for (const [id, sites] of woodland)
    only(draw(city.app, `Wooded slopes ${id}`, leafCluster, city.light.foliage, false, sites), city.detail)
  const full = tree(false, true)
  const plane = tree(false, true, crownLift / planeHeight)
  only(
    draw(city.app, 'Corniche planes', plane.crown(city.app), city.light.foliage, true, shadeTree),
    city.detail,
  )
  only(
    draw(
      city.app,
      'Corniche branches',
      plane.wood.mesh(city.app, false, plane.bark),
      city.light.bark,
      true,
      shadeTree,
    ),
    city.detail,
  )
  const leaves = full.crown(city.app),
    wood = full.wood.mesh(city.app, false, full.bark)
  for (const [k, sites] of trees) {
    for (const [name, mesh, mat] of [
      ['Linden foliage', leaves, city.light.foliage],
      ['Linden trunks', wood, city.light.bark],
    ] as const) {
      const e = draw(city.app, name + k, mesh, mat, true, sites)
      only(e, city.detail)
      const site = sites[0]
      if (site) city.groups.push({ x: site[0], z: site[2], entity: e, radius: 180, range: 197, shadow: true })
    }
  }
}

export function lamps(city: District) {
  const b = new Batch()
  const iron = 0x293438
  spire(b, iron, 0, 0, 0, 0.183, 0.638, 0.126)
  spire(b, iron, 0, 0.638, 0, 0.108, 3.966, 0.053)
  spire(b, 0x896443, 0, 0.671, 0, 0.139, 0.11, 0.14)
  spire(b, iron, 0, 4.516, 0, 0.114, 0.204, 0.272, 6)
  spire(b, 0xffbb60, 0, 4.713, 0, 0.241, 0.614, 0.337, 6)
  for (let i = 0; i < 6; i++) {
    const c = Math.cos((i * Math.PI) / 3),
      s = Math.sin((i * Math.PI) / 3)
    b.pole(iron, [c * 0.237, 4.69, s * 0.237], [c * 0.34, 5.34, s * 0.34], 0.024, 0.019, 4)
  }
  spire(b, iron, 0, 5.335, 0, 0.397, 0.247, 0.089, 6)
  spire(b, iron, 0, 5.55, 0, 0.076, 0.228, 0.018, 6)
  const sites: Site[] = []
  for (const path of streets)
    for (let d = 11; d < roadLength(path); d += 32.35) {
      const p = pointAt(path, d)
      const bridge = path === avenue && p.x >= bridgeStart && p.x <= bridgeEnd
      for (const sign of [-1, 1]) {
        if (path === avenue && sign === -1 && p.z >= 415 && Math.abs(p.x - 610) < 17) continue
        if (path === approach && sign === 1 && p.z > -125 && p.z < 93) continue
        if (path === avenue && p.x > 490 && p.x < 539 && p.z < 0 && p.z > -160 && sign === 1) continue
        const pos = offset(p, sign * (bridge ? 7.51 : 7.18))
        if (path === approach && p.z >= -43 && p.z < 84) continue
        if (
          roadDistance(pos.x, pos.z) < 7.04 ||
          (sign === 1 &&
            Math.min(
              Math.hypot(pos.x - 5, pos.z - 112),
              Math.hypot(pos.x + 43, pos.z + 156),
              Math.hypot(pos.x - 612, pos.z - 421),
            ) < 19)
        )
          continue
        sites.push([pos.x, elevation(pos.x, pos.z) + 0.114, pos.z, 1, 1, p.h])
      }
    }
  city.instance('Cast iron lamps', b, city.light.masonry, sites, true, city.detail)
}
