import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'
import { browserTimeout, trackMemory } from './preview.ts'

export async function checkPreparation(page: Page) {
  const finishMemory = await trackMemory(page)
  const city = Promise.withResolvers<void>()
  const sound = Promise.withResolvers<void>()
  let loads = 0,
    banks = 0
  const texture = '**/textures/limestone-normal.webp'
  await page.route(texture, async (route) => {
    loads++
    await city.promise
    await route.continue()
  })
  await page.route('**/audio/bangkok.flac', async (route) => {
    banks++
    await sound.promise
    await route.continue()
  })
  const click = (name: string) => page.locator(`[data-do="${name}"]:visible`).click()
  const clock = page.locator('#clock')
  const playing = page.locator('#playing')
  const loading = page.waitForRequest(texture)
  await click('speedrun')
  await loading
  assert.ok(await playing.isHidden())
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('#home [data-do=speedrun]:focus').isVisible())
  await page.keyboard.press('Enter')
  await page.keyboard.down('w')
  await page.waitForFunction(
    () =>
      document.querySelector('#preparation:not([hidden]) .bus-route[aria-current]') &&
      !window.landscape.root.findByName('Gutland')?.enabled,
  )
  const capture = await page.evaluateHandle(() => {
    const app = window.landscape
    const views = new Set<string>()
    const complete = GPUQueue.prototype.onSubmittedWorkDone
    GPUQueue.prototype.onSubmittedWorkDone = async function () {
      const active = ['Gutland', 'Luxembourg City', 'Bangkok'].filter(
        (name) => app.root.findByName(name)?.enabled,
      )
      await complete.call(this)
      views.add(active.join(','))
    }
    return () => {
      GPUQueue.prototype.onSubmittedWorkDone = complete
      return [...views]
    }
  })
  city.resolve()
  await page.waitForFunction(
    () => document.getElementById('prepareStatus')?.textContent === 'Preparing sound…',
    undefined,
    { timeout: browserTimeout(30000) },
  )
  assert.ok(await playing.isHidden())
  assert.equal(await clock.textContent(), '00:00.000')
  assert.deepEqual(await capture.evaluate((read) => read()), ['Luxembourg City', 'Bangkok', 'Gutland'])
  await capture.dispose()
  sound.resolve()
  await playing.waitFor()
  assert.ok(await page.locator('#preparation').isHidden())
  assert.ok(await page.locator('#cityLoad').isHidden())
  assert.ok(
    await page.evaluate(() => {
      const app = window.landscape
      for (const texture of app.graphicsDevice.textures) if (texture.name === 'Pipeline warm-up') return false
      return app.root.findByName('Gutland')?.enabled
    }),
  )
  await page.evaluate(() => window.landscape.fire('update', 0.1))
  assert.equal(await clock.textContent(), '00:00.000')
  await page.keyboard.up('w')
  await page.keyboard.down('w')
  await page.waitForFunction(() => document.getElementById('clock')?.textContent !== '00:00.000')
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  await click('restart')
  assert.equal(await clock.textContent(), '00:00.000')
  await page.keyboard.press('Escape')
  await click('home')
  await click('speedrun')
  assert.ok(await playing.isVisible())
  assert.equal(await clock.textContent(), '00:00.000')
  assert.equal(loads, 1)
  assert.equal(banks, 1)
  console.log('Prepared speedrun, cancellation, audio, held input and reuse passed', await finishMemory())
}
