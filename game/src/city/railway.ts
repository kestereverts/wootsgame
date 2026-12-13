import type { BusView } from '../simulation/bus.ts'
import { elevation } from '../simulation/streets.ts'
import { Batch, shade } from '../world/mesh.ts'
import { signCase } from '../world/signs.ts'
import type { District } from './district.ts'
import { arch } from './landmarks.ts'
import type { Lettering } from './lettering.ts'
import { railX as crossing, expressX, railZ as z } from './timetable.ts'

const iron = 0x20363d,
  steel = 0x496766,
  stone = 0xb39472,
  brass = 0xb58244
const deck = elevation(crossing, z) + 10.029

function railwayCar(b: Batch, x: number, cab: number) {
  const coach = 0xe7dcbf,
    red = 0xac3136,
    glass = 0x1b2c37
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
        b.box(i % 3 ? 0x314958 : 0x9e8361, k, 2.771, side, 1.29, 1.157, 0.041)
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
          10,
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

export function railway(city: District, signs: Lettering, run: BusView) {
  const bridge = new Batch(),
    rails = new Batch()
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const u = crossing + s * (13.47 + 18 * i)
      const top = deck - 1.026
      const spring = top - 6.454
      arch(bridge, u + s * 9, spring, z, 7.36, 5.61, 8.7, 0.645, top, 12)
      bridge.box(shade(stone, 1 - 0.078 * (i % 3)), u, spring - 9.68, z, 3.62, 19.36, 9.25, 0, 0.89)
      bridge.box(0xdeb783, u, spring - 0.112, z, 3.805, 0.398, 9.53)
      bridge.box(0xad8564, u, top + 0.168, z, 18.022, 0.376, 9.24)
      bridge.box(0xddbc95, u, top + 0.411, z, 18.037, 0.148, 9.37)
    }
    const span = z + s * 4.32
    bridge.box(iron, crossing, deck - 0.837, span, 24.824, 1.638, 0.52)
    bridge.box(steel, crossing, deck + 0.102, span, 25.89, 0.279, 0.86)
    bridge.box(steel, crossing, deck - 1.702, span, 25.967, 0.23, 0.893)
    bridge.box(0x152d2f, crossing, deck - 0.806, z, 25.166, 0.81, 8.446)
    for (let i = 0; i < 15; i++) {
      const x = crossing - 11.42 + i * 1.63
      bridge.box(steel, x, deck - 0.81, span, 0.102, 1.56, 0.694)
      for (let j = 0; j < 4; j++)
        rails.box(brass, x, deck - 0.14 - j * 0.424, span + s * 0.357, 0.09, 0.089, 0.057)
      if (i % 2 === 0) bridge.box(iron, x, deck - 0.936, z, 0.266, 0.961, 8.616)
    }
    rails.box(iron, crossing, deck + 1.313, span, 356.3, 0.092, 0.101)
    for (let i = -40; i <= 40; i++)
      rails.box(iron, crossing + i * 4.41, deck + 0.548, span, 0.12, 1.473, 0.096)
    rails.box(iron, crossing, deck - 0.041, z + s * 0.72, 358, 0.132, 0.076)
    for (let i = -6; i < 6; i++) {
      const x = crossing + (i + 0.5) * 27.3
      rails.box(iron, x, deck + 3.474, z + s * 3.646, 0.214, 7.546, 0.184)
      rails.box(steel, x, deck + 7.13, z, 0.227, 0.232, 7.672)
      rails.pole(iron, [x, deck + 5.454, z + s * 3.644], [x, deck + 7.12, z + s * 2.087], 0.077)
    }
  }
  rails.box(iron, crossing, deck + 6.219, z, 367.42, 0.065, 0.046)
  signCase(bridge, 0x214241, [crossing, deck - 0.821, z - 4.8], [7.934, 0.96, 0.16], [0.228, 0.139], Math.PI)
  signs.sign('BON VOYAGE', crossing, deck - 0.821, z - 4.88, Math.PI, 7.934, 0.96, '#173c3d')
  const span = city.add('Bonnevoie · railway bridge', bridge, city.light.masonry, 548, true)
  const wire = city.add('Contact wire', rails, city.light.solid, 270, false)
  const train = new Batch()
  for (let i = -2; i < 3; i++) railwayCar(train, i * 21.806, Math.abs(i) === 2 ? Math.sign(i) : 0)
  const express = city.add('First train to the south', train, city.light.masonry, 460, false)
  return (overhead: boolean) => {
    if (!express || !span || !wire) return
    const gap = Math.abs(run.z - z)
    const hidden = overhead && gap < 17 && Math.abs(run.x - crossing) < 35
    if (hidden) {
      span.enabled = wire.enabled = false
    }
    const tx = expressX(run.ticks)
    express.enabled =
      !hidden && Math.abs(tx - crossing) < 216 && Math.hypot(run.x - crossing, run.z - z) < 347
    if (express.enabled) express.setPosition(tx, deck, z)
  }
}
