import assert from 'node:assert/strict'
import { inspect } from './preview.ts'

await inspect(
  async (page) => {
    const results = await page.evaluate(async () => {
      const app = window.landscape
      const canvas = document.querySelector('canvas')
      const sample = document.createElement('canvas')
      sample.width = 64
      sample.height = 36
      const pixels = sample.getContext('2d', { willReadFrequently: true })
      const clock = document.getElementById('clock')
      if (!canvas || !pixels || !clock) throw new Error('Missing capture surface')
      app.autoRender = false
      const frame = (mode: 'wait' | 'draw' | 'capture') =>
        new Promise<void>((resolve, reject) => {
          if (mode !== 'wait') app.renderNextFrame = true
          const timeout = setTimeout(() => reject(new Error('WebGPU frame timed out')), 60000)
          app.once('frameend', () => {
            clearTimeout(timeout)
            if (mode === 'capture') pixels.drawImage(canvas, 0, 0, 64, 36)
            resolve()
          })
        })
      const click = (action: string) => {
        const button = document.querySelector<HTMLButtonElement>(`[data-do="${action}"]`)
        if (!button) throw new Error(`Missing ${action}`)
        button.click()
      }
      const results = []
      for (const [action, root, seconds] of [
        ['harvest', 'Gutland', 10],
        ['ride', 'Luxembourg City', 20],
        ['nightDemo', 'Bangkok', 34],
      ] as const) {
        click('practice')
        click(action)
        const start = performance.now()
        while (!app.root.findByName(root)?.enabled || !document.getElementById('cityLoad')?.hidden) {
          if (performance.now() - start > 120000) throw new Error(`Timeout preparing ${root}`)
          await frame('wait')
        }
        if (action === 'harvest') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
        if (action === 'nightDemo') click('camera')
        app.fire('update', seconds)
        if (action === 'harvest') window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
        await frame('draw')
        await frame('capture')
        const data = pixels.getImageData(0, 0, 64, 36).data
        const colours = new Set<number>()
        for (let i = 0; i < data.length; i += 4) colours.add(data[i] ?? 0)
        results.push({ root, time: clock.textContent, draws: app.stats.drawCallCount, colours: colours.size })
        click('pause')
        click('home')
      }
      app.destroy()
      return results
    })
    assert.deepEqual(
      results.map((r) => r.time),
      ['00:10.000', '00:20.000', '00:34.000'],
    )
    for (const result of results) assert.ok(result.draws > 0 && result.colours > 16, JSON.stringify(result))
    console.log('WebGPU render checks', results)
  },
  async (page) => {
    await page.setViewportSize({ width: 480, height: 270 })
    await page.addInitScript(() =>
      localStorage.setItem('woot.settings.1', JSON.stringify({ quality: 'high', sound: false })),
    )
  },
  true,
)
