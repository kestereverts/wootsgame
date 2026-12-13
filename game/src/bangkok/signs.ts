import { type Application, PIXELFORMAT_SRGBA8, Texture } from 'playcanvas'
import { districts } from '../simulation/avenue.ts'
import type { Rect } from './geometry.ts'

const stores = [
  ['เป็ดย่าง', 'ROAST DUCK'],
  ['มินิมาร์ท', '24   MINI MART'],
  ['ก๋วยเตี๋ยว', 'NOODLES'],
  ['ร้านดอกไม้', 'LOTUS'],
  ['อู่ช่าง', 'MOTO SERVICE'],
  ['กาแฟ', 'COFFEE'],
  ['ร้านขายยา', 'PHARMACY'],
  ['ผลไม้สด', 'FRESH FRUIT'],
  ['ข้าวหน้าเป็ด', 'RIVER KITCHEN'],
  ['ตลาด', 'SOI 24'],
  ['บะหมี่', 'EGG NOODLES'],
  ['ดอกไม้', 'PAK KHLONG'],
  ['ซ่อมมอเตอร์ไซค์', 'SOI MOTOR'],
  ['เบเกอรี่', 'BAKERY'],
  ['สมุนไพร', 'HERBAL MEDICINE'],
  ['ไก่ทอด', 'FRIED CHICKEN'],
  ['นานา', districts[0]],
  ['อโศก', districts[1]],
  ['มักกะสัน', districts[2]],
  ['ประตูน้ำ', districts[3]],
  ['เยาวราช', districts[4]],
  ['ตลาดน้อย', districts[5]],
  ['ทางรถไฟ', 'RAIL CROSSING'],
  ['ชิดซ้าย', 'KEEP LEFT'],
  ['ฝนตก', 'MONSOON'],
  ['แม่น้ำ', 'RIVER LINE'],
  ['รถไฟฟ้า', 'SKY TRAIN'],
  ['ไทย', 'THAI SILK'],
  ['LEAK CLUB', 'OPEN WHEN IT RAINS'],
  ['เอกมัย', 'EKAMAI'],
  ['ห้างสรรพสินค้า', 'ORCHID'],
  ['กรุงเทพฯ', 'BANGKOK'],
]
const vertical = [
  'HOTEL',
  '金華酒樓',
  'SODA',
  'NANA',
  '龍鳳大金行',
  '夜市',
  'RIVER',
  'ORBIT',
  '麵家',
  'SIAM',
  'LOTUS',
  'BAR',
  '雙龍酒店',
  '天星大藥房',
  'MANGO',
  'GOLD',
  'สยาม',
  'ตลาด',
  'นานา',
  'ร้านยา',
  'สุขุมวิท',
  'คาเฟ่',
  'อาหาร',
  'เยาวราช',
  'HOTEL',
  '海鮮',
  '大上海',
  'BKK',
  '福星',
  'MOTEL',
  '南洋茶室',
  'ASOK',
]
export const leakClub = 28
const hues = ['#ff376b', '#21dcea', '#ffb332', '#fa39c2', '#358bfa', '#f56535', '#30e6bc', '#f34271']
export const thai = 'Tahoma, "Thonburi", "Noto Sans Thai", sans-serif'
const regions: Rect[] = Array.from({ length: 64 }, (_, i) =>
  i < 32
    ? [(i % 4) * 0.25 + 0.001, Math.floor(i / 4) / 16 + 0.001, 0.248, 0.0605]
    : [(i % 16) / 16 + 0.001, 0.5 + Math.floor((i - 32) / 16) * 0.25 + 0.001, 0.0605, 0.248],
)

export function panel(id: number) {
  const area = regions[id]
  if (!area) throw new Error('Invalid shop sign')
  return area
}

function fascia(g: CanvasRenderingContext2D, id: number, main: string, minor: string) {
  const red = '#9d1c17',
    cream = '#ffefc2',
    green = '#136357'
  const backs = [
    red,
    '#e3dbb7',
    '#251515',
    '#281b31',
    '#13396a',
    '#1b2022',
    green,
    '#314c24',
    '#480c0c',
    '#0c513f',
    '#e3c88a',
    '#122d35',
    '#932316',
    '#cc9d68',
    '#6b0e14',
    '#b41b1c',
  ]
  const gold = '#ffc657'
  const type = [
    gold,
    green,
    cream,
    '#ffb7d0',
    cream,
    '#ffd9a1',
    '#c4ffde',
    '#ffca61',
    '#ffc968',
    '#eef7cd',
    '#721107',
    '#ff77b0',
    '#fff0d9',
    '#3a1c17',
    gold,
    cream,
  ]
  const ink = type[id] ?? cream
  const back = backs[id] ?? red
  g.fillStyle = back
  g.fillRect(0, 0, 512, 128)
  const write = (s: string, x: number, y: number, font: string, w: number, color = ink) => {
    g.font = font
    g.fillStyle = color
    g.fillText(s, x, y, w)
  }
  const band = (x: number, y: number, w: number, h: number, tone: string) => {
    g.fillStyle = tone
    g.fillRect(x, y, w, h)
  }
  const line = (x: number, y: number, w: number, h: number, thickness: number) => {
    g.strokeStyle = ink
    g.lineWidth = thickness
    g.strokeRect(x, y, w, h)
  }
  if (id === 1 || id === 9) {
    for (const y of [5, 109]) {
      band(0, y, 512, 8, id === 1 ? '#e56532' : gold)
      band(0, y + 9, 512, 5, ink)
    }
    band(366, 18, 98, 90, '#cd351b')
    write('24', 415, 65, 'italic 900 68px sans-serif', 87, cream)
    write(main, 190, 57, `900 66px ${thai}`, 302)
    write('M I N I   M A R T', 186, 94, '900 18px sans-serif', 272)
  } else if (id === 0 || id === 8 || id === 14) {
    line(7, 8, 498, 112, 3)
    line(15, 15, 482, 98, 1)
    for (const x of [25, 487]) {
      for (const y of [25, 103]) line(x - 8, y - 8, 16, 16, 3)
    }
    write(main, 181, 64, `bold 71px ${thai}`, 273)
    const words = id === 14 ? '天星藥房' : '金華燒鴨'
    write(words, 407, 49, 'bold 38px serif', 151)
    band(336, 74, 136, 2, ink)
    write(minor, 404, 92, '700 16px serif', 145)
  } else if (id === 2 || id === 10) {
    g.save()
    g.translate(72, 79)
    g.lineWidth = 6
    g.strokeStyle = ink
    g.beginPath()
    g.arc(0, -14, 44, 0.03, Math.PI - 0.03)
    g.moveTo(-44, -14)
    g.lineTo(44, -14)
    g.moveTo(-11, 34)
    g.lineTo(11, 34)
    g.stroke()
    for (const i of [-1, 0, 1]) {
      g.beginPath()
      g.moveTo(i * 17, -23)
      g.bezierCurveTo(i * 17 + 10, -31, i * 17 - 9, -42, i * 17, -53)
      g.stroke()
    }
    g.restore()
    write(main, 309, 54, `bold 72px ${thai}`, 324)
    write(minor, 310, 101, '800 26px serif', 248, id === 2 ? gold : red)
    band(145, 99, 51, 2, ink)
    band(427, 99, 51, 2, ink)
  } else if (id === 3 || id === 11) {
    g.save()
    g.translate(71, 67)
    for (let i = 0; i < 7; i++) {
      g.rotate((Math.PI * 2) / 7)
      g.beginPath()
      g.ellipse(0, -23, 10, 19, 0, 0, Math.PI * 2)
      g.lineWidth = 3
      g.strokeStyle = ink
      g.stroke()
    }
    g.restore()
    g.shadowColor = '#f358b9'
    g.shadowBlur = 12
    write(main, 300, 51, `bold 59px ${thai}`, 305)
    write(minor.split('').join(' '), 305, 94, 'italic 35px serif', 319, cream)
  } else if (id === 4 || id === 12) {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i === 3 ? ink : '#db4435'
      g.beginPath()
      g.moveTo(i * 17 - 41, 11)
      g.lineTo(i * 17 + 18, 11)
      g.lineTo(i * 17 - 14, 117)
      g.lineTo(i * 17 - 73, 117)
      g.fill()
    }
    write(minor, 287, 47, 'italic 900 59px sans-serif', 378)
    band(87, 79, 401, 4, id === 4 ? '#ef6d29' : ink)
    write(main, 302, 105, `bold 32px ${thai}`, 304)
  } else if (id === 5 || id === 13) {
    line(8, 9, 496, 110, 2)
    write(minor, 253, 47, 'italic 700 63px Georgia, serif', 413)
    write(main, 256, 98, `normal 29px ${thai}`, 234)
    band(58, 99, 84, 1, ink)
    band(370, 99, 84, 1, ink)
  } else if (id === 6) {
    band(24, 46, 83, 32, ink)
    band(49, 22, 32, 82, ink)
    write(main, 312, 51, `bold 63px ${thai}`, 298)
    write('P H A R M A C Y', 311, 101, '800 24px sans-serif', 271, cream)
  } else {
    band(15, 11, 483, 4, gold)
    band(15, 113, 483, 4, gold)
    write(main, 163, 66, `bold 66px ${thai}`, 258)
    write(minor, 400, 65, '800 34px sans-serif', 159, cream)
  }
  const roll = g.createLinearGradient(0, 0, 0, 128)
  roll.addColorStop(0, '#1d0b0959')
  roll.addColorStop(0.21, '#ffefd307')
  roll.addColorStop(0.72, '#15141c00')
  roll.addColorStop(1, '#03051047')
  g.fillStyle = roll
  g.fillRect(0, 0, 512, 128)
}

export async function printAtlas(app: Application, next: () => Promise<void>) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 2048
  const g = sheet.getContext('2d')
  if (!g) throw new Error('Bangkok sign printer unavailable')
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const [i, pair] of stores.entries()) {
    const [main = '', minor = ''] = pair
    const guide = i >= 16 && i < 24
    const color = hues[i % 8] ?? '#ff305c'
    g.save()
    g.translate((i % 4) * 512, Math.floor(i / 4) * 128)
    g.fillStyle = guide
      ? i === 22
        ? '#df8a1b'
        : i % 2
          ? '#105975'
          : '#07523f'
      : i % 3 === 0
        ? '#410f2d'
        : '#081833'
    g.fillRect(0, 0, 512, 128)
    g.strokeStyle = guide ? '#e7fffe' : color
    g.lineWidth = 4
    g.strokeRect(7, 7, 498, 114)
    if (i < 16) {
      fascia(g, i, main, minor)
    } else if (guide) {
      g.fillStyle = '#edfffa'
      g.font = `bold 47px ${thai}`
      g.fillText(main, 215, 42, 343)
      g.font = '600 35px sans-serif'
      g.fillText(minor, 215, 92, 350)
      g.beginPath()
      g.moveTo(449, 96)
      g.lineTo(449, 29)
      g.moveTo(426, 53)
      g.lineTo(449, 29)
      g.lineTo(472, 53)
      g.lineWidth = 8
      g.stroke()
    } else if (i === leakClub) {
      g.lineWidth = 6
      g.strokeStyle = '#74f9ff'
      g.beginPath()
      g.moveTo(27, 55)
      g.lineTo(74, 22)
      g.lineTo(121, 55)
      g.moveTo(74, 46)
      g.bezierCurveTo(70, 60, 39, 98, 74, 100)
      g.bezierCurveTo(109, 98, 78, 60, 74, 46)
      g.stroke()
      g.fillStyle = '#ff86d0'
      g.font = 'italic 900 61px sans-serif'
      g.fillText(main, 313, 52, 349)
      g.fillStyle = '#b4fcff'
      g.font = 'bold 26px sans-serif'
      g.fillText(minor, 313, 97, 346)
    } else {
      g.fillStyle = color
      g.shadowColor = color
      g.shadowBlur = 15
      g.font = `bold 65px ${thai}`
      g.fillText(main, 240, 49, 385)
      g.fillStyle = '#ffefd5'
      g.font = 'bold 25px sans-serif'
      g.fillText(minor, 242, 99, 384)
      g.beginPath()
      g.arc(466, 63, 21, 0, Math.PI * 2)
      g.stroke()
      g.font = 'bold 18px sans-serif'
      g.fillText(i === 1 ? '24' : '✦', 466, 64, 35)
    }
    g.restore()
    if (i % 8 === 7) await next()
  }
  for (const [i, line] of vertical.entries()) {
    g.save()
    g.translate((i % 16) * 128, 1024 + Math.floor(i / 16) * 512)
    const neon = hues[(i * 5) % 8] ?? '#ed437d'
    const old = /[\u4e00-\u9fff]/.test(line)
    const rotated = i >= 16 && i < 24
    const paper = i % 5 === 1
    g.fillStyle = paper ? (old ? '#e7bf73' : '#99aca6') : old ? '#6c0615' : i % 3 ? '#0c1027' : '#361134'
    g.fillRect(0, 0, 128, 512)
    g.strokeStyle = old ? '#ff8b23' : neon
    g.lineWidth = 4
    g.shadowColor = g.strokeStyle
    g.shadowBlur = paper ? 0 : 10
    if (i % 3 !== 1) g.strokeRect(9, 8, 110, 496)
    if (old) {
      g.lineWidth = 1.5
      g.strokeRect(15, 14, 98, 484)
    }
    g.fillStyle = paper ? '#67201a' : old ? '#ffdf67' : i % 3 === 1 ? '#e7feff' : neon
    if (rotated) {
      g.translate(64, 256)
      g.rotate(-Math.PI / 2)
      g.font = `bold 88px ${thai}`
      g.fillText(line, 0, 4, 451)
    } else {
      g.font = old ? 'bold 76px serif' : '800 81px sans-serif'
      const pitch = Math.min(98, 449 / line.length)
      for (let j = 0; j < line.length; j++)
        g.fillText(line[j] ?? '', 64, 259 + (j - (line.length - 1) / 2) * pitch, 88)
    }
    g.restore()
    if (i % 8 === 7) await next()
  }
  const map = new Texture(app.graphicsDevice, {
    name: 'Soi signs',
    width: 2048,
    height: 2048,
    format: PIXELFORMAT_SRGBA8,
    flipY: false,
    mipmaps: true,
  })
  map.setSource(sheet)
  map.anisotropy = 8
  app.on('destroy', () => map.destroy())
  return map
}
