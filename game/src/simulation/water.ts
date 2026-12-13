import { divided, halfMedian, junctionOffset, kerb, laneWidth } from './avenue.ts'
import { speedrunSeed, stream } from './random.ts'

export const expressway = [
  [2530, 2794],
  [2890, 2986],
] as const

export function covered(s: number) {
  for (const deck of expressway) if (s >= deck[0] && s <= deck[1]) return true
  return false
}
export const drainageSize = 128
export const drainage = new Uint8Array(drainageSize ** 2)
const patch = stream(speedrunSeed, 'Avenue resurfacing')
for (let i = 0; i < drainage.length; i++) drainage[i] = Math.floor(patch() * 256)

function sample(x: number, s: number) {
  const i = Math.floor(x),
    j = Math.floor(s)
  const mask = drainageSize - 1
  const a = i & mask,
    b = (i + 1) & mask
  const r = (j & mask) * drainageSize,
    t = ((j + 1) & mask) * drainageSize
  const u = x - i,
    v = s - j
  const near = (drainage[r + a] ?? 0) * (1 - u) + (drainage[r + b] ?? 0) * u
  const far = (drainage[t + a] ?? 0) * (1 - u) + (drainage[t + b] ?? 0) * u
  return (near * (1 - v) + far * v) / 255
}

function smooth(x: number) {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}

export function shelter(s: number) {
  for (const [a, b] of expressway) {
    if (s >= a - 4 && s <= b + 4) return smooth((s - a + 4) / 6) * smooth((b + 4 - s) / 6)
  }
  return 0
}

// Mean film thickness in metres over the contact patch. The road shader samples
// the same lattice before resolving the individual stones in the aggregate.
export function filmDepth(x: number, s: number) {
  const side = Math.abs(x)
  const lane = (side - halfMedian) / laneWidth
  const rut =
    1 - smooth((Math.abs(Math.abs((lane - Math.floor(lane) - 0.5) * laneWidth) - 0.83) - 0.07) / 0.32)
  const gutter =
    smooth((side - kerb + 1.6) / 1.44) + smooth((halfMedian + 1.12 - side) / 1.04) * smooth(side / halfMedian)
  const land = sample(x * 0.41, s * 0.117)
  const hollows = sample(x * 1.35 + 26, s * 0.69)
  const puddle = smooth((0.66 * land + 0.34 * hollows - 0.42) / 0.405)
  return (
    (0.000083 + 0.00022 * hollows + 0.00023 * rut + 0.00047 * gutter + 0.00116 * puddle) *
    (1 - 0.9 * shelter(s))
  )
}
export function wetFriction(x: number, s: number, speed: number) {
  const film = filmDepth(x, s)
  const offset = Math.abs(junctionOffset(s))
  const stripe =
    !divided(s) && offset > 18.2 && offset < 23.8 && Math.abs(x - Math.round(x / 1.04) * 1.04) < 0.308
  const gap = Math.abs(x) - halfMedian
  const divider = Math.abs(gap - Math.round(gap / laneWidth) * laneWidth)
  const dash =
    divider < 0.087 &&
    gap > 0.35 &&
    Math.abs(x) < kerb - 0.43 &&
    offset > 28 &&
    (Math.abs(s - Math.round(s / 9) * 9) < 1.79 || offset < 41)
  const waterLoss = Math.min(0.267, film * (74 + 2.01 * speed))
  return 0.984 - waterLoss - (stripe || dash ? 0.155 : 0)
}

export function runningHeight(x: number, s: number) {
  const aggregate = sample(x * 2.7, s * 2.1) - 0.5
  const repair = sample(x * 0.61, s * 0.384) - 0.5
  const join = s - Math.round(s / 29.3) * 29.3
  const dip = 1 - smooth(Math.abs(join) / 0.18)
  return 0.0036 * aggregate + 0.006 * repair - 0.0031 * dip
}
