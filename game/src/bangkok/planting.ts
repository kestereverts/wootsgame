import { type AppBase, Texture } from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'
import type { Point } from '../world/mesh.ts'
import { type Fabric, finish as f } from './geometry.ts'
import type { StreetKit } from './street-kit.ts'

export function hedge(app: AppBase) {
  const sheet = document.createElement('canvas')
  sheet.width = 1024
  sheet.height = 256
  const p = sheet.getContext('2d')
  if (!p) throw new Error('Missing median planting')
  p.scale(4 / 3, 4 / 3)
  const rand = stream(speedrunSeed, 'Rain on ixora')
  for (let k = 0; k < 4; k++) {
    p.save()
    p.translate(192 * k, 0)
    p.beginPath()
    p.rect(1, 1, 190, 190)
    p.clip()
    for (let i = 0; i < 26; i++) {
      const centre = 23 + 146 * rand(),
        crest = 14 + rand() * 87 + (centre - 96) ** 2 * 0.0024
      const x = 32 + rand() * 131
      p.lineWidth = 1.01
      p.strokeStyle = '#847713'
      p.beginPath()
      p.moveTo(x, 193)
      p.quadraticCurveTo(x, 121, centre, crest)
      p.stroke()
      for (let j = 0; j < 18; j++) {
        const d = rand()
        const side = j % 2 ? 1 : -1
        const base = x + (centre - x) * d * d,
          tip = 183 - (183 - crest) * d
        const a = side * (0.56 + 0.83 * rand()) - 1.54
        const y = tip + rand() * 5
        p.save()
        p.translate(base, y)
        p.rotate(a)
        const length = 8 + rand() * 18
        const width = 4.1 + rand() * 7.3
        const energy = Math.floor(22 + 60 * d + rand() * 75)
        const fill = p.createLinearGradient(0, -width, 0, width)
        // Encode leaf slopes in red and green, vigour or flower type in blue.
        const nx = Math.round(131 + Math.cos(a) * 66),
          ny = Math.round(109 + rand() * 91)
        fill.addColorStop(0, `rgb(${nx},${ny - 53},${energy * 0.56})`)
        fill.addColorStop(0.43, `rgb(${nx - 34},${ny},${energy * 1.09})`)
        fill.addColorStop(0.52, `rgb(${nx + 32},${ny + 34},${energy * 0.79})`)
        fill.addColorStop(1, `rgb(${nx},${ny + 12},${energy * 0.67})`)
        p.fillStyle = fill
        p.beginPath()
        p.moveTo(0, 0)
        p.quadraticCurveTo(length * 0.57, -width, length, -0.34 * width)
        p.quadraticCurveTo(length * 0.48, width, 0, 0)
        p.fill()
        p.strokeStyle = `rgb(${nx},${ny + 43},${energy * 1.08})`
        p.lineWidth = 0.73
        p.beginPath()
        p.moveTo(0, 0)
        p.lineTo(length * 0.85, -width * 0.193)
        p.stroke()
        p.restore()
      }
      if (k > 0 && rand() < 0.26) {
        for (let j = 0; j < 17; j++) {
          const a = j * 2.39
          const r = Math.sqrt(rand()) * 9
          p.fillStyle = j % 3 === 0 ? '#979fea' : k === 2 ? '#61cafa' : '#b675dc'
          p.beginPath()
          p.ellipse(centre + r * Math.sin(a), crest + r * Math.cos(a) - 6, 2.29, 1.61, a, 0, 2 * Math.PI)
          p.fill()
        }
      }
    }
    p.restore()
  }
  const map = new Texture(app.graphicsDevice, {
    name: 'Median garden',
    width: 1024,
    height: 256,
    mipmaps: true,
  })
  map.setSource(sheet)
  map.anisotropy = 4
  app.on('destroy', () => map.destroy())
  return map
}

export function planting(b: Fabric, kit: StreetKit, z: number, rand: () => number) {
  const rise = 0.78 + 0.18 * Math.sin(z * 0.72) + rand() * 0.22
  for (const s of [-1, 1]) {
    const x = s * (0.781 + rand() * 0.211)
    for (let i = 0; i < 3; i++) {
      const a = s * 1.047 * i + rand() * 0.722
      const u = Math.cos(a) * 0.49,
        v = Math.sin(a) * 0.51
      const k = rand() < 0.43 ? 0 : Math.floor(rand() * 4)
      const h = rise * (0.41 + 0.399 * rand())
      const tip = s * (i - 1) * 0.245
      const base: Point = [x, 0.36, z + rand() * 0.25 + 0.1 * s]
      const leaf = (w: number, t: number): Point => [
        base[0] + u * w + tip * t,
        base[1] + h * t,
        base[2] + v * w,
      ]
      b.use(f.shrub).print(
        [k * 0.25 + 0.002, 0.005, 0.246, 0.99],
        [leaf(-0.97, 0), leaf(0.97, 0), leaf(1, 1), leaf(-1, 1)],
        rand() < 0.24 ? 0xffdfae : 0xd3cdb3,
      )
    }
  }
  if (rand() < 0.273) kit.rosette(b, (rand() - 0.5) * 2, 0.401, z, rand() * 6.28, 1, 0.62 + rand() * 0.36)
}

export function palm(b: Fabric, kit: StreetKit, x: number, z: number, seed: string, high = false) {
  const rand = stream(speedrunSeed, seed)
  const height = (high ? 6.31 : 4.7) + rand() * 1.7
  const angle = rand() * Math.PI * 2
  kit.trunk(b, x, 0.18, z, angle, 1, height / 5.5)
  for (let i = 0; i < 19; i++) {
    const k = i < 6 ? 0 : i < 14 ? 1 : 2
    const a = angle + i * 2.399 + rand() * 0.44
    const r = 0.686 + rand() * 0.597
    kit.leaves[k](b, x, height + 0.19 - k * 0.143, z, a, r, 0.53 + rand() * 0.91, r * (0.86 + rand() * 0.21))
  }
}
