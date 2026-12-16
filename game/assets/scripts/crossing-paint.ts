import { chromium } from 'playwright-core'
import { size, type Tile, tiles } from './crossing-layout.ts'

const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] })
try {
  const page = await browser.newPage()
  const png = await page.evaluate(
    ({ size, tiles }) => {
      const sheet = document.createElement('canvas')
      sheet.width = sheet.height = size
      const context = sheet.getContext('2d')
      if (!context) throw new Error('Missing canvas')
      const g = context
      let state = 0x317404
      function random() {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return state / 4294967296
      }
      function box(x: number, y: number, w: number, h: number, c: string) {
        g.fillStyle = c
        g.fillRect(x, y, w, h)
      }
      function dot(x: number, y: number, r: number, c: string) {
        g.fillStyle = c
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.fill()
      }
      function letters(text: string, x: number, y: number, font: string, c: string) {
        g.font = font
        g.fillStyle = c
        g.textBaseline = 'middle'
        g.textAlign = 'center'
        g.fillText(text, x, y)
      }
      function bolt(x: number, y: number, r = 4) {
        dot(x - 1, y + 2, r * 1.6, '#49240d88')
        dot(x, y, r * 1.23, '#432d1b')
        dot(x, y, r, '#c4bcb0')
        dot(x, y + 0.9, r * 0.69, '#535457')
        box(x - r * 0.57, y - r * 0.7, r, 2, '#efe5d2')
      }
      function paint(tile: Tile, c: string, draw: (w: number, h: number) => void) {
        const [x, y, w, h] = tile
        g.save()
        g.translate(x, y)
        g.beginPath()
        g.rect(-4, -4, w + 8, h + 8)
        g.clip()
        box(-4, -4, w + 8, h + 8, c)
        draw(w, h)
        g.restore()
        // Extend the paint into the gutter for oblique views and mip levels.
        for (const sign of [-1, 1]) {
          const top = sign < 0 ? y : y + h - 1
          g.drawImage(sheet, x, top, w, 1, x, sign < 0 ? y - 6 : y + h, w, 6)
          const edge = sign < 0 ? x : x + w - 1
          g.drawImage(sheet, edge, y - 6, 1, h + 12, sign < 0 ? x - 6 : x + w, y - 6, 6, h + 12)
        }
      }
      function age(w: number, h: number, wear: number) {
        const n = (w * h) / 2000
        for (let j = 0; j < n * 1.8; j++) {
          const x = random() * w,
            y = random() * h
          const r = 6 + random() * Math.min(90, h)
          const grd = g.createRadialGradient(x, y, 0, x, y, r)
          grd.addColorStop(0, random() < 0.6 ? '#36241929' : '#ffffed1b')
          grd.addColorStop(1, '#56392200')
          g.fillStyle = grd
          g.fillRect(x - r, y - r, 2 * r, 2 * r)
        }
        for (let j = 0; j < n * 2 * wear; j++) {
          const x = random() * w,
            y = random() * h
          const drip = g.createLinearGradient(x, y, x, y + 75)
          drip.addColorStop(0, '#63290064')
          drip.addColorStop(1, '#45180000')
          g.fillStyle = drip
          g.fillRect(x, y, 1 + random() * 5, 75)
        }
        for (let j = 0; j < n * 14 * wear; j++) {
          const x = random() * w
          const a = random() ** 3
          const y = random() < 0.45 ? random() * h : random() < 0.5 ? a * h : (1 - a) * h
          const r = 0.25 + random() ** 6 * 4
          const tint = random() < 0.34 ? '#d8c6a9b5' : random() < 0.5 ? '#672908d9' : '#342f31b3'
          for (let i = 0; i < 5; i++) {
            const px = x + (random() - 0.5) * r * 3,
              py = y + (random() - 0.5) * r * 1.8
            box(px, py, random() * r + 0.5, random() * r + 0.5, tint)
          }
        }
        for (let j = 0; j < n * 1.9; j++) {
          const x = random() * w,
            y = random() * h
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + random() * 31, y + random() * 21 - 10)
          g.lineWidth = random() + 0.3
          g.strokeStyle = random() < 0.6 ? '#30281750' : '#fff4d883'
          g.stroke()
        }
        const grime = g.createLinearGradient(0, 0, 0, h)
        for (const [t, col] of [
          [0, '#fff7de38'],
          [0.04, '#00000018'],
          [0.16, '#00000000'],
          [0.7, '#00000002'],
          [0.96, '#3b1a013b'],
          [1, '#1b100870'],
        ] as const)
          grime.addColorStop(t, col)
        g.fillStyle = grime
        g.fillRect(0, 0, w, h)
      }
      paint(tiles.cross, '#e9e9d8', (w, h) => {
        box(0, 0, w, h, '#7c241c')
        box(5, 5, w - 10, h - 10, '#f2eed9')
        box(10, 10, w - 20, h - 20, '#332e28')
        box(13, 13, w - 26, h - 26, '#eeeada')
        for (const x of [25, w - 25]) for (const y of [26, h - 26]) bolt(x, y, 5)
        letters('ระวัง', 216, 83, 'bold 106px Tahoma', '#151819')
        letters('รถไฟ', w - 216, 83, 'bold 106px Tahoma', '#151819')
        for (const x of [375, w - 375]) bolt(x, 72, 6)
        age(w, h, 0.65)
      })
      for (const [tile, half] of [
        [tiles.arm, 0],
        [tiles.tip, 1],
      ] as const)
        paint([...tile], '#f4eed7', (w, h) => {
          for (let x = 0; x < w; x += w / 2) {
            box(x + w / 4, 0, w / 4, h, '#ec1619')
            box(x + w / 4, 0, 2, h, '#70231c')
            for (let j = 6; j < h; j += 5) {
              for (let i = 0; i < w / 2; i += 6) box(x + i + (j % 2) * 3, j, 2, 2, '#fff4b448')
            }
            for (const dx of [18, 232]) for (const y of [10, 54]) bolt(x + dx, y, 2.4)
          }
          for (let i = 0; i < 4; i++) {
            const x = random() * (w - 150)
            box(x, random() * h, 35 + random() * 100, 1, '#78322eaa')
          }
          if (half) {
            box(86, 20, 73, 23, '#f6edd2')
            for (const x of [94, 105, 116, 127, 138, 149]) box(x, 23, 4, 17, '#483022')
          }
          box(0, 1, w, 3, '#f8eaca9d')
          box(0, h - 4, w, 3, '#6d431882')
          age(w, h, 0.92)
        })
      paint(tiles.mast, '#27292c', (w, h) => {
        for (let i = 0; i < 8; i += 2) box((i * w) / 8, 0, w / 8, h, '#ede7d6')
        age(w, h, 1.58)
      })
      paint(tiles.cabinet, '#e7a52c', (w, h) => {
        box(0, 0, w, 18, '#8e530e')
        box(10, 16, w - 20, h - 36, '#683a19')
        box(13, 19, w - 26, h - 42, '#e89c22')
        for (const x of [24, w - 24]) for (const y of [35, h - 39]) bolt(x, y)
        for (let y = 53; y < 138; y += 14) {
          box(48, y, w - 96, 7, '#533820')
          box(48, y - 2, w - 96, 5, '#ffb934')
          box(48, y - 3, w - 96, 1, '#ffdd8f')
        }
        box(68, 159, 156, 56, '#332e29')
        letters('RAILWAY', 146, 175, 'bold 20px sans-serif', '#d2c49c')
        letters('BKK   04 / 317', 146, 198, 'bold 16px monospace', '#fefad7')
        for (const x of [75, w - 75]) bolt(x, 168, 2)
        box(25, 357, 242, 42, '#ffca50')
        for (let i = 0; i < 6; i++) {
          g.beginPath()
          g.moveTo(25 + i * 39, 399)
          g.lineTo(45 + i * 39, 357)
          g.lineTo(64 + i * 39, 357)
          g.lineTo(44 + i * 39, 399)
          g.fillStyle = '#25242a'
          g.fill()
        }
        age(w, h, 1.8)
      })
      paint(tiles.train, '#f4eedf', (w, h) => {
        for (const [pad, c] of [
          [0, '#2d2927'],
          [5, '#ece8d6'],
          [10, '#ae2b1d'],
          [31, '#ebe6cd'],
        ] as const) {
          g.fillStyle = c
          g.beginPath()
          g.moveTo(w / 2, pad)
          g.lineTo(w - pad * 0.83, h - pad * 0.5)
          g.lineTo(pad * 0.83, h - pad * 0.5)
          g.fill()
        }
        const ink = '#1c2023'
        box(101, 193, 119, 20, ink)
        box(105, 161, 91, 36, ink)
        box(162, 135, 45, 65, ink)
        box(156, 130, 56, 7, ink)
        box(171, 143, 25, 26, '#eae6cf')
        box(114, 140, 21, 24, ink)
        box(110, 135, 29, 9, ink)
        for (let x = 118; x < 205; x += 29) dot(x, 217, 12, ink)
        for (const [x, y, r] of [
          [130, 121, 7],
          [144, 111, 10],
          [159, 102, 12],
          [154, 89, 10],
        ] as const)
          dot(x, y, r, ink)
        for (const [x, y] of [
          [158, 60],
          [60, 246],
          [256, 246],
        ] as const)
          bolt(x, y)
        age(w, h, 0.48)
      })
      paint(tiles.panel, '#424347', (w, h) => age(w, h, 2))
      paint(tiles.steel, '#b9b9b0', (w, h) => age(w, h, 1.5))
      paint(tiles.collar, '#fed12f', (w, h) => {
        for (let x = -32; x < w + 80; x += 80) {
          g.fillStyle = '#24262b'
          g.beginPath()
          g.moveTo(x, 0)
          g.lineTo(x + 40, 0)
          g.lineTo(x - 15, h)
          g.lineTo(x - 55, h)
          g.fill()
        }
        age(w, h, 1.3)
      })
      for (const tile of [tiles.lens, tiles.marker])
        paint(tile, '#4e0406', (w, h) => {
          const r = w / 2
          dot(r, r, r * 0.97, '#a5180d')
          dot(r, r, r * 0.88, '#62050b')
          for (let row = -9; row <= 9; row++)
            for (let col = -9; col <= 9; col++) {
              const x = (col + 0.5 * (row & 1)) * 0.112,
                y = row * 0.098
              if (x * x + y * y > 0.71) continue
              dot(r * (1 + x), r * (1 + y), r * 0.048, random() < 0.16 ? '#ea3014' : '#ff421c')
              dot(r * (1 + x), r * (1 + y), r * 0.026, '#ffad60')
            }
          const gloss = g.createLinearGradient(0, 0, w * 0.25, h)
          gloss.addColorStop(0, '#ffd3c566')
          gloss.addColorStop(0.35, '#ffd3c500')
          gloss.addColorStop(0.95, '#2f010137')
          g.fillStyle = gloss
          g.fillRect(0, 0, w, h)
        })
      return sheet.toDataURL('image/png').split(',')[1]
    },
    { size, tiles },
  )
  if (!png) throw new Error('No crossing paint')
  await Bun.write(new URL('../textures/bangkok-crossing.png', import.meta.url), Buffer.from(png, 'base64'))
} finally {
  await browser.close()
}
