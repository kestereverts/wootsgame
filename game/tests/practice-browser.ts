import assert from 'node:assert/strict'
import { inspect, sceneReady } from './preview.ts'

await inspect(
  async (page) => {
    await page.locator('[data-do=practice]').click()
    const monitor = await page.evaluateHandle(() => {
      const app = window.landscape
      const night = app.root.findByName('Bangkok')
      const loader = document.getElementById('cityLoad')
      const clock = document.getElementById('clock')
      if (!night || !loader || !clock) throw new Error('Missing Bangkok practice controls')
      const device = app.graphicsDevice
      const gpu = GPUDevice.prototype
      const create = gpu.createRenderPipeline
      const compile = gpu.createRenderPipelineAsync
      const complete = GPUQueue.prototype.onSubmittedWorkDone
      const createTexture = gpu.createTexture
      const usage =
        (globalThis as typeof globalThis & { GPUTextureUsage?: { TRANSIENT_ATTACHMENT?: number } })
          .GPUTextureUsage?.TRANSIENT_ATTACHMENT ?? 0
      let resizing = false,
        allocations = 0,
        transient = 0
      gpu.createTexture = function (descriptor) {
        if (resizing) {
          allocations++
          if (descriptor.usage & usage) transient++
        }
        return createTexture.call(this, descriptor)
      }
      const pass = device.startRenderPass
      const times: number[] = []
      let held = 0,
        prepared = 0,
        pending = 0,
        pendingAtStart = -1,
        blocking = 0,
        late = 0,
        width = 0
      GPUQueue.prototype.onSubmittedWorkDone = async function () {
        await complete.call(this)
        if (!night.enabled || loader.hidden) return
        // Simulate a delayed first presentation while the throttle stays down.
        for (let i = 0; i < 3; i++)
          await new Promise<void>((resolve) => app.once('frameend', () => resolve()))
        if (!loader.hidden && clock.textContent === '00:00.000') held++
      }
      gpu.createRenderPipelineAsync = async function (descriptor) {
        prepared++
        pending++
        try {
          return await compile.call(this, descriptor)
        } finally {
          pending--
        }
      }
      gpu.createRenderPipeline = function (descriptor) {
        if (device.renderTarget?.colorBuffer?.name === 'Pipeline warm-up') blocking++
        if (times.length && night.enabled && loader.hidden) late++
        return create.call(this, descriptor)
      }
      device.startRenderPass = function (render) {
        if (render.renderTarget?.name === 'PrepassRT') width = render.renderTarget.width
        pass.call(this, render)
      }
      const frames = app.on('frameend', () => {
        if (!night.enabled || !loader.hidden || !app.timeScale) return
        if (!times.length) pendingAtStart = pending
        times.push(app.stats.frameTime)
      })
      return {
        trackResize: (active: boolean) => {
          resizing = active
          return { allocations, transient, supported: device.supportsTransientAttachments }
        },
        width: () => width,
        stop() {
          gpu.createRenderPipeline = create
          gpu.createRenderPipelineAsync = compile
          GPUQueue.prototype.onSubmittedWorkDone = complete
          gpu.createTexture = createTexture
          device.startRenderPass = pass
          frames.off()
          return {
            held,
            prepared,
            pendingAtStart,
            blocking,
            late,
            frames: times.length,
            over25: times.filter((t) => t > 25).length,
            over50: times.filter((t) => t > 50).length,
            worst: Math.max(...times),
          }
        },
      }
    })
    await page.locator('[data-do=bangkok]').click()
    await page.keyboard.down('w')
    await page.waitForFunction(() => document.getElementById('clock')?.textContent?.startsWith('00:06'))
    await page.keyboard.press('c')
    await page.waitForFunction(() => document.getElementById('clock')?.textContent?.startsWith('00:07'))
    await page.keyboard.up('w')
    const canvasWidth = await page.evaluate(() => {
      const app = window.landscape
      // Exercise sustained pressure independently of the test machine's speed.
      for (let i = 0; i < 60; i++) app.fire('frameupdate', 34)
      app.timeScale = 0
      return app.graphicsDevice.width
    })
    const width = () =>
      monitor.evaluate(
        (m) => new Promise<number>((resolve) => window.landscape.once('frameend', () => resolve(m.width()))),
      )
    const reduced = await width()
    assert.equal(reduced, Math.floor(canvasWidth * 0.8), 'Sustained pressure must preserve scene detail')
    await page.keyboard.press('v')
    assert.equal(await width(), canvasWidth)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await page.locator('#pause [data-do=home]').click()
    await page.locator('[data-do=practice]').click()
    await page.locator('[data-do=nightDemo]').click()
    await sceneReady(page)
    // Sample the real route with a consistent frame history, independent of host load.
    const advance = (seconds: number, count: number, ms: number) =>
      page.evaluate(
        ({ seconds, count, ms }) => {
          const app = window.landscape
          app.fire('update', seconds)
          app.timeScale = 1
          for (let i = 0; i < count; i++) app.fire('frameupdate', ms)
          app.timeScale = 0
        },
        { seconds, count, ms },
      )
    await advance(36, 0, 0)
    assert.equal(await width(), canvasWidth)
    await monitor.evaluate((m) => m.trackResize(true))
    await advance(0, 6, 34)
    const atGate = await width()
    const resize = await monitor.evaluate((m) => m.trackResize(false))
    console.log('Train crossing texture allocations', resize)
    assert.ok(resize.allocations <= 10, 'A scene resize must leave the bloom targets intact')
    if (resize.supported)
      assert.ok(resize.transient >= 4, 'Expected transient MSAA, prepass and reflection attachments')
    assert.equal(atGate, Math.floor(canvasWidth * 0.9), 'One burst of slow frames must only cost one step')
    await advance(5, 400, 20)
    assert.equal(await width(), atGate, 'Keep the render targets while pulling away from the train')
    await advance(4, 325, 20)
    assert.equal(await width(), canvasWidth, 'Recover full resolution on the open road')
    const stats = await monitor.evaluate((m) => m.stop())
    await monitor.dispose()
    console.log('Cold Bangkok Practice with immediate throttle', { ...stats, canvasWidth, reduced })
    assert.equal(stats.held, 2, 'Both Play and Watch must wait for their first complete frame')
    assert.ok(stats.prepared > 0 && stats.frames > 0)
    assert.equal(stats.pendingAtStart, 0)
    assert.equal(stats.blocking, 0)
    assert.equal(stats.late, 0)
    await page.evaluate(() => window.landscape.destroy())
  },
  async (page) => {
    await page.setViewportSize({ width: 2560, height: 1440 })
    await page.addInitScript(() =>
      localStorage.setItem('woot.settings.1', JSON.stringify({ quality: 'high', sound: true, music: true })),
    )
  },
)
