import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
try {
  const url = server.resolvedUrls?.local[0]
  if (!url) throw new Error('Could not resolve the local production preview URL')
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await page.goto(url)
    await page.getByRole('status').filter({ hasText: 'PlayCanvas ready' }).waitFor({ timeout: 10000 })
    for (const [width, height] of [
      [1280, 800],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(
        () => {
          const canvas = document.querySelector('canvas')
          return canvas && canvas.width === innerWidth && canvas.height === innerHeight
        },
        undefined,
        { timeout: 5000 },
      )
      // Check the composited canvas, since a successful boot can still leave a blank frame.
      const strip = await page.screenshot({ clip: { x: 0, y: height / 2, width, height: 1 } })
      const visible = await page.evaluate(async (png) => {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(png)], { type: 'image/png' }))
        const ctx = new OffscreenCanvas(bitmap.width, 1).getContext('2d')
        if (!ctx) return false
        ctx.drawImage(bitmap, 0, 0)
        const pixels = ctx.getImageData(0, 0, bitmap.width, 1).data
        bitmap.close()
        return pixels.some((channel, i) => Math.abs(channel - (pixels[i % 4] ?? 0)) > 40)
      }, Array.from(strip))
      if (!visible) throw new Error(`Blank frame at ${width} × ${height}`)
    }
    if (errors.length) throw new Error(errors.join('\n'))
    console.log('Production renderer started and resized in Chrome.')
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
