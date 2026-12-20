import assert from 'node:assert/strict'
import { text } from '../src/text.ts'
import { refuseWebGPU } from './graphics-failure.ts'
import { withBrowser } from './preview.ts'

await withBrowser(async (page, url) => {
  const loads: string[] = []
  const exceptions: string[] = []
  page.on('pageerror', (error) => exceptions.push(error.message))
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/^\/(models|textures|audio)\//.test(path) || /\.(webp|bin\.gz|wasm)$/.test(path)) loads.push(path)
  })
  await page.addInitScript(refuseWebGPU)
  for (const failure of ['insecure', 'api', 'adapter', 'device', 'powervr']) {
    await page.goto(`${url}?test=${failure}#${failure}`)
    await page.locator('#reload').waitFor({ timeout: 5000 })
    const language = failure === 'adapter' ? 'lb' : 'en'
    assert.equal(await page.locator('html').getAttribute('lang'), language)
    const t = text(language)
    assert.equal(await page.locator('#loadingText').textContent(), t.webgpu)
    assert.equal(await page.locator('#reload').textContent(), t.reload)
    assert.ok(await page.locator('main').isHidden())
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem('requested')),
      failure === 'powervr' ? 'adapter' : failure === 'adapter' || failure === 'device' ? failure : '',
    )
    assert.equal(await page.evaluate(() => localStorage.getItem('woot.best.1.sentinel')), 'untouched')
  }
  assert.deepEqual(loads, [])
  assert.deepEqual(exceptions, [])
  console.log('When WebGL2 is also unavailable, all five startup failures stop before world loading.')
}, 'unavailable')
