import assert from 'node:assert/strict'
import type { Entity } from 'playcanvas'
import type { Page } from 'playwright-core'
import { hz } from '../src/simulation/harvest.ts'

export async function checkFreeLook(page: Page) {
  const direction = () =>
    page.evaluate(async () => {
      const app = window.landscape
      await new Promise<void>((resolve) => app.once('frameend', () => resolve()))
      const camera = app.root.findByName('Player')
      if (!camera) throw new Error('Missing camera')
      return camera.forward.toString()
    })
  const original = await direction()
  const clock = await page.locator('#clock').textContent()
  await page.mouse.click(450, 490)
  await page.waitForFunction(() => document.pointerLockElement?.id === 'game')
  await page.mouse.move(1410, 490, { steps: 10 })
  const turned = await direction()
  assert.notEqual(turned, original)
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForFunction(() => !document.pointerLockElement)
  await page.mouse.move(120, 420)
  assert.equal(await direction(), turned)
  await page.keyboard.press('Escape')
  await page.locator('[data-do=resume]').click()
  assert.equal(await direction(), turned)
  assert.equal(await page.locator('#clock').textContent(), clock)
  await page.locator('[data-do=look]').click()
  assert.equal(await direction(), original)
}

// Rules 5, manual chase, 1280 × 768. These crops include the frames either
// side of the Nana sign losing its arrow and the plate turning black.
const bangkok = [
  ['Hanging signs', 2, 849, 160, 63, 70],
  ['Hanging signs', 4, 849, 160, 63, 70],
  ['Nana', 1430, 552, 190, 108, 24],
  ['Nana', 1432, 552, 190, 108, 24],
  ['Nana', 1434, 552, 190, 108, 24],
  ['Striped awning', 1436, 120, 222, 140, 38],
  ['Footbridge', 15893, 476, 106, 237, 60],
  ['Ducatij plate', 21612, 626, 558, 28, 12],
  ['Ducatij plate', 21614, 626, 558, 28, 12],
  ['Ducatij plate', 21616, 626, 558, 28, 12],
] as const

// Line 10, rules 3. These are the same manual chase poses on the route to Gare Centrale.
const city = [
  ['Ville Haute cap', 4320, 636, 247, 96, 38],
  ['Ville Haute window reveal', 4410, 169, 356, 8, 24],
  ['Ville Haute lantern', 4429, 1052, 328, 157, 265],
  ['Ville Haute window reveal', 4434, 127, 398, 8, 24],
  ['Ville Haute cap', 4440, 656, 281, 85, 31],
  ['Cathedral wall', 8640, 76, 80, 54, 51],
  ['Pont Adolphe lamp', 10108, 1018, 284, 87, 427],
  ['Avenue timetable', 13680, 866, 288, 16, 24],
  ['Avenue window reveal', 14145, 229, 414, 8, 24],
  ['Avenue window reveal', 14169, 175, 388, 8, 24],
  ['Shop front', 16200, 508, 184, 39, 22],
  ['Rear vents', 18720, 572, 595, 102, 43],
  ['Train stripe', 19440, 674, 176, 154, 39],
  ['Train stripe', 19560, 595, 184, 114, 37],
  ['Engine cover', 21600, 558, 579, 150, 62],
  ['317 plate', 21600, 618, 626, 47, 19],
  ['Gare cornice', 23880, 211, 118, 123, 33],
  ['Gare timetable', 24600, 255, 225, 28, 32],
  ['Gare timetable', 25320, 710, 276, 36, 49],
  ['Gare timetable', 25798, 787, 378, 54, 76],
  ['Gare timetable', 25800, 787, 378, 54, 76],
  ['Gare timetable', 25802, 787, 378, 54, 76],
] as const

export async function checkPanelDepth(page: Page, leg: 'city' | 'bangkok') {
  const patches = leg === 'city' ? city : bangkok
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 1280, height: 768 })
  const cameras = leg === 'city' ? 5 : 4
  for (let i = 0; i < cameras; i++) await page.keyboard.press('c')
  const result = await page.evaluate(
    async ({ patches, hz }) => {
      const app = window.landscape
      const camera = (app.root.findByName('Player') as Entity).camera
      const canvas = document.getElementById('game')
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      if (!camera || !(canvas instanceof HTMLCanvasElement) || !ctx) throw new Error('Missing game camera')
      const near = camera.nearClip
      const changes = []
      let tick = 0
      try {
        for (const [name, at, x, y, w, h] of patches) {
          app.fire('update', (at - tick) / hz)
          tick = at
          ctx.canvas.width = w
          ctx.canvas.height = h
          // Only the depth precision changes. Both planes are in front of the
          // same surfaces, so neither should reveal the backing through them.
          const sample = async (clip: number) => {
            camera.nearClip = clip
            await new Promise<void>((resolve) => app.once('frameend', () => resolve()))
            await new Promise<void>((resolve) => {
              app.once('frameend', () => {
                ctx.drawImage(canvas, x, y, w, h, 0, 0, w, h)
                resolve()
              })
            })
            return ctx.getImageData(0, 0, w, h).data
          }
          const a = await sample(near)
          const b = await sample(0.55)
          let sum = 0
          for (let i = 0; i < a.length; i += 4) {
            let peak = 0
            for (let c = 0; c < 3; c++) peak = Math.max(peak, Math.abs((a[i + c] ?? 0) - (b[i + c] ?? 0)))
            sum += peak
          }
          const lit = a.some((value, i) => i % 4 !== 3 && value > 0)
          changes.push({ name, tick, lit, difference: sum / (w * h) })
        }
      } finally {
        camera.nearClip = near
      }
      return { tick, changes, width: canvas.width, height: canvas.height }
    },
    { patches, hz },
  )
  if (viewport) await page.setViewportSize(viewport)
  assert.equal(result.width, 1280)
  assert.equal(result.height, 768)
  // Allow one 8-bit step on average for rounding at antialiased edges.
  assert.deepEqual(
    result.changes.filter((p) => !p.lit || p.difference > 1),
    [],
  )
  return result.tick
}
