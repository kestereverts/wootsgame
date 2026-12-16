import { expect, test } from 'bun:test'
import { SceneResolution } from '../src/world/resolution.ts'

const retina = 2700000

function play(screen: SceneResolution, count: number, ms: number) {
  let scale = 1
  for (let i = 0; i < count; i++) scale = screen.observe(ms, retina)
  return scale
}

test('A fast display, a single long frame or an inactive tab do not reduce scene detail', () => {
  const screen = new SceneResolution()
  for (const fps of [60, 90, 120, 144]) {
    expect(play(screen, 3 * fps, 1000 / fps)).toBe(1)
    expect(screen.observe(83, retina)).toBe(1)
    expect(play(screen, 3, 1000)).toBe(1)
  }
})

test('Repeated late frames lower the scene resolution in bounded steps and recover slowly', () => {
  const screen = new SceneResolution()
  expect(play(screen, 5, 34)).toBe(1)
  expect(screen.observe(34, retina)).toBe(0.875)
  expect(play(screen, 6, 34)).toBe(0.75)
  expect(play(screen, 6, 34)).toBe(0.625)
  expect(play(screen, 290, 20)).toBe(0.625)
  expect(play(screen, 10, 20)).toBe(0.75)
  expect(play(screen, 300, 20)).toBe(0.875)
  expect(play(screen, 300, 20)).toBe(1)
  play(screen, 6, 34)
  screen.reset()
  expect(screen.observe(16, retina)).toBe(1)
})

test('Only sustained overload can reach half resolution, with a floor on small canvases', () => {
  const screen = new SceneResolution()
  expect(play(screen, 18, 34)).toBe(0.625)
  expect(play(screen, 5, 34)).toBe(0.625)
  expect(play(screen, 17, 20)).toBe(0.625)
  expect(play(screen, 15, 34)).toBe(0.5)
  expect(play(screen, 300, 34)).toBe(0.5)
  expect(screen.observe(16, 1000000)).toBe(0.8)
  expect(screen.observe(16, 480 * 270)).toBe(1)
})

test('A failed attempt to regain detail delays the next increase', () => {
  const screen = new SceneResolution()
  expect(play(screen, 6, 34)).toBe(0.875)
  expect(play(screen, 300, 20)).toBe(1)
  expect(play(screen, 6, 34)).toBe(0.875)
  expect(play(screen, 300, 20)).toBe(0.875)
  expect(play(screen, 300, 20)).toBe(1)
  expect(play(screen, 250, 20)).toBe(1)
  expect(play(screen, 6, 34)).toBe(0.875)
  expect(play(screen, 300, 20)).toBe(1)
})

test('A train stop cannot trigger a resolution increase as traffic pulls away', () => {
  const screen = new SceneResolution()
  expect(play(screen, 6, 34)).toBe(0.875)
  expect(play(screen, 295, 20)).toBe(0.875)
  for (let i = 0; i < 405; i++) expect(screen.observe(20, retina, true)).toBe(0.875)
  for (let i = 0; i < 6; i++) screen.observe(34, retina, true)
  expect(screen.observe(0, retina, true)).toBe(0.75)
  expect(play(screen, 275, 20)).toBe(0.75)
  expect(play(screen, 25, 20)).toBe(0.875)
})

test('Two consecutive slow GPU completions protect the crossing before the display misses a frame', async () => {
  let now = 0,
    samples = 0
  const screen = new SceneResolution(() => now)
  async function frame(delay: number, ready = true) {
    screen.probe({
      async submittedFrameReady() {
        samples++
        now += delay
        return ready
      },
    })
    await Promise.resolve()
    now += 20
    return screen.observe(16.7, retina, true)
  }
  expect(await frame(31)).toBe(1)
  expect(await frame(32, false)).toBe(1)
  expect(await frame(32)).toBe(1)
  expect(await frame(33)).toBe(0.875)
  expect(await frame(30)).toBe(0.875)
  expect(samples).toBe(4)
  now += 300
  expect(await frame(30)).toBe(0.875)
  expect(await frame(30)).toBe(0.75)
  now += 300
  expect(await frame(30)).toBe(0.75)
  expect(samples).toBe(6)
})

test('An in-flight queue sample cannot lower resolution after reset or leaving the crossing', async () => {
  let now = 0,
    count = 0
  const screen = new SceneResolution(() => now)
  const gpu = {
    async submittedFrameReady() {
      count++
      return true
    },
  }
  screen.probe(gpu)
  now = 35
  screen.reset()
  screen.probe(gpu)
  await Promise.resolve()
  expect(count).toBe(1)
  for (let i = 0; i < 3; i++) {
    now += 50
    screen.probe(gpu)
    now += 32
    await Promise.resolve()
    expect(screen.observe(16.7, retina, i !== 1)).toBe(1)
  }
  now += 500
  expect(screen.observe(16.7, retina, true)).toBe(1)
})
