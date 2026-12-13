import { Color, CULLFACE_NONE, PIXELFORMAT_SRGBA8, StandardMaterial, Texture } from 'playcanvas'
import { stopNames } from '../simulation/streets.ts'
import { Batch } from '../world/mesh.ts'
import { projectFromEye } from '../world/projection.ts'
import { rectangle } from '../world/signs.ts'
import type { District } from './district.ts'

export const shops = [
  'B O U L A N G E R I E',
  'Maison Hoffmann',
  'LIBRAIRIE',
  'Café de la Ville',
  'FLEURS',
  'PÂTISSERIE',
  'Optique',
  'Brasserie',
  'Marché',
  'B A N Q U E',
  'Boucherie',
  'HÔTEL DU PARC',
]

export class Lettering {
  private readonly canvas = document.createElement('canvas')
  private readonly ctx: CanvasRenderingContext2D
  private readonly entries = new Map<string, number>()
  private readonly signs = new Batch()
  private readonly uv: number[] = []
  constructor() {
    this.canvas.width = 2048
    this.canvas.height = 1536
    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('Sign atlas unavailable')
    this.ctx = ctx
    for (let i = 0; i < 4; i++) this.printLine(i)
  }
  private printLine(index: number) {
    const c = this.ctx
    c.save()
    c.translate(index * 512, 1024)
    c.fillStyle = '#efe6d6'
    c.fillRect(0, 0, 320, 512)
    c.fillStyle = '#103044'
    c.fillRect(0, 0, 320, 93)
    c.fillStyle = '#e65d42'
    c.fillRect(19, 15, 68, 62)
    c.fillStyle = '#fff1cb'
    c.font = 'bold 47px system-ui'
    c.fillText('10', 20, 63)
    c.font = 'bold 22px system-ui'
    c.fillText('Gare Centrale', 99, 44, 206)
    c.fillStyle = '#ffcb6b'
    c.font = '17px system-ui'
    c.fillText('SAMEDI   05:00', 100, 70)
    c.fillStyle = '#dd5139'
    c.fillRect(37, 130, 7, 216)
    for (const [j, label] of stopNames.entries()) {
      const y = 131 + j * 70
      c.beginPath()
      c.arc(40, y, 12, 0, Math.PI * 2)
      c.strokeStyle = '#c6422c'
      c.lineWidth = 5
      c.fillStyle = j === index ? '#d64932' : '#efe6d6'
      c.fill()
      c.stroke()
      c.fillStyle = '#163343'
      c.font = 'bold 21px system-ui'
      c.fillText(label, 65, y + 7, 230)
      c.font = '16px system-ui'
      c.fillText(`05:${String(j * 2).padStart(2, '0')}`, 66, y + 29)
    }
    c.fillStyle = '#254352'
    c.fillRect(22, 398, 276, 3)
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 6; k++) {
        c.font = '14px system-ui'
        c.fillText(
          `${String(j + 5).padStart(2, '0')}:${String(k * 10).padStart(2, '0')}`,
          23 + 47 * k,
          425 + j * 22,
        )
      }
    c.restore()
  }
  board(index: number, x: number, y: number, z: number, angle: number) {
    this.signs.face(0xffffff, ...rectangle(x, y, z, 1.17, 1.93, angle))
    const u = (index * 512 + 2) / 2048,
      v = 1026 / 1536
    this.uv.push(u, 1534 / 1536, u + 316 / 2048, 1534 / 1536, u + 316 / 2048, v, u, v)
  }
  private entry(label: string, bg: string, ink: string) {
    const key = bg + ink + label
    const item = this.entries.get(key)
    if (item !== undefined) return item
    const id = this.entries.size
    if (id >= 40) throw new Error('Full sign atlas')
    const x = (id % 4) * 512,
      y = Math.floor(id / 4) * 102
    this.entries.set(key, id)
    const c = this.ctx
    c.fillStyle = bg
    c.fillRect(x, y, 512, 102)
    c.strokeStyle = ink
    c.lineWidth = 2
    c.strokeRect(x + 8, y + 7, 496, 88)
    c.fillStyle = ink
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = bg === '#173545' || bg === '#174069' ? 'bold 57px system-ui' : 'bold 62px Georgia, serif'
    if (label === '5 past kebab') {
      c.save()
      c.translate(x + 78, y + 51)
      c.scale(0.65, 1)
      c.lineWidth = 5
      c.beginPath()
      c.arc(0, 0, 36, 0, Math.PI * 2)
      c.moveTo(0, -25)
      c.lineTo(0, 0)
      c.lineTo(15, -26)
      c.stroke()
      c.fillStyle = '#ffb440'
      for (let i = 0; i < 3; i++) c.fillRect(-10 + 2 * i, -24 + 7 * i, 20 - 4 * i, 5)
      c.restore()
      c.fillText(label, x + 297, y + 49, 357)
    } else c.fillText(label, x + 256, y + 54, 464)
    return id
  }
  sign(
    label: string,
    x: number,
    y: number,
    z: number,
    angle: number,
    w: number,
    h: number,
    bg = '#173545',
    ink = '#fff0c7',
  ) {
    const i = this.entry(label, bg, ink)
    this.signs.face(0xffffff, ...rectangle(x, y, z, w, h, angle))
    const u = ((i % 4) * 512 + 2) / 2048,
      v = (Math.floor(i / 4) * 102 + 2) / 1536
    this.uv.push(u, v + 98 / 1536, u + 508 / 2048, v + 98 / 1536, u + 508 / 2048, v, u, v)
  }
  finish(city: District) {
    const app = city.app
    const map = new Texture(app.graphicsDevice, {
      name: 'Enseignes',
      width: this.canvas.width,
      height: this.canvas.height,
      format: PIXELFORMAT_SRGBA8,
      flipY: false,
      mipmaps: true,
    })
    map.setSource(this.canvas)
    map.anisotropy = 8
    const mat = new StandardMaterial()
    mat.name = 'Lettering'
    mat.useLighting = false
    mat.diffuse = Color.BLACK
    mat.emissive = new Color(0.94, 0.91, 0.85)
    mat.emissiveMap = map
    mat.cull = CULLFACE_NONE
    projectFromEye(mat)
    mat.update()
    city.add('Shop and stop signs', this.signs, mat, 850, false, city.detail, this.uv)
    app.on('destroy', () => {
      mat.destroy()
      map.destroy()
    })
  }
}
