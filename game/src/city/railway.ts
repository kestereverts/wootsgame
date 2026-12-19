import type { BusView } from '../simulation/bus.ts'
import { elevation } from '../simulation/streets.ts'
import { Batch } from '../world/mesh.ts'
import { girders, joint } from './architecture/ironwork.ts'
import { track } from './architecture/track.ts'
import { approaches, railHeight, railings } from './architecture/viaduct.ts'
import type { District } from './district.ts'
import { railX as crossing, expressX, railZ as z } from './timetable.ts'

const iron = 0x20363d
const railHead = elevation(crossing, z) + railHeight
const deck = railHead - 0.019

function railwayCar(b: Batch, x: number, cab: number) {
  const coach = 0xe7dcbf,
    red = 0xac3136,
    glass = 0x1e3746
  b.box(iron, x, 0.76, 0, 20.265, 0.58, 2.52)
  b.box(coach, x, 2.81, 0, 21.14, 2.1, 2.96, 0, 0.982)
  b.box(red, x, 1.34, 0, 21.16, 0.842, 2.974)
  b.box(0x515362, x, 3.994, 0, 21.14, 0.323, 2.907, 0, 0.86)
  b.box(0x636370, x + 4.22, 4.23, 0, 4.284, 0.223, 1.762)
  b.box(0x262932, x + 10.819, 2.277, 0, 0.632, 2.826, 2.366)
  for (const s of [-1, 1]) {
    const side = s * 1.49
    b.box(glass, x, 2.754, s * 1.468, 21.085, 1.431, 0.04)
    b.box(0xd59852, x, 3.695, side, 21.11, 0.087, 0.033)
    for (let i = 0; i < 14; i++) {
      const k = x - 9.663 + 1.498 * i
      const door = i === 1 || i === 12
      if (door) {
        b.box(red, k, 2.37, side, 1.464, 2.807, 0.041)
        for (const dir of [-1, 1]) b.box(glass, k + dir * 0.313, 2.67, side + s * 0.027, 0.5, 1.285, 0.031)
      } else {
        b.box(i % 3 ? 0x21394b : 0x9e8361, k, 2.771, side, 1.29, 1.157, 0.041)
        b.box(iron, k, 3.102, side + s * 0.025, 1.29, 0.056, 0.03)
      }
    }
    for (const end of [-1, 1]) {
      b.box(iron, x + end * 7.83, 0.529, s * 1.052, 3.74, 0.56, 0.431)
      for (const k of [-1, 1])
        b.pole(
          0x292a30,
          [x + end * 7.83 + k * 1.143, 0.399, s * 0.718],
          [x + end * 7.83 + k * 1.143, 0.399, s * 1.135],
          0.38,
          0.38,
          12,
        )
    }
    if (cab) {
      if (s < 0) b.box(red, x + cab * 10.643, 2.285, 0, 0.271, 2.722, 2.89)
      b.box(glass, x + cab * 10.807, 2.838, s * 0.704, 0.106, 1.14, 1.214)
      b.box(cab > 0 ? 0xffbc62 : 0xd43b2c, x + cab * 10.83, 1.592, s * 1.114, 0.11, 0.21, 0.286)
    }
  }
  if (!cab) {
    b.pole(iron, [x + 1.6, 4.171, 0], [x - 0.409, 5.024, 0], 0.066)
    b.pole(iron, [x - 0.409, 5.024, 0], [x + 1.136, 6.2, 0], 0.064)
    b.box(iron, x + 1.136, 6.2, 0, 0.114, 0.09, 2.204)
  }
}

export async function railway(city: District, run: BusView, next?: () => Promise<void>) {
  const stone = new Batch(),
    joints = new Batch(),
    steel = new Batch(),
    fittings = new Batch()
  approaches(city, stone, joints)
  const arches = city.add('Bonnevoie · railway bridge', stone, city.light.masonry, 548)
  if (next) await next()
  const rails = new Batch()
  girders(steel, fittings, rails)
  railings(rails, joints)
  track(rails, joints, steel)
  const relief = city.add('Bonnevoie · dressed abutments', joints, city.light.masonry, 95, false)
  const span = city.add('Bonnevoie · BON VOYAGE', steel, city.light.solid, 445)
  const wire = city.add('Contact wire', rails, city.light.solid, 270, false)
  const fixings = city.add('Bonnevoie · ironwork', fittings, city.light.solid, 92, false)
  const structure = [arches, relief, span, wire, fixings]
  for (const piece of structure) piece?.setPosition(crossing, railHead, z)
  const mirror = new Batch()
  mirror.box(0x385058, 0, -0.368, 0, joint * 2, 2.894, 8.53)
  for (const s of [-1, 1]) {
    mirror.box(0xc3a780, s * 13.134, -5.216, 0, 4.732, 10.161, 9.408)
    mirror.box(0xb89c7c, s * 31, -1.079, 0, 34, 2.08, 8.69)
  }
  city.reflect(mirror, crossing, railHead, z, 0)
  if (next) await next()
  const train = new Batch()
  for (let i = -2; i < 3; i++) railwayCar(train, i * 21.806, Math.abs(i) === 2 ? Math.sign(i) : 0)
  const express = city.add('First train to the south', train, city.light.traffic, 460, false)
  return (overhead: boolean) => {
    if (!express) return
    const gap = Math.abs(run.z - z)
    const hidden = overhead && gap < 17 && Math.abs(run.x - crossing) < 35
    if (hidden) {
      if (span) span.enabled = false
      if (fixings) fixings.enabled = false
    }
    const tx = expressX(run.ticks)
    express.enabled =
      !hidden && Math.abs(tx - crossing) < 216 && Math.hypot(run.x - crossing, run.z - z) < 347
    if (express.enabled) express.setPosition(tx, deck, z)
  }
}
