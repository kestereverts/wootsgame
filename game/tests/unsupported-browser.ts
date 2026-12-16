import assert from 'node:assert/strict'
import { text } from '../src/text.ts'
import { withBrowser } from './preview.ts'

await withBrowser(async (page, url) => {
  const loads: string[] = []
  const exceptions: string[] = []
  page.on('pageerror', (error) => exceptions.push(error.message))
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/^\/(models|textures|audio)\//.test(path) || /\.(webp|bin\.gz|wasm)$/.test(path)) loads.push(path)
  })
  await page.addInitScript(() => {
    const failure = location.hash.slice(1)
    localStorage.setItem('woot.settings.1', JSON.stringify({ language: failure === 'adapter' ? 'lb' : 'en' }))
    localStorage.setItem('woot.best.1.sentinel', 'untouched')
    if (failure === 'insecure') Object.defineProperty(window, 'isSecureContext', { value: false })
    sessionStorage.setItem('requested', '')
    const gpu = {
      async requestAdapter() {
        sessionStorage.setItem('requested', 'adapter')
        if (failure === 'adapter') return null
        return {
          features: new Set<string>(),
          async requestDevice() {
            sessionStorage.setItem('requested', 'device')
            throw new Error('Simulated WebGPU device refusal')
          },
        }
      },
    }
    Object.defineProperty(navigator, 'gpu', { value: failure === 'api' ? undefined : gpu })
  })
  for (const failure of ['insecure', 'api', 'adapter', 'device']) {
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
      failure === 'adapter' || failure === 'device' ? failure : '',
    )
    assert.equal(await page.evaluate(() => localStorage.getItem('woot.best.1.sentinel')), 'untouched')
  }
  assert.deepEqual(loads, [])
  assert.deepEqual(exceptions, [])
  console.log(
    'Insecure context, missing WebGPU, unavailable adapter and device refusal stopped before world loading.',
  )
})
