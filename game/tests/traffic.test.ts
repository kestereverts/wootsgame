import { expect, test } from 'bun:test'
import { cluster } from '../src/bangkok/vehicles.ts'

test('Distant paint, lamps, rotating axles and the courier box remain separate at shared coordinates', () => {
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const tags = [1, 4, 40, 72, 108]
  for (const tag of tags) {
    const base = positions.length / 3
    for (const [x, y] of [
      [0, 0],
      [0.5, 0],
      [0, 0.5],
      [0.008, 0],
    ] as const) {
      positions.push(x, y, 0)
      normals.push(0, 0, 1)
      colors.push(0.4, 0.1, 0.07, tag / 255)
    }
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base, base + 3, base + 2)
  }
  const input = {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
    uv: new Float32Array((2 * positions.length) / 3),
  }
  const reduced = cluster(input, 0.13)
  expect(reduced).toEqual(cluster(input, 0.13))
  expect(reduced.positions.length).toBe(tags.length * 9)
  expect(reduced.indices.length).toBe(tags.length * 3)
  for (const [i, index] of reduced.indices.entries()) {
    expect(Math.round(255 * (reduced.colors[index * 4 + 3] ?? -1))).toBe(tags[Math.floor(i / 3)] ?? -1)
    expect(reduced.normals[index * 3 + 2]).toBe(1)
  }
})

test('Bike reflection averages painted occlusion within a panel instead of interpreting it as an axle', () => {
  const reduced = cluster(
    {
      positions: Float32Array.of(0, 0, 0, 0.009, 0, 0, 0.09, 0, 0, 0, 0.09, 0),
      normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1),
      colors: Float32Array.of(1, 0, 0, 0.25, 0, 1, 0, 0.75, 0, 1, 0, 1, 0, 0, 1, 1),
      indices: Uint32Array.of(0, 2, 3, 1, 2, 3, 0, 1, 2),
      uv: null,
    },
    0.065,
  )
  expect(reduced.indices).toEqual([0, 1, 2])
  expect([...reduced.colors.slice(0, 4)]).toEqual([0.5, 0.5, 0, 0.5])
})
