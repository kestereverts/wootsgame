import assert from 'node:assert/strict'
import { inspect } from './preview.ts'

await inspect(async (page) => {
  const frame = () =>
    page.evaluate(() => new Promise<void>((resolve) => window.landscape.once('frameend', () => resolve())))
  const position = () =>
    page.evaluate(() => window.landscape.root.findByName('Tour camera')?.getPosition().toString())
  const heading = () => page.evaluate(() => window.landscape.root.findByName('Tour camera')?.forward.x ?? 0)
  const seek = page.locator('#seek')
  if ((await page.locator('#play').getAttribute('aria-label')) === 'Play flight')
    await page.locator('#play').click()
  await page.waitForFunction(() => Number(document.querySelector('input')?.value) > 0)
  await page.keyboard.press('Space')
  const start = await position()
  await frame()
  assert.equal(await position(), start)
  const look = page.locator('#look')
  const sceneState = () =>
    page.evaluate(() => {
      const { root } = window.landscape
      return [
        root.findByName('Golden hour')?.enabled,
        root.findByName('Drifting clouds')?.enabled,
        root.findByName('Poplar leaves')?.enabled,
        root.findByName('Poplars')?.enabled,
      ]
    })
  assert.deepEqual(await sceneState(), [true, false, true, false])
  const skyClip = { x: 700, y: 60, width: 500, height: 100 }
  const dreamSky = await page.screenshot({ clip: skyClip })
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('v')
    await frame()
    assert.deepEqual(await sceneState(), [false, true, false, true])
    assert.equal(await position(), start)
    assert.ok(!dreamSky.equals(await page.screenshot({ clip: skyClip })))
    await look.click()
    await frame()
    assert.deepEqual(await sceneState(), [true, false, true, false])
    assert.equal(await position(), start)
  }
  await page.keyboard.down('w')
  await page.waitForFunction(
    (prev) => window.landscape.root.findByName('Tour camera')?.getPosition().toString() !== prev,
    start,
  )
  await page.keyboard.up('w')
  assert.equal(await page.locator('#free').getAttribute('aria-pressed'), 'true')
  const beforeDrag = await heading()
  await page.mouse.move(600, 280)
  await page.mouse.down()
  await page.mouse.move(760, 300, { steps: 10 })
  await page.mouse.up()
  await frame()
  assert.ok((await heading()) > beforeDrag, 'dragging right should turn the camera to the right')
  await page.keyboard.press('f')
  await frame()
  assert.equal(await position(), start)
  for (const value of ['0', '8', '18', '32', '41', '52', '65', '73']) {
    await seek.fill(value)
    await frame()
    const state = await page.evaluate(() => {
      const app = window.landscape
      const camera = app.root.findByName('Tour camera')
      return { draws: app.stats.drawCallCount, position: camera?.getPosition().toString() }
    })
    assert.ok(state.draws > 5 && state.position)
    if (value === '8') {
      // With the tour paused, the crop should still move in the breeze.
      const clip = { x: 780, y: 700, width: 320, height: 140 }
      const first = await page.screenshot({ clip })
      await page.waitForTimeout(300)
      assert.ok(!first.equals(await page.screenshot({ clip })), 'wheat is static')
    }
    if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/gutland-${value}.jpg` })
  }
  await page.locator('#stats').click()
  await page.waitForFunction(() => document.querySelector('#details')?.textContent?.includes('Draws'))
  await page.keyboard.press('p')
  for (const [quality, max] of [
    ['low', 1000000],
    ['medium', 1800000],
    ['high', 2700000],
  ] as const) {
    await page.selectOption('#quality', quality)
    await frame()
    const pixels = await page.evaluate(
      () => window.landscape.graphicsDevice.width * window.landscape.graphicsDevice.height,
    )
    assert.ok(
      pixels <= max + 2000 && pixels >= Math.min(1920 * 1080, max) - 3000,
      `${quality} pixels: ${pixels}`,
    )
  }
  await page.setViewportSize({ width: 375, height: 812 })
  await frame()
  assert.ok(
    await page.evaluate(
      () => document.querySelector('nav')?.scrollWidth === document.querySelector('nav')?.clientWidth,
    ),
  )
  await page.locator('#hide').click()
  assert.ok(await page.locator('main').isHidden())
  await page.locator('canvas').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => Number(document.querySelector('input')?.value) > 73)
  await page.evaluate(() => window.landscape.destroy())
  await page.keyboard.press('v')
  await look.click()
  assert.equal(await look.getAttribute('aria-pressed'), 'true')
  await page.locator('#play').click()
  assert.equal(await page.locator('#play').getAttribute('aria-label'), 'Pause flight')
  console.log('Tour, controls, quality presets, mobile layout and teardown passed.')
})
