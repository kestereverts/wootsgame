import assert from 'node:assert/strict'
import type { AppBase } from 'playcanvas'
import { sceneReady, withBrowser } from './preview.ts'

await withBrowser(async (page, url) => {
  const exceptions: string[] = []
  page.on('pageerror', (error) => exceptions.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', {
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1',
    })
    localStorage.setItem('woot.settings.1', JSON.stringify({ quality: 'medium', sound: false }))
    if (navigator.gpu) {
      const request = navigator.gpu.requestAdapter.bind(navigator.gpu)
      navigator.gpu.requestAdapter = (options) => {
        sessionStorage.setItem('requested', 'true')
        return request(options)
      }
    }
    Reflect.set(globalThis, Symbol.for('playcanvas.inspector'), {
      register(app: AppBase) {
        window.landscape = app
      },
    })
  })
  const click = (key: string) => page.locator(`[data-do="${key}"]:visible`).click({ timeout: 8000 })
  const backend = () => page.evaluate(() => window.landscape.graphicsDevice.deviceType)
  await page.goto(url)
  await page.locator('#home').waitFor()
  assert.equal(await backend(), 'webgl2')
  assert.equal(await page.evaluate(() => sessionStorage.getItem('requested')), null)
  await click('practice')
  await click('bangkok')
  await sceneReady(page)
  assert.ok(await page.evaluate(() => window.landscape.stats.drawCallCount > 0))
  await page.goto(`${url}?renderer=webgpu`)
  await page.locator('#home').waitFor()
  assert.equal(await backend(), 'webgpu')
  assert.equal(await page.evaluate(() => sessionStorage.getItem('requested')), 'true')
  await page.route('**/textures/bangkok-fracture.webp', (route) =>
    route.fulfill({ status: 200, contentType: 'image/webp', body: 'undecodable WebP' }),
  )
  await click('practice')
  await click('bangkok')
  const error = page.locator('#cityError')
  await error.waitFor()
  assert.match((await error.textContent()) ?? '', /bangkok-fracture\.webp: .+/)
  assert.ok(await page.locator('#jobCompatibility').isVisible())
  await click('cancelLoad')
  await click('speedrun')
  await page.locator('#prepareCompatibility').waitFor()
  assert.match((await page.locator('#prepareError').textContent()) ?? '', /bangkok-fracture\.webp: .+/)
  await page.locator('#prepareCompatibility').click()
  await page.waitForURL(/renderer=webgl2/)
  await page.locator('#home').waitFor()
  assert.equal(await backend(), 'webgl2')
  await click('practice')
  await click('bangkok')
  await sceneReady(page)
  assert.deepEqual(exceptions, [])
  console.log(
    'iPhone startup bypassed WebGPU, rendered Bangkok, and WebGPU override reported the failed file and offered WebGL2',
  )
}, 'allow')
