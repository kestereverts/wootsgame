import { type Application, type Entity, Texture } from 'playcanvas'
import { elevation, inWheat, lane, profiles, type Quality, random, tram } from './land.ts'
import type { Surfaces } from './light.ts'
import { Batch, draw, type Point, type Site, shade } from './mesh.ts'

export function terrain(app: Application, m: Surfaces) {
  const rng = random(9145)
  const ground = new Batch()
  const axis: number[] = []
  for (let i = -650; i <= 650; i += Math.abs(i) > 180 ? 10 : Math.abs(i) > 30 ? 2 : 1) axis.push(i)
  for (const [j, z] of axis.entries()) {
    for (const [i, x] of axis.entries()) {
      const patch = Math.sin(0.039 * x + 0.021 * z) + Math.sin(z * 0.067)
      const field = Math.floor((x + z * 0.28) / 64) + Math.floor((z - x * 0.16) / 45) * 13
      const base = field % 5 === 1 ? 0xbe9741 : field % 3 === 0 ? 0x779041 : 0x829c49
      const color = inWheat(x, z)
        ? 0xdda442
        : Math.abs(x - lane(z)) < 4
          ? 0x7f913b
          : x > 15 && x < 110 && z > -64 && z < 48
            ? 0xc3a254
            : base
      const a = ground.point(
        [x, elevation(x, z), z],
        shade(color, 0.98 + 0.067 * patch + 0.105 * (rng() - 0.5)),
      )
      if (i && j) ground.indices.push(a - axis.length - 1, a - 1, a, a - axis.length - 1, a, a - axis.length)
    }
  }
  draw(app, 'Rolling farmland', ground.mesh(app), m.ground, false)
  const road = new Batch(),
    rails = new Batch()
  const edges = [
    -3.52, -3.22, -2.87, -2.72, -2.23, -1.62, -0.89, -0.32, 0.32, 0.89, 1.62, 2.23, 2.72, 2.87, 3.22, 3.52,
  ]
  const tones = [0x829048, 0xa39555, 0xb49669, 0xb89c72, 0xccb28a, 0xe4cba3, 0xcca875, 0xb8a66a]
  for (let j = 0; j <= 1050; j++) {
    const z = j * 0.5 - 275
    for (const [i, dx] of edges.entries()) {
      const x = lane(z) + dx + (rng() - 0.5) * 0.11
      const c = tones[Math.min(i, edges.length - 1 - i)] ?? 0xab9464
      const a = road.point(
        [x, elevation(x, z) + 0.115 + 0.036 * (1 - Math.abs(dx) / 3.52), z],
        shade(c, 0.92 + rng() * 0.16),
      )
      if (i && j) road.indices.push(a - 17, a - 1, a, a - 17, a, a - 16)
    }
  }
  draw(app, 'Farm lane', road.mesh(app), m.ground, false)
  for (const sign of [-1, 1]) {
    let last: Point | undefined
    for (let i = 0; i < 60; i++) {
      const z = 100 - i * 3.1,
        x = lane(z) + sign * 3.95,
        y = elevation(x, z)
      if ((i > 35 && i < 39) || (i > 15 && i < 19 && sign > 0)) {
        last = undefined
        continue
      }
      const h = 1.18 + 0.1 * rng()
      rails.box(0x765030, x, y + h / 2 - 0.06, z, 0.18, h + 0.12, 0.18, 0.07, 0.83)
      if (last)
        for (const lift of [0.48, 0.98])
          rails.pole(0x967144, [last[0], last[1] + lift, last[2]], [x, y + lift, z], 0.072, 0.072, 4)
      last = [x, y, z]
    }
  }
  draw(app, 'Post and rail', rails.mesh(app), m.solid)
}

function stalks(app: Application) {
  const b = new Batch(),
    rng = random(771)
  const n = 8
  for (let i = 0; i < n; i++) {
    const x = rng() - 0.5,
      z = rng() - 0.5
    const h = 0.74 + rng() * 0.36
    const color = shade(0xffcb61, 0.8 + rng() * 0.3)
    const tip: Point = [x + 0.09 * rng(), h, z + 0.1 * rng()]
    const a = i * 2.4,
      dx = Math.sin(a),
      dz = Math.cos(a)
    const start = b.p.length / 3
    // Stem, seed head and awns share a tapered ribbon.
    const rows = [
      [0, 0.013, 0x92611c],
      [0.48, 0.016, 0xb57a21],
      [0.78, 0.008, 0xd19333],
      [0.82, 0.034, color],
      [0.96, 0.029, 0xffdb85],
      [1.08, 0.001, 0xffefad],
    ]
    for (const [j, row] of rows.entries()) {
      const [t, w, c] = row as [number, number, number]
      for (const s of [-1, 1]) {
        const u = w * s
        b.point([x + dx * u + (tip[0] - x) * t * t, t * h, z + dz * u + (tip[2] - z) * t * t], c)
      }
      if (j) {
        const k = start + 2 * j
        b.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }
    for (const side of [-1, 1]) {
      const t = side === 1 ? 0.4 : 0.58
      b.face(
        0xe4b442,
        [x - 0.02, t * h, z],
        [x + 0.02, t * h, z + 0.03],
        [x + dz * 0.23 * side, (t + 0.26) * h, z - dx * 0.23 * side],
      )
    }
  }
  return b.mesh(app, true)
}

// Two intersecting cutouts replace individual stems in the middle distance.
// Generate the alpha mask once, so it can be filtered down with mipmaps.
function grainCards(app: Application, m: Surfaces) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not draw grain mask')
  const rng = random(12)
  for (let i = 0; i < 76; i++) {
    const x = rng() * 256,
      dx = rng() * 28 - 12,
      tip = rng() * 55 + 8
    ctx.beginPath()
    ctx.moveTo(x, 192)
    ctx.quadraticCurveTo(x, 90, x + dx, tip)
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(x + dx, tip + 10, 3.8, 14, dx * 0.014, 0, Math.PI * 2)
    ctx.fill()
  }
  const mask = new Texture(app.graphicsDevice, { name: 'Wheat mask', width: 256, height: 192, flipY: true })
  mask.setSource(canvas)
  m.cards.opacityMap = mask
  m.cards.opacityMapChannel = 'a'
  m.cards.alphaTest = 0.4
  m.cards.update()
  const b = new Batch(),
    uv: number[] = []
  for (let i = 0; i < 2; i++) {
    const a = b.p.length / 3
    for (const [t, col] of [
      [0, 0x98621b],
      [0.61, 0xd19333],
      [1, 0xffce70],
    ] as const)
      for (const side of [-1, 1]) {
        const x = side * 1.12
        b.point([i ? 0 : x, t * 1.04, i ? x : 0], col)
        uv.push((side + 1) / 2, t)
      }
    for (const k of [a, a + 2]) b.indices.push(k, k + 1, k + 3, k, k + 3, k + 2)
  }
  return b.mesh(app, true, uv)
}

export function crops(app: Application, m: Surfaces) {
  const near = stalks(app),
    far = grainCards(app, m),
    rng = random(8871)
  const patches: { x: number; z: number; near: Entity; far: Entity }[] = []
  const tile = 10
  for (let x = -110; x < 30; x += tile)
    for (let z = -60; z < 100; z += tile) {
      const sites: Site[] = []
      for (let i = 0; i < tile * 2; i++)
        for (let j = 0; j < tile * 2; j++) {
          const a = x + (i + rng()) * 0.5,
            b = z + (j + rng()) * 0.5
          if (!inWheat(a, b) || tram(a, b)) continue
          sites.push([a, elevation(a, b) - 0.05, b, 0.62, 0.94 + 0.15 * rng(), rng() * Math.PI])
        }
      if (!sites.length) continue
      const id = `${x},${z}`
      patches.push({
        x: x + tile / 2,
        z: z + tile / 2,
        near: draw(app, `Wheat ${id}`, near, m.grain, false, sites),
        far: draw(
          app,
          `Distant wheat ${id}`,
          far,
          m.cards,
          false,
          sites.filter((_, i) => i % 3 === 0),
        ),
      })
    }
  return (x: number, y: number, z: number, q: Quality) => {
    const mode = profiles[q]
    m.cards.setParameter('reach', mode.reach)
    m.cards.setParameter('startCards', mode.detail)
    m.grain.setParameter('startCards', mode.detail)
    for (const patch of patches) {
      const dist = Math.hypot(x - patch.x, z - patch.z, y - elevation(patch.x, patch.z))
      patch.near.enabled = dist < mode.detail
      patch.far.enabled = dist < mode.reach
    }
  }
}

export function verge(app: Application, m: Surfaces) {
  const tuft = new Batch(),
    rng = random(882)
  for (let i = 0; i < 21; i++) {
    const x = rng() - 0.5,
      z = rng() - 0.5,
      h = 0.15 + rng() * 0.4
    const n = tuft.point([x - 0.035, -0.03, z], 0x52632a)
    tuft.point([x + 0.035, -0.03, z + 0.028], 0x708338)
    tuft.point([x + 0.2 * rng(), h, z + 0.13], 0xc2c458)
    tuft.indices.push(n, n + 1, n + 2)
    if (i % 6 === 0) {
      const c = i === 0 ? 0xf35223 : i === 6 ? 0xd8361b : 0xfff0cf
      tuft.face(
        c,
        [x, h, z],
        [x + 0.09, h + 0.04, z],
        [x + 0.04, h + 0.08, z + 0.08],
        [x - 0.03, h + 0.05, z + 0.06],
      )
    }
  }
  const sites: Site[] = []
  for (let i = 0; i < 2900; i++) {
    const z = -70 + 169 * rng(),
      x = lane(z) + (3.34 + rng() * 1.34) * (rng() < 0.5 ? 1 : -1)
    sites.push([x, elevation(x, z), z, 0.7, 0.74 + rng() * 0.65, rng() * 6.28])
  }
  draw(app, 'Poppies and meadow grass', tuft.mesh(app, true), m.verge, false, sites)
}
