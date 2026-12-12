import { inspect } from './preview.ts'

await inspect(
  async (page) => {
    await page.keyboard.press('Enter')
    await page.keyboard.down('w')
    const result = await page.evaluate(async () => {
      const app = window.landscape
      const combine = app.root.findByName('Combine')
      if (!combine) throw new Error('Missing combine')
      for (let i = 0; i < 120; i++) {
        await new Promise<void>((resolve) => app.once('frameend', () => resolve()))
        if (combine.getPosition().z < 48.99) {
          const responsiveMs = performance.now()
          const entries = performance
            .getEntriesByType('navigation')
            .concat(performance.getEntriesByType('resource'))
          const files = entries.filter(
            (e): e is PerformanceResourceTiming => e instanceof PerformanceResourceTiming,
          )
          const gl = document.querySelector('canvas')?.getContext('webgl2')
          const info = gl?.getExtension('WEBGL_debug_renderer_info')
          return {
            responsiveMs,
            renderer: info ? String(gl?.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown',
            bytes: files.reduce((sum, f) => sum + f.transferSize, 0),
            files: files.map((f) => [new URL(f.name).pathname, f.encodedBodySize, f.decodedBodySize]),
          }
        }
      }
      throw new Error('No response to throttle')
    })
    console.log('Cold start · Chrome · 20 Mbit/s · 20 ms', result)
    if (result.responsiveMs > 3000) console.warn('Over 3 s startup target')
  },
  async (page) => {
    const session = await page.context().newCDPSession(page)
    await session.send('Network.enable')
    await session.send('Network.setCacheDisabled', { cacheDisabled: true })
    await session.send('Network.emulateNetworkConditionsByRule', {
      matchedNetworkConditions: [
        { urlPattern: '', latency: 20, downloadThroughput: 2_500_000, uploadThroughput: 2_500_000 },
      ],
    })
  },
)
