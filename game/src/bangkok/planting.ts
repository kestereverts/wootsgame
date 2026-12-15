import { type Application, Texture } from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { type Point, shade } from '../world/mesh.ts'
import { type Fabric, finish as f } from './geometry.ts'

export function hedge(app: Application) {
  const sheet = document.createElement('canvas')
  sheet.width = 768
  sheet.height = 192
  const p = sheet.getContext('2d')
  if (!p) throw new Error('Missing median planting')
  const rand = stream(speedrunSeed, 'Rain on ixora')
  for (let k = 0; k < 4; k++) {
    p.save()
    p.translate(192 * k, 0)
    p.beginPath()
    p.rect(1, 1, 190, 190)
    p.clip()
    for (let i = 0; i < 34; i++) {
      const centre = 12 + 168 * rand(),
        crest = 19 + rand() * 74 + (centre - 96) ** 2 * 0.003
      const x = 88 + rand() * 21
      p.lineWidth = 1.27
      p.strokeStyle = '#493726'
      p.beginPath()
      p.moveTo(x, 193)
      p.quadraticCurveTo(x, 121, centre, crest)
      p.stroke()
      for (let j = 0; j < 20; j++) {
        const d = rand()
        const side = j % 2 ? 1 : -1
        const base = x + (centre - x) * d * d,
          tip = 183 - (183 - crest) * d
        const a = side * (0.56 + 0.83 * rand()) - 1.54
        const y = tip + rand() * 5
        p.save()
        p.translate(base, y)
        p.rotate(a)
        const length = 11 + rand() * 22
        const width = 3 + rand() * 6.1
        const energy = Math.floor(60 + 56 * d + rand() * 80)
        const fill = p.createLinearGradient(0, -width, 0, width)
        fill.addColorStop(0, '#2f5945')
        fill.addColorStop(0.52, `rgb(${energy * 0.56},${energy},${energy * 0.41})`)
        fill.addColorStop(0.59, '#325042')
        fill.addColorStop(1, '#243023')
        p.fillStyle = fill
        p.beginPath()
        p.moveTo(0, 0)
        p.quadraticCurveTo(length * 0.57, -width, length, -0.34 * width)
        p.quadraticCurveTo(length * 0.48, width, 0, 0)
        p.fill()
        p.restore()
      }
      if (k > 0 && rand() < 0.4) {
        for (let j = 0; j < 22; j++) {
          const a = j * 2.39
          const r = Math.sqrt(rand()) * 10
          p.fillStyle = j % 3 === 0 ? '#f9773b' : k === 2 ? '#e46885' : '#c94329'
          p.beginPath()
          p.ellipse(centre + r * Math.sin(a), crest + r * Math.cos(a) - 6, 2.4, 1.42, a, 0, 2 * Math.PI)
          p.fill()
        }
      }
    }
    p.restore()
  }
  const map = new Texture(app.graphicsDevice, {
    name: 'Median garden',
    width: 768,
    height: 192,
    mipmaps: true,
  })
  map.setSource(sheet)
  map.anisotropy = 4
  app.on('destroy', () => map.destroy())
  return map
}

export function planting(b: Fabric, z: number, rand: () => number) {
  const x = (rand() - 0.5) * 1.91
  const spread = 0.55 + rand() * 0.41
  for (const s of [-1, 1]) {
    const tall = 0.425 + 0.267 * rand()
    const k = rand() < 0.44 ? 0 : Math.floor(rand() * 4)
    const w = 1.016 + 0.36 * rand()
    const offset = s * (0.748 + 0.24 * rand())
    b.use(f.shrub).panel(
      [k * 0.25 + 0.002, 0.005, 0.246, 0.99],
      offset,
      0.371 + 0.5 * tall,
      z,
      w,
      tall,
      1.57 * s - 0.375,
    )
    b.panel(
      [k * 0.25 + 0.002, 0.005, 0.246, 0.99],
      offset * 0.91,
      0.42 + 0.48 * tall,
      z + 0.26,
      w,
      tall,
      0.29 * s,
    )
  }
  if (rand() > 0.36) return
  b.use(f.matte)
  const tint = rand() > 0.42 ? 0x659449 : 0x9b9e53
  for (let j = 0; j < 11; j++) {
    const a = 2.4 * j + z
    const l = spread * (0.59 + 0.42 * rand())
    const h = 0.317 + rand() * 0.453
    const width = 0.039 + rand() * 0.039
    const bend = 0.183 + rand() * 0.144
    const c = Math.cos(a),
      s = Math.sin(a)
    const color = shade(tint, 0.48 + rand() * 0.69)
    let base = -1
    for (let i = 0; i < 5; i++) {
      const t = i / 5,
        r = Math.sin(0.015 + t * 3.1)
      const y = 0.418 + t * h + bend * Math.sin(t * 2.96)
      const w = width * r
      const dx = x + c * l * t * t,
        dz = z + s * l * t * t
      const bright = 0.322 + 0.73 * t
      const next = b.point([dx - s * w, y - 0.012 * r, dz + c * w], shade(color, bright * 0.68))
      b.point([dx + s * w, y - 0.018 * r, dz - c * w], shade(color, bright * 0.98))
      if (base >= 0) b.indices.push(base, next, next + 1, base, next + 1, base + 1)
      base = next
    }
    const tip = b.point([x + c * l, 0.418 + h + bend * Math.sin(2.96), z + s * l], shade(color, 1.05))
    b.indices.push(base, tip, base + 1)
  }
}

export function palm(b: Fabric, x: number, z: number, seed: string, high = false) {
  const rand = stream(speedrunSeed, seed)
  const h = (high ? 6.31 : 4.7) + rand() * 1.7
  const crown: Point = [x + 0.21, h, z + 0.19]
  b.use(f.matte).openPole(0x6a5246, [x, 0.17, z], [x - 0.13, h * 0.54, z - 0.11], 0.173, 0.129, 6)
  b.openPole(0x6a5a46, [x - 0.13, h * 0.54, z - 0.11], crown, 0.13, 0.11, 6)
  b.use(f.cement).pole(0x596257, [x, 0.16, z], [x, 0.59, z], 0.615, 0.68, 8)
  b.use(f.matte).pole(0x30291f, [x, 0.59, z], [x, 0.61, z], 0.65, 0.66, 8)
  b.openPole(0x606d36, [x + 0.143, h - 0.97, z + 0.113], crown, 0.121, 0.189, 6)
  for (let j = 0; j < 16; j++) {
    const a = j * 2.399 + rand() * 0.174,
      length = 1.84 + rand() * 1.64
    const c = Math.cos(a),
      s = Math.sin(a)
    const lift = j < 8 ? 0.78 + rand() * 0.524 : rand() * 0.6
    const tint = [0x3c9b57, 0x378354, 0x5d9542, 0x518236][j % 4] ?? 0x6d9356
    function point(t: number, side: number, dy: number): Point {
      return [
        crown[0] + c * length * t - side * s,
        h + (lift * t * 1.97 - 1.6 * t * t) * 1.13 + dy,
        crown[2] + s * length * t + side * c,
      ]
    }
    let tip = crown
    for (let i = 0; i < 8; i++) {
      const t = i / 8
      const next = point(t + 0.125, 0, 0)
      b.face(0x709646, tip, next, point(t + 0.125, 0.035, -0.028), point(t, 0.035, -0.028))
      for (const q of [-1, 1]) {
        const w = q * (0.36 + 0.178 * rand()) * Math.sin(t * 2.72 + 0.29)
        b.face(
          shade(tint, 0.79 + rand() * 0.42),
          point(t, 0, 0),
          point(t + 0.106, 0, 0),
          point(t + 0.196, w * 0.85, -0.475),
          point(t + 0.221, w, -0.621),
        )
      }
      tip = next
    }
  }
}
