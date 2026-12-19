import { expect, test } from 'bun:test'
import { FrameCadence } from '../src/world/cadence.ts'
import { CompilationBudget } from '../src/world/compilation.ts'
import { checkStalls } from './pace.ts'

test('The live budget catches a cluster across a second boundary but accepts isolated stalls', () => {
  expect(() => checkStalls([400, 900, 1400, 1920, 3140])).not.toThrow()
  expect(() => checkStalls([50, 934, 1030, 1220])).toThrow('Three stalls')
})

test('Steady displays, slow frames alone and isolated spikes keep every callback', () => {
  for (const hz of [30, 60, 90, 120, 144, 165, 240]) {
    const cadence = new FrameCadence()
    let now = 1000
    for (let i = 0; i < hz * 2; i++) {
      now += i === hz ? 75 : 1000 / hz
      expect(cadence.ready(now)).toBe(true)
    }
  }
})

test('Bursts from the Intel crossing trace settle without losing simulation time', () => {
  const cadence = new FrameCadence()
  let now = 1000
  expect(cadence.ready(now)).toBe(true)
  for (const gap of [20.8, 4.2, 33.3, 20.8, 4.2, 29.2, 29.2, 16.7, 33.3, 4.2]) {
    now += gap
    expect(cadence.ready(now)).toBe(true)
  }
  const start = now
  const interval = 1000 / 240
  const frames = []
  for (let i = 1; i <= 240; i++) {
    const at = start + i * interval
    if (cadence.ready(at)) frames.push(at)
  }
  expect(frames).toHaveLength(60)
  expect(frames.at(-1)).toBeCloseTo(start + 1000)
  for (let i = 241; i < 1800; i++) cadence.ready(start + i * interval)
  expect(cadence.ready(start + 1800 * interval)).toBe(true)
  expect(cadence.ready(start + 1801 * interval)).toBe(true)
})

test('Separate fast and slow windows cannot trigger pacing and reset cancels it immediately', () => {
  const cadence = new FrameCadence()
  for (const at of [1000, 1004, 1008, 1012, 1500, 1533, 1566, 1599, 1603, 1607, 1611])
    expect(cadence.ready(at)).toBe(true)
  expect(cadence.ready(1615)).toBe(false)
  cadence.reset()
  expect(cadence.ready(1619)).toBe(true)
})

test('Background compilation only backs off when a long request also holds up the game', () => {
  const budget = new CompilationBudget()
  budget.completed(0, 420, 24, false)
  expect(budget.ready(421)).toBe(true)
  budget.completed(500, 530, 0, false)
  expect(budget.ready(531)).toBe(true)
  budget.completed(600, 1022, 1, false)
  expect(budget.ready(4021)).toBe(false)
  expect(budget.ready(4022)).toBe(true)
  budget.completed(4022, 4040, 1, false)
  expect(budget.ready(4619)).toBe(false)
  expect(budget.ready(4620)).toBe(true)
})

test('Aborting a background scene releases its pending compute delay', async () => {
  const budget = new CompilationBudget()
  const end = performance.now()
  budget.completed(end - 400, end, 1, true)
  expect(budget.ready(end + 5999)).toBe(false)
  const controller = new AbortController()
  const waiting = budget.wait(controller.signal)
  controller.abort()
  await waiting
})

test('Joining a background load wakes compute and cancellation restores the original pacing', async () => {
  const budget = new CompilationBudget()
  const end = performance.now()
  budget.completed(end - 400, end, 1, true)
  const signal = new AbortController().signal
  const waiting = budget.wait(signal)
  budget.foreground = true
  await waiting
  await budget.wait(signal)
  expect(budget.ready(end)).toBe(true)
  budget.completed(end, end + 500, 1, true)
  budget.foreground = false
  expect(budget.ready(end + 5999)).toBe(false)
  expect(budget.ready(end + 6000)).toBe(true)
})

test('The two jobs have separate bounded delays even on a persistently blocked compiler', () => {
  const budget = new CompilationBudget()
  let now = 0
  for (const night of [false, true]) {
    let waiting = 0
    for (let i = 0; i < 100; i++) {
      budget.completed(now, now + 400, 1, night)
      now += 400
      while (!budget.ready(now) && waiting <= 165000) {
        now += 100
        waiting += 100
      }
    }
    expect(waiting).toBe(night ? 165000 : 120000)
  }
})
