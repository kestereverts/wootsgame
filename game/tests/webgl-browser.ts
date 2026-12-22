import assert from 'node:assert/strict'
import type { AppBase } from 'playcanvas'
import type { Page } from 'playwright-core'
import { refuseWebGPU } from './graphics-failure.ts'
import { emulatePhone, sceneReady, withBrowser } from './preview.ts'

async function frame(page: Page) {
  const result = await page.evaluate(async () => {
    const app = window.landscape
    const device = app.graphicsDevice
    const sample = document.createElement('canvas')
    sample.width = 96
    sample.height = 54
    const context = sample.getContext('2d')
    if (!context) throw new Error('No readback')
    await new Promise<void>((resolve) =>
      app.once('frameend', () => {
        context.drawImage(device.canvas, 0, 0, sample.width, sample.height)
        resolve()
      }),
    )
    const pixels = context.getImageData(0, 0, sample.width, sample.height).data
    const colors = new Set(new Uint32Array(pixels.buffer))
    return {
      type: device.deviceType,
      pixels: device.width * device.height,
      colors: colors.size,
      draws: app.stats.drawCallCount,
      error: device.canvas.getContext('webgl2')?.getError(),
    }
  })
  assert.equal(result.type, 'webgl2')
  assert.equal(result.error, 0)
  assert.ok(result.draws > 0 && result.colors > 100, JSON.stringify(result))
}

await withBrowser(async (page, url) => {
  const errors: string[] = []
  const detailMaps: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/\/textures\/bangkok-(?:aggregate|concrete|leather|plaster|fracture)/.test(path))
      detailMaps.push(path)
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.addInitScript(refuseWebGPU)
  await page.addInitScript(() => {
    Reflect.set(globalThis, Symbol.for('playcanvas.inspector'), {
      register(app: AppBase) {
        window.landscape = app
      },
    })
  })
  for (const failure of ['insecure', 'adapter', 'device', 'powervr', 'api']) {
    await page.goto(`${url}?test=${failure}#${failure}`)
    await page.locator('#home').waitFor()
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem('requested')),
      failure === 'device' ? 'device' : failure === 'powervr' || failure === 'adapter' ? 'adapter' : '',
    )
    await frame(page)
    assert.equal(await page.evaluate(() => localStorage.getItem('woot.best.1.sentinel')), 'untouched')
  }
  await page.locator('#locale').click()
  assert.match((await page.evaluate(() => localStorage.getItem('woot.settings.1'))) ?? '', /"quality":"high"/)
  const click = (key: string) => page.locator(`[data-do="${key}"]:visible`).click()
  for (const [mode, root] of [
    ['harvest', 'Gutland'],
    ['bus', 'Luxembourg City'],
    ['bangkok', 'Bangkok'],
  ] as const) {
    await click('practice')
    await click(mode)
    await sceneReady(page, root)
    await page.keyboard.down('w')
    await page.waitForFunction(() => document.getElementById('clock')?.textContent?.startsWith('00:01.'))
    await page.keyboard.up('w')
    await frame(page)
    await page.keyboard.press('c')
    await frame(page)
    await page.keyboard.press('Escape')
    await click('home')
  }
  await page.evaluate(() => {
    const gl = window.landscape.graphicsDevice.canvas.getContext('webgl2')
    const loss = gl?.getExtension('WEBGL_lose_context')
    if (!loss) throw new Error('No context loss extension')
    gl?.canvas.addEventListener('webglcontextlost', () => setTimeout(() => loss.restoreContext(), 250), {
      once: true,
    })
    loss.loseContext()
  })
  await page.locator('#loading').waitFor()
  await page.locator('#home').waitFor()
  await frame(page)

  // On phones the other jobs are parked. Losing the context must not bring them all back.
  await emulatePhone(page)
  await page.goto(`${url}#adapter`)
  await page.locator('#home').waitFor()
  for (const [mode, root] of [
    ['bus', 'Luxembourg City'],
    ['bangkok', 'Bangkok'],
  ] as const) {
    await click('practice')
    await click(mode)
    await sceneReady(page, root)
    await page.evaluate(() => {
      const gl = window.landscape.graphicsDevice.canvas.getContext('webgl2')
      const loss = gl?.getExtension('WEBGL_lose_context')
      if (!loss) throw new Error('No context loss extension')
      gl?.canvas.addEventListener('webglcontextlost', () => setTimeout(() => loss.restoreContext(), 250), {
        once: true,
      })
      loss.loseContext()
    })
    await page.locator('#loading').waitFor()
    await page.locator('#loading').waitFor({ state: 'hidden' })
    await frame(page)
    const tracked = await page.evaluate(() => window.landscape.stats.vramTotalBytes / 1048576)
    assert.ok(tracked < 210, `${mode} tracks ${tracked} MiB after recovery`)
    await click('home')
    await frame(page)
  }
  assert.deepEqual(errors, [])
  assert.ok(detailMaps.length > 0, 'WebGL2 must load the same surfaces as WebGPU')
  console.log('WebGL2 startup, PowerVR refusal, three live jobs, cab views and context recovery passed')
}, 'allow')
