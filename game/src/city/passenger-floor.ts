// The continuous rear plinth in the export covers the tops of all three
// authored stair treads. Recess just the centre bay while packing those panels.
export function exposeTreads(p: number[], normals: number[], colors: number[], indices: number[]) {
  const edge: number[] = []
  for (let i = 0; i < p.length; i += 3) {
    if (Math.abs(Math.abs(p[i] ?? 0) - 1.155) < 0.0001 && Math.abs((p[i + 2] ?? 0) - 5.372) < 0.0001)
      edge.push(i)
  }
  if (!edge.length) return
  const rear = 6.016
  for (const i of edge) p[i + 2] = rear
  const panel = new Set(edge.map((i) => i / 3))
  const boxes = new Set<number>()
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] ?? 0,
      b = indices[i + 1] ?? 0,
      c = indices[i + 2] ?? 0
    if (panel.has(a) || panel.has(b) || panel.has(c)) {
      boxes.add(a)
      boxes.add(b)
      boxes.add(c)
    }
  }
  const count = indices.length
  for (const sign of [-1, 1]) {
    const copies = new Map<number, number>()
    for (let i = 0; i < count; i += 3) {
      const a = indices[i] ?? 0,
        b = indices[i + 1] ?? 0,
        c = indices[i + 2] ?? 0
      if (!boxes.has(a) && !boxes.has(b) && !boxes.has(c)) continue
      for (const src of [a, b, c]) {
        let v = copies.get(src)
        if (v === undefined) {
          v = p.length / 3
          copies.set(src, v)
          p.push(
            sign * ((p[src * 3] ?? 0) * sign < 0 ? 0.4685 : 1.155),
            p[src * 3 + 1] ?? 0,
            panel.has(src) ? 5.372 : rear,
          )
          normals.push(normals[src * 3] ?? 0, normals[src * 3 + 1] ?? 0, normals[src * 3 + 2] ?? 0)
          colors.push(
            colors[src * 4] ?? 0,
            colors[src * 4 + 1] ?? 0,
            colors[src * 4 + 2] ?? 0,
            colors[src * 4 + 3] ?? 0,
          )
        }
        indices.push(v)
      }
    }
  }
}

export function deckHeight(x: number, z: number) {
  if (Math.abs(z) < 0.8) return Math.abs(z) < 0.15 ? 0.0095 : 0.002
  if (z < 5.28) return 0
  if (z >= 6.016 || Math.abs(x) > 0.4685) return 0.7395
  return z >= 5.752 ? 0.583 : z >= 5.516 ? 0.384 : 0.185
}
