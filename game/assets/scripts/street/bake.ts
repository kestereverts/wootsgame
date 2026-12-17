import { gzipSync } from 'node:zlib'
import type { Fabric } from '../../../src/bangkok/geometry.ts'
import { speedrunSeed, stream } from '../../../src/simulation/random.ts'
import { bromeliad, edging, frond, trunk } from './palms.ts'
import { tukTuk } from './tuk-tuk.ts'
import { pole, slack, span, transformer } from './utility.ts'

function encode(b: Fabric) {
  const count = b.p.length / 3
  if (count > 65535 || b.indices.length > 65535) throw new Error('Part too large')
  const positions = Int16Array.from(b.p, (x) => {
    const mm = Math.round(x * 1000)
    if (!Number.isFinite(x) || Math.abs(mm) > 32767) throw new Error('Part outside local bounds')
    return mm
  })
  let previous = 0
  const deltas = Int16Array.from(b.indices, (i) => {
    if (i < 0 || i >= count) throw new Error('Invalid index')
    const delta = i - previous
    previous = i
    return delta
  })
  return Buffer.concat([
    Buffer.from(new Uint16Array([count, b.indices.length]).buffer),
    Buffer.from(positions.buffer),
    Buffer.from(b.colors),
    Buffer.from(deltas.buffer),
  ])
}
const path = process.argv[2]
if (!path) throw new Error('Supply street model path')
const parts = [
  tukTuk(),
  pole(),
  transformer(),
  slack(),
  trunk(),
  frond(0),
  frond(1),
  frond(2),
  span(stream(speedrunSeed, 'soi east')),
  span(stream(speedrunSeed, 'soi west')),
  bromeliad(),
  span(stream(speedrunSeed, 'Over the rails'), true),
  edging(),
]
const raw = Buffer.concat([Buffer.from('SOI1'), ...parts.map(encode)])
await Bun.write(path, gzipSync(raw, { level: 9 }))
