import { inspect, sceneReady, speedrunReady } from './preview.ts'

const practice = process.argv.includes('--practice')
await inspect(
  async (page) => {
    const menuMs = await page.evaluate(() => performance.now())
    if (practice) {
      await page.locator('#home [data-do=practice]').click()
      await page.locator('[data-do=harvest]').click()
      await sceneReady(page, 'Gutland')
    } else {
      await page.keyboard.press('Enter')
      await speedrunReady(page)
    }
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
          let device: GPUDevice | undefined
          if (app.graphicsDevice.isWebGPU) {
            const context = app.graphicsDevice.canvas.getContext('webgpu')
            if (!(context instanceof GPUCanvasContext)) throw new Error('No WebGPU context')
            device = context.getConfiguration?.()?.device
          }
          const info = device?.adapterInfo
          return {
            responsiveMs,
            renderer: app.graphicsDevice.deviceType,
            vendor: info?.vendor,
            architecture: info?.architecture,
            software: info?.isFallbackAdapter,
            features: device && [...device.features],
            bytes: files.reduce((sum, f) => sum + f.transferSize, 0),
            files: files.map((f) => [new URL(f.name).pathname, f.encodedBodySize, f.decodedBodySize]),
          }
        }
      }
      throw new Error('No response to throttle')
    })
    console.log('Cold start · Chrome · 20 Mbit/s · 20 ms', {
      mode: practice ? 'practice' : 'speedrun',
      menuMs,
      ...result,
    })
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
  false,
  process.argv.includes('--webgl2') ? 'webgl2' : 'webgpu',
)
