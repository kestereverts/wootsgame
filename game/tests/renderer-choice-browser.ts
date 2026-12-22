// Which renderer starts, what a page that died leaves behind and what a player can report.
import assert from 'node:assert/strict'
import type { AppBase } from 'playcanvas'
import type { Page } from 'playwright-core'
import { emulatePhone, withBrowser } from './preview.ts'

const safari = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/604.1'
const agents = {
  iphone: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${safari}`,
  // Safari on iPad reports a Mac. Only the touch points tell them apart.
  ipad: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${safari}`,
}

await withBrowser(async (initial, url) => {
  const browser = initial.context().browser()
  if (!browser) throw new Error('No browser')
  const context = await browser.newContext()
  const first = await context.newPage()
  async function visit(prepare: (page: Page) => Promise<unknown>, query = '') {
    const page = await context.newPage()
    await page.addInitScript(() => {
      Reflect.set(globalThis, Symbol.for('playcanvas.inspector'), {
        register(app: AppBase) {
          window.landscape = app
        },
      })
    })
    await prepare(page)
    await page.goto(`${url}${query}`)
    await page.locator('#home').waitFor()
    const renderer = await page.evaluate(() => window.landscape.graphicsDevice.deviceType)
    return { page, renderer }
  }
  const pretend = (userAgent: string, touch: number) => (page: Page) =>
    page.addInitScript(
      ({ userAgent, touch }) => {
        Object.defineProperty(navigator, 'userAgent', { value: userAgent })
        Object.defineProperty(navigator, 'maxTouchPoints', { value: touch })
      },
      { userAgent, touch },
    )
  for (const [name, agent, touch, expected] of [
    ['iPhone', agents.iphone, 5, 'webgl2'],
    ['iPad', agents.ipad, 5, 'webgl2'],
    ['Mac', agents.ipad, 0, 'webgpu'],
  ] as const) {
    const { page, renderer } = await visit(pretend(agent, touch))
    assert.equal(renderer, expected, name)
    await page.close()
  }

  // A phone that closes normally keeps WebGPU.
  const closed = await visit(emulatePhone)
  assert.equal(closed.renderer, 'webgpu')
  await closed.page.goto('about:blank')
  await closed.page.close()
  const again = await visit(emulatePhone)
  assert.equal(again.renderer, 'webgpu')
  // The system ends a page without any event. Restore the mark such a page leaves.
  const mark = await again.page.evaluate(() => localStorage.getItem('woot.renderer.1'))
  assert.match(mark ?? '', /"open":true/)
  await again.page.goto('about:blank')
  await again.page.close()
  await first.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
  await first.goto(`${url}blank`)
  await first.evaluate((value) => localStorage.setItem('woot.renderer.1', value ?? ''), mark)
  for (const attempt of [1, 2]) {
    const { page, renderer } = await visit(emulatePhone)
    assert.equal(renderer, 'webgl2', `visit ${attempt} after a silent crash`)
    await page.close()
  }
  const retry = await visit(emulatePhone, '?renderer=webgpu')
  assert.equal(retry.renderer, 'webgpu')
  await retry.page.goto('about:blank')
  await retry.page.close()

  const { page } = await visit(async (page) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (value: string) => {
            sessionStorage.setItem('copied', value)
          },
        },
      })
      const read = WebGL2RenderingContext.prototype.getParameter
      WebGL2RenderingContext.prototype.getParameter = function (name) {
        return name === 0x9246 ? 'llvmpipe (LLVM 21.1, 256 bits)' : read.call(this, name)
      }
      if (sessionStorage.getItem('fresh')) return
      localStorage.removeItem('woot.settings.1')
      sessionStorage.setItem('fresh', 'yes')
    })
  }, '?renderer=webgl2')
  assert.ok(await page.locator('#software').isVisible(), 'Software rendering needs a warning')
  await page.locator('#home [data-do=settings]').click()
  assert.equal(await page.locator('#quality').textContent(), 'WebGL2 · Low')
  await page.locator('[data-do=graphicsReport]').click()
  const report = await page.evaluate(() => sessionStorage.getItem('copied') ?? '')
  for (const part of ['Renderer: webgl2 (chosen)', 'llvmpipe', 'SOFTWARE RENDERING', 'Tracked memory'])
    assert.ok(report.includes(part), `${part} missing from:\n${report}`)
  console.log('Renderer choice, silent crash memory, software warning and graphics report passed')
}, 'allow')
