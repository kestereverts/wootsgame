import { type Application, PIXELFORMAT_SRGBA8, Texture } from 'playcanvas'

const lettering = 'Tahoma, "Thonburi", "Noto Sans Thai", sans-serif'
const prefixes = ['กจ', 'นย', 'ทม', 'พก', 'กท', 'ขข', 'ชร', 'วล']
export function fleetGraphics(app: Application) {
  const sheet = document.createElement('canvas')
  sheet.width = 1536
  sheet.height = 768
  const g = sheet.getContext('2d')
  if (!g) throw new Error('Missing number plates')
  g.scale(0.75, 0.75)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let i = 0; i < 8; i++) {
    const prefix = prefixes[i] ?? 'กจ'
    const digits = (4037 + i * 1479) % 10000
    for (let kind = 13; kind <= 19; kind++) {
      g.save()
      g.translate(i * 256, (kind - 13) * 128)
      g.fillStyle = kind === 18 ? '#15634c' : kind === 16 ? '#ecf2bf' : kind === 15 ? '#b93718' : '#e9e4d7'
      g.fillRect(0, 0, 256, 128)
      if (kind === 13 || kind === 19) {
        g.strokeStyle = '#293434'
        g.lineWidth = 4
        g.strokeRect(6, 5, 244, 118)
        g.fillStyle = '#18232b'
        g.font = `bold 64px ${lettering}`
        g.fillText(kind === 19 ? prefix : `${prefix}  ${digits}`, 128, kind === 19 ? 32 : 49, 218)
        g.font = `bold 27px ${lettering}`
        g.fillText('กรุงเทพมหานคร', 128, kind === 19 ? 64 : 98, 208)
        if (kind === 19) {
          g.font = '900 47px sans-serif'
          g.fillText(String(digits), 128, 99, 172)
        }
      } else if (kind === 14) {
        g.fillStyle = '#14412b'
        g.font = `bold 42px ${lettering}`
        g.fillText('แท็กซี่มิเตอร์', 128, 38, 235)
        g.font = '900 41px sans-serif'
        g.fillText(`BKK   ·   ${digits}`, 128, 89, 231)
        g.fillRect(14, 113, 228, 7)
      } else if (kind === 15) {
        g.fillStyle = '#fde6ac'
        g.font = `bold 34px ${lettering}`
        g.fillText(i % 2 ? 'นานา' : 'อโศก', 128, 24, 202)
        g.font = '900 86px sans-serif'
        g.fillText(String(16 + 9 * i), 128, 84, 162)
      } else if (kind === 16) {
        g.fillStyle = '#1b2419'
        g.font = '900 63px sans-serif'
        g.fillText('TAXI-METER', 128, 64, 244)
      } else if (kind === 17) {
        g.fillStyle = '#1d3554'
        g.font = `bold 53px ${lettering}`
        g.fillText('รถตู้โดยสาร', 128, 35, 227)
        g.font = 'bold 33px sans-serif'
        g.fillText('BANGKOK   •   10', 128, 91, 221)
      } else {
        g.fillStyle = '#e2f2c7'
        g.font = 'italic 900 68px sans-serif'
        g.fillText('soi', 128, 48, 195)
        g.font = 'bold 26px sans-serif'
        g.fillText('D E L I V E R Y', 128, 99, 209)
      }
      g.restore()
    }
  }
  const map = new Texture(app.graphicsDevice, {
    name: 'Fleet graphics',
    width: sheet.width,
    height: sheet.height,
    format: PIXELFORMAT_SRGBA8,
    flipY: false,
    mipmaps: true,
  })
  map.setSource(sheet)
  app.on('destroy', () => map.destroy())
  return map
}
