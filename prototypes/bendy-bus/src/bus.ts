import { Application, Entity } from 'playcanvas'
import { Shape } from './geometry.ts'
import { angle, driveAxle, rearAxle, wheelbase, type Run } from './drive.ts'

const yellow = 0xffb521,
  dark = 0x172334,
  glass = 0x28445c,
  white = 0xfff9df
const deg = 180 / Math.PI

function body(app: Application, front: boolean) {
  const b = new Shape()
  const sign = front ? 1 : -1
  const length = front ? 9.8 : 6.9
  const end = sign * (length + 0.65),
    mid = sign * (length / 2 + 0.65)
  const panel = (c: number, y: number, h: number, w: number, d = length) => b.box(c, 0, y, mid, w, h, d)
  panel(dark, 0.51, 0.5, 2.4, length - 0.1)
  panel(yellow, 0.94, 1.14, 2.52)
  panel(white, 1.35, 0.17, 2.54, length + 0.014)
  panel(dark, 2.21, 1.53, 2.54, length + 0.013)
  panel(yellow, 3.04, 0.17, 2.56, length + 0.02)
  panel(white, 3.16, 0.11, 2.49)
  panel(0x46525b, 0.32, 0.11, 2.53, length + 0.016)
  for (const s of [-1, 1]) {
    const count = front ? 7 : 5
    const step = (length - 0.15) / count
    for (let i = 0; i < count; i++) {
      const z = sign * (0.72 + (i + 0.5) * step)
      b.box(glass, s * 1.275, 2.22, z, 0.02, 1.27, step - 0.07)
      b.box(0x507592, s * 1.288, 2.61, z, 0.01, 0.46, step - 0.07)
      b.box(0x7197a9, s * 1.294, 2.8, z, 0.01, 0.08, step - 0.07)
      if (s === 1 && (front ? i === 6 || i === 2 : i === 1)) {
        b.box(dark, s * 1.296, 1.58, z, 0.025, 2.53, 1.24)
        for (const j of [-1, 1]) b.box(glass, 1.317, 1.64, z + j * 0.295, 0.016, 2.23, 0.51)
        b.box(white, 1.32, 0.42, z, 0.02, 0.055, 1.21)
      }
    }
    b.box(0xff7822, 1.27 * s, 0.65, mid, 0.015, 0.11, length)
    for (let i = 0; i < 3; i++)
      b.box(0xffec8d, 1.28 * s, 0.76, mid + (i - 1) * (length / 2 - 0.23), 0.03, 0.095, 0.16)
    if (front) {
      b.box(dark, 1.44 * s, 2.68, end - 0.32, 0.38, 0.07, 0.07)
      b.box(dark, 1.61 * s, 2.47, end - 0.22, 0.13, 0.43, 0.22)
    }
  }
  b.box(0xd0d5d5, 0, 3.32, mid, 1.83, 0.24, 2.92, 1.65, 2.77)
  for (let i = 0; i < 2; i++) {
    b.round(0x506177, 0, 3.45, mid - 0.62 + i * 1.24, 0.49, 0.035, 16)
    for (let j = -3; j <= 3; j++)
      b.box(0x939fa8, 0, 3.475, mid - 0.62 + i * 1.24 + j * 0.11, 0.96 - Math.abs(j) * 0.1, 0.02, 0.038)
  }
  for (const y of [-1, 1]) b.box(0xd6d2c5, y * 1.06, 3.23, mid, 0.045, 0.06, length - 0.14)
  const face = (c: number, x: number, y: number, w: number, h: number, d: number) =>
    b.box(c, x, y, end + sign * d, w, h, 0.025)
  face(dark, 0, 0.49, 2.53, 0.2, 0.01)
  face(glass, 0, front ? 1.95 : 2.08, 2.29, front ? 1.79 : 1.04, 0.02)
  face(0x46647a, 0, 2.43, 2.29, 0.31, 0.033)
  face(dark, 0, 2.75, 1.12, 0.41, 0.05)
  // Amber dot-matrix line number, legible from either end.
  const digits = ['0100111', '1100101', '0100101', '0100101', '1110111']
  digits.forEach((row, i) =>
    [...row].forEach((v, j) => {
      if (v === '1') face(0xffcf48, sign * (3 - j) * 0.069, 2.75 + (2 - i) * 0.063, 0.059, 0.054, 0.072)
    }),
  )
  for (const s of [-1, 1]) {
    face(dark, s * 1.095, 0.94, 0.24, 0.63, 0.03)
    face(front ? white : 0xe63c2b, s * 1.095, 0.95, 0.18, 0.49, 0.05)
    face(0xffc14d, s * 1.095, 1.1, 0.18, 0.11, 0.07)
    face(white, s * 1.095, 0.76, 0.18, 0.07, 0.07)
  }
  if (!front) {
    for (let i = 0; i < 5; i++) face(0x433e38, 0, 1.02 + i * 0.067, 1.62, 0.038, 0.03)
    face(0xffe26e, 0, 0.78, 0.62, 0.155, 0.03)
    for (let i = 0; i < 6; i++) face(dark, (i - 2.5) * 0.079, 0.78, 0.045, 0.081, 0.05)
    face(0xe83e2a, 0, 3.025, 0.8, 0.067, 0.04)
    // Luxembourg tricolour.
    ;[0xf44755, white, 0x33b8ee].forEach((c, i) => face(c, -0.9, 1.86 - 0.055 * i, 0.27, 0.055, 0.05))
  }
  const chassis = new Entity(front ? 'Bus front' : 'Bus rear')
  app.root.addChild(chassis)
  const shell = b.make(app, front ? 'Front body' : 'Rear body')
  shell.reparent(chassis)
  return { chassis, shell }
}

export function buildBus(app: Application) {
  const front = body(app, true),
    rear = body(app, false)
  const wheels = [driveAxle + wheelbase, driveAxle, -rearAxle].flatMap((z, i) =>
    [-1, 1].map((s) => {
      const wheel = new Shape()
      wheel.round(0x131b26, 0, 0, 0, 0.535, 0.33, 24, 0.535, true)
      wheel.round(0xabb0b3, s * 0.172, 0, 0, 0.334, 0.04, 24, 0.334, true)
      wheel.round(0x394751, s * 0.197, 0, 0, 0.225, 0.025, 18, 0.225, true)
      wheel.round(0xd8d8cc, s * 0.218, 0, 0, 0.122, 0.025, 12, 0.122, true)
      wheel.box(0x596573, s * 0.224, 0.27, 0, 0.02, 0.056, 0.065)
      const entity = wheel.make(app, 'Wheel ' + i + ' ' + s)
      entity.reparent(z > 0 ? front.chassis : rear.chassis)
      entity.setLocalPosition(s * 1.17, 0.535, -z)
      return { entity, steers: i === 0 }
    }),
  )
  const folds = Array.from({ length: 15 }, (_, i) => {
    const b = new Shape(),
      w = i % 2 ? 2.46 : 2.35
    b.box(i % 2 ? 0x778087 : 0x303743, 0, 1.76, 0, w, 2.77, 0.165)
    return b.make(app, 'Bellows ' + i)
  })
  return (bus: Run) => {
    for (const [part, h] of [
      [front, bus.h],
      [rear, bus.tail],
    ] as const) {
      part.chassis.setPosition(bus.x, 0, -bus.y)
      part.chassis.setEulerAngles(0, -h * deg, 0)
    }
    // Both bodies pitch about the articulation. Wheel hubs stay on the rigid frame.
    front.shell.setLocalEulerAngles(bus.pitch * deg, 0, bus.roll * deg)
    rear.shell.setLocalEulerAngles(bus.pitch * deg, 0, bus.rearRoll * deg)
    const bend = angle(bus.h - bus.tail)
    folds.forEach((part, i) => {
      const t = i / (folds.length - 1)
      const h = bus.tail + t * bend
      const d = (t - 0.5) * 1.3
      part.setPosition(bus.x + Math.sin(h) * d, 0, -bus.y - Math.cos(h) * d)
      part.setEulerAngles(bus.pitch * deg, -h * deg, 0)
      part.rotateLocal(0, 0, (bus.rearRoll + (bus.roll - bus.rearRoll) * t) * deg)
    })
    for (const { entity, steers } of wheels)
      entity.setLocalEulerAngles((-bus.travel / 0.535) * deg, steers ? -bus.steer * deg : 0, 0)
  }
}
