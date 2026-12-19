import assert from 'node:assert/strict'
import { browserTimeout, inspect, sceneReady, software, trackMemory } from './preview.ts'

for (const delayed of ['bus', 'bangkok'] as const) {
  const other = delayed === 'bus' ? 'bangkok' : 'bus'
  const texture = delayed === 'bus' ? '**/textures/limestone-normal.webp' : '**/textures/bangkok-sky.webp'
  await inspect(
    async (page) => {
      const finishMemory = await trackMemory(page)
      // On the CPU, draw each new scene without rerendering a frozen menu while assets load.
      if (software)
        await page.evaluate(() => {
          window.landscape.autoRender = false
        })
      const renderScene = async () => {
        if (!software) return
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              const app = window.landscape
              app.renderNextFrame = true
              app.once('frameend', () => resolve())
            }),
        )
      }
      const click = (action: string) =>
        page.locator(`[data-do="${action}"]:visible`).click({ timeout: browserTimeout(4000) })
      const ready = async (job: 'bus' | 'bangkok') => {
        await sceneReady(page, job === 'bus' ? 'Luxembourg City' : 'Bangkok')
        await renderScene()
      }
      async function checkAtlas(name: string) {
        const restored = await page.evaluate((name) => {
          for (const texture of window.landscape.graphicsDevice.textures) {
            if (texture.name !== name) continue
            const source = texture.getSource()
            return (
              source instanceof HTMLCanvasElement &&
              texture.width === source.width &&
              texture.height === source.height &&
              texture.numLevels > 1
            )
          }
          return false
        }, name)
        assert.ok(restored, `Missing full-resolution atlas ${name}`)
      }
      async function change(job: 'bus' | 'bangkok') {
        if (await page.locator('#cityLoad').isVisible()) await click('cancelLoad')
        else {
          await click('pause')
          await click('home')
        }
        await click('practice')
        await click(job)
      }
      await page.route(texture, async (route) => {
        await ready(other)
        await route.continue()
      })
      const pending = page.waitForRequest(texture)
      await click('practice')
      await click(delayed)
      await pending
      await page.waitForFunction(() => window.landscape.root.findByName('Gutland')?.enabled === false)
      assert.ok(await page.locator('#cityLoad').isVisible())
      assert.ok(await page.locator('#playing').isHidden())
      assert.equal(await page.locator('#loadJob').textContent(), delayed === 'bus' ? 'Line 10' : 'Bangkok')
      assert.equal(await page.locator('#clock').textContent(), '00:00.000')
      if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/load-${delayed}.jpg` })
      const delivered = page.waitForResponse(texture)
      await change(other)
      assert.ok((await delivered).ok())
      await change(delayed)
      await ready(delayed)
      assert.ok(await page.locator('#cityLoad').isHidden())
      await page.keyboard.press('e')
      await page.evaluate(() => window.landscape.fire('update', 0.1))
      assert.equal(await page.locator('#clock').textContent(), '00:00.100')
      for (const job of [other, delayed] as const) {
        await change(job)
        await ready(job)
        await checkAtlas(job === 'bus' ? 'Enseignes' : 'Soi signs')
      }
      await click('pause')
      await click('home')
      await page.waitForFunction(() => window.landscape.root.findByName('Gutland')?.enabled)
      await renderScene()
      await checkAtlas('Wheat')
      await checkAtlas('Sheaves')
      const peak = await finishMemory()
      await page.evaluate(() => window.landscape.destroy())
      console.log(`Overlapping practice loads passed · ${delayed} → ${other} → ${delayed}`, { peak })
    },
    software ? undefined : (page) => page.setViewportSize({ width: 2560, height: 1440 }),
    true,
  )
}

// A cancelled practice load may still own the assets when the player starts harvesting.
await inspect(
  async (page) => {
    const texture = '**/textures/limestone-normal.webp'
    const gate = Promise.withResolvers<void>()
    await page.route(texture, async (route) => {
      await gate.promise
      await route.continue()
    })
    const pending = page.waitForRequest(texture)
    await page.locator('#home [data-do=practice]').click()
    await page.locator('[data-do=bus]').click()
    await pending
    await page.locator('[data-do=cancelLoad]').click()
    await page.locator('#home [data-do=practice]').click()
    await page.locator('[data-do=harvest]').click()
    await sceneReady(page, 'Gutland')
    await page.keyboard.down('w')
    await page.waitForFunction(
      () =>
        window.landscape.root.findByName('Gutland')?.enabled &&
        document.getElementById('clock')?.textContent !== '00:00.000',
    )
    const capture = await page.evaluateHandle(() => {
      const device = window.landscape.graphicsDevice
      const gpu = GPUDevice.prototype
      const create = gpu.createRenderPipelineAsync
      const sync = gpu.createRenderPipeline
      let requests = 0,
        pending = 0,
        blocking = 0,
        lastFrame = -1,
        sameFrame = 0,
        peak = 0
      function warming() {
        const target = device.renderTarget
        return (target?.colorBuffer ?? target?.depthBuffer)?.name === 'Pipeline warm-up'
      }
      gpu.createRenderPipeline = function (descriptor) {
        if (warming()) blocking++
        return sync.call(this, descriptor)
      }
      gpu.createRenderPipelineAsync = async function (descriptor) {
        if (!warming()) return create.call(this, descriptor)
        if (lastFrame === window.landscape.frame) sameFrame++
        lastFrame = window.landscape.frame
        requests++
        pending++
        peak = Math.max(peak, pending)
        try {
          return await create.call(this, descriptor)
        } finally {
          pending--
        }
      }
      return () => {
        if (!requests || pending) return false
        for (const texture of device.textures) if (texture.name === 'Pipeline warm-up') return false
        gpu.createRenderPipelineAsync = create
        gpu.createRenderPipeline = sync
        return { requests, peak, blocking, sameFrame }
      }
    })
    gate.resolve()
    const ready = await page.waitForFunction((read) => read(), capture, { timeout: browserTimeout(30000) })
    const result = await ready.jsonValue()
    await ready.dispose()
    await capture.dispose()
    assert.ok(result && result.requests > 0)
    assert.equal(result.peak, 1)
    assert.equal(result.blocking, 0)
    assert.equal(result.sameFrame, 0)
    assert.ok(await page.locator('#cityLoad').isHidden())
    console.log('Line 10 preparation after cancelling Line 10 and starting harvest practice', result)
  },
  (page) => page.setViewportSize({ width: 480, height: 270 }),
)
