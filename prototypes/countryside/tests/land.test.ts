import { expect, test } from 'bun:test'
import { duration, sample } from '../src/flight.ts'
import { elevation, inWheat, lane, random, scale } from '../src/land.ts'

test('tour closes without jumping or cutting through the terrain', () => {
  for (const key of [0, 1, 2, 3, 4] as const) {
    expect(sample(0, key)).toBeCloseTo(sample(duration, key), 8)
    expect(sample(-0.001, key)).toBeCloseTo(sample(duration - 0.001, key), 8)
  }
  for (let i = 0; i < duration * 10; i++) {
    const t = i / 10
    expect(sample(t, 1)).toBeGreaterThan(1.25)
    expect(Number.isFinite(elevation(sample(t, 0), sample(t, 2)))).toBe(true)
  }
})
test('planting and field boundaries are reproducible', () => {
  const a = random(19),
    b = random(19)
  for (let z = -50; z < 95; z++) {
    expect(a()).toBe(b())
    expect(inWheat(lane(z) - 4, z)).toBeFalse()
    expect(inWheat(lane(z) - 5, z)).toBeTrue()
  }
})
test('pixel budgets apply even on very large displays', () => {
  expect(scale(1920, 1080, 1, 'high')).toBe(1)
  expect(scale(390, 844, 3, 'medium')).toBe(2)
  expect(scale(3840, 2160, 1, 'high') ** 2 * 3840 * 2160).toBeCloseTo(2700000)
  expect(scale(1920, 1080, 1, 'low')).toBeLessThan(scale(1920, 1080, 1, 'medium'))
})
