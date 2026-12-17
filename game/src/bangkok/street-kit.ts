import type { Fabric } from './geometry.ts'

export type StreetKit = ReturnType<typeof streetKit>

// SOI1 stores millimetre positions and wrapped 16-bit index deltas. Decode
// once so each copy can share a draw with its neighbours in the street batch.
export function streetKit(buffer: ArrayBuffer) {
  const data = new Uint16Array(buffer)
  if (data[0] !== 0x4f53 || data[1] !== 0x3149) throw new Error('Bad street kit')
  let cursor = 2
  function read() {
    const count = data[cursor++] ?? 0,
      length = data[cursor++] ?? 0
    if (!count || !length || length % 3 || cursor + 5 * count + length > data.length)
      throw new Error('Bad street mesh size')
    const positions = new Int16Array(buffer, cursor * 2, count * 3)
    cursor += count * 3
    const colors = new Uint8Array(buffer, cursor * 2, count * 4)
    cursor += count * 2
    const indices = data.slice(cursor, cursor + length)
    cursor += length
    let index = 0
    for (let j = 0; j < length; j++) {
      index = (index + (indices[j] ?? 0)) & 65535
      if (index >= count) throw new Error('Bad street mesh index')
      indices[j] = index
    }
    return (b: Fabric, x: number, y: number, z: number, yaw = 0, sx = 1, sy = 1, sz = 1) => {
      const base = b.p.length / 3,
        c = Math.cos(yaw),
        s = Math.sin(yaw)
      for (let j = 0; j < positions.length; j += 3) {
        const u = (positions[j] ?? 0) * sx * 0.001,
          v = (positions[j + 2] ?? 0) * sz * 0.001
        b.p.push(x + c * u - s * v, y + (positions[j + 1] ?? 0) * sy * 0.001, z + s * u + c * v)
        b.uv.push(u, v)
      }
      for (const a of colors) b.colors.push(a)
      for (const i of indices) b.indices.push(base + i)
    }
  }
  const parts = {
    tuk: read(),
    pole: read(),
    transformer: read(),
    loops: read(),
    trunk: read(),
    leaves: [read(), read(), read()] as const,
    east: read(),
    west: read(),
    rosette: read(),
    railSpan: read(),
    edging: read(),
  }
  if (cursor !== data.length) throw new Error('Invalid street mesh')
  return parts
}
