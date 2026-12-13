import assert from 'node:assert/strict'
import type { Entity } from 'playcanvas'
import type { Page } from 'playwright-core'
import { hz } from '../src/simulation/harvest.ts'

// Rules 5, manual chase, 1280 × 768. These crops include the frames either
// side of the Nana sign losing its arrow and the plate turning black.
const patches = [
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

export async function checkPanelDepth(page: Page) {
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 1280, height: 768 })
  for (let i = 0; i < 4; i++) await page.keyboard.press('c')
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
