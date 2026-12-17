import { speedrunSeed, stream } from '../simulation/random.ts'
import type { Point } from '../world/mesh.ts'
import { type Fabric, finish as f } from './geometry.ts'
import { palm } from './planting.ts'
import type { StreetKit } from './street-kit.ts'

const rubber = 0x1b1e2c,
  alloy = 0x9ca5b1,
  canvas = 0x233d66
const coats = [0x28726b, 0x263e65, 0xa45149, 0xeb7741, 0x6064a1, 0x2d3454, 0xd18c7b, 0x322c3c]
const parasols = [0xde3569, 0x167a84, 0xb64446, 0x2e4572, 0xf29936]

export function shopper(b: Fabric, x: number, z: number, rand: () => number, shelter = true) {
  const k = 0.88 + 0.16 * rand()
  const color = coats[Math.floor(rand() * coats.length)] ?? canvas
  const skin = rand() > 0.42 ? 0xc58868 : 0x9e664b
  const h = 0.18
  const dir = rand() > 0.5 ? 1 : -1
  const step = (rand() - 0.5) * 0.394
  const p = (u: number, y: number, v: number): Point => [x + u * k * dir, h + y * k, z + v * k * dir]
  b.use(f.matte)
  for (const s of [-1, 1]) {
    const hip = p(s * 0.102, 0.849, 0),
      knee = p(s * 0.113, 0.474, s * step * 0.55 - 0.05)
    b.openPole(0x283041, hip, knee, 0.091, 0.068, 5)
    b.openPole(0x252b39, knee, p(0.133 * s, 0.085, s * step), 0.073, 0.043, 5)
    const shoe = p(0.13 * s, 0.071, s * step - 0.048)
    b.box(0x35384a, shoe[0], shoe[1], shoe[2], 0.12 * k, 0.095 * k, 0.22 * k)
    const shoulder = p(s * 0.174, 1.385, -0.011)
    const elbow = p(s * 0.225, 1.105, s * -0.068)
    b.openPole(color, shoulder, elbow, 0.077, 0.055, 5)
    const hand = s > 0 && shelter ? p(0.175, 1.239, -0.176) : p(s * 0.196, 0.878, -0.126)
    b.openPole(skin, elbow, hand, 0.051, 0.041, 5)
    b.box(skin, hand[0], hand[1], hand[2], 0.07 * k, 0.095 * k, 0.075 * k)
    if (s < 0 && rand() < 0.55) {
      b.openPole(0xbab08c, hand, p(-0.192, 0.735, -0.155), 0.014, 0.014, 4)
      b.box(0xd28049, x - dir * 0.219, h + 0.642 * k, z - 0.128, 0.203, 0.27, 0.273)
    }
  }
  b.pole(color, p(0, 0.808, 0.01), p(0, 1.404, -0.008), 0.171, 0.201, 6)
  b.orb(color, p(0, 1.369, 0), 0.225, 0.111, 0.169, 5, 3)
  b.openPole(skin, p(0, 1.379, 0), p(0, 1.524, -0.021), 0.068, 0.064, 5)
  b.orb(skin, p(0, 1.596, -0.032), 0.106, 0.151, 0.117, 6, 4)
  b.orb(rubber, p(0, 1.654, -0.012), 0.119, 0.116, 0.127, 6, 4)
  if (!shelter) return
  b.use(f.metal).pole(alloy, p(0.18, 1.047, -0.176), p(0.18, 2.104, -0.176), 0.013, 0.009, 5)
  const tint = parasols[Math.floor(rand() * parasols.length)] ?? canvas
  const crown = p(0.18, 2.129, -0.176)
  const rim = (a: number, r: number, y: number) => p(0.18 + Math.cos(a) * r, y, -0.176 + Math.sin(a) * r)
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      next = ((i + 1) * Math.PI) / 5,
      c = i % 2 ? tint : 0xd9cea2
    b.use(f.matte).face(c, crown, rim(a, 0.447, 2.034), rim(next, 0.447, 2.034))
    b.face(c, rim(a, 0.447, 2.034), rim(next, 0.447, 2.034), rim(next, 0.765, 1.822), rim(a, 0.765, 1.822))
    b.face(c, rim(a, 0.765, 1.822), rim(next, 0.765, 1.822), rim((a + next) * 0.5, 0.722, 1.77))
  }
}

export function pavement(b: Fabric, index: number, kit: StreetKit) {
  const rand = stream(speedrunSeed, `kerb ${index}`)
  if (index % 3 === 0) kit.tuk(b, -13.65, 0, 19)
  if (index % 4 !== 2) {
    palm(b, kit, -14.758, -25.5 + rand() * 2, `palm A${index}`)
    if (index % 2 === 1) palm(b, kit, -14.822, 12.328, `palm B${index}`, true)
  }
  for (const j of [-3, -1, 0, 1, 3, 4]) {
    if (rand() > 0.74) continue
    const z = j * 6 + 2.2
    shopper(b, -14.48 + rand() * 0.45, z, rand)
    if (rand() < 0.4) shopper(b, -15.31, z - 1.36, rand, false)
  }
}
