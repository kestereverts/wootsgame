import { chromium, expect } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const key = Symbol.for('playcanvas.inspector')
    const playcanvasApps = (globalThis.__playcanvasApps = new Map())
    globalThis[key] = {
      playcanvasApps,
      register: (app, info) => playcanvasApps.set(app, info),
      unregister: (app) => playcanvasApps.delete(app),
    }
  })
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5173/')
  await page.waitForFunction(() => globalThis.__playcanvasApps?.size > 0)
  const frame = () =>
    page.evaluate(
      () => new Promise((resolve) => [...__playcanvasApps.keys()][0].once('frameend', () => resolve(true))),
    )
  const shot = async (label) => {
    await frame()
    if (process.env.CAPTURES) await page.screenshot({ path: join(tmpdir(), 'woot-' + label + '.png') })
  }
  await shot('view')
  const look = page.locator('#look')
  await expect(look).toHaveText('Dreamlike')
  await page.keyboard.press('v')
  await expect(look).toHaveText('Original')
  await shot('original')
  await look.click()
  await expect(look).toHaveText('Dreamlike')
  await page.keyboard.down('w')
  await expect(page.locator('#gear')).toHaveText('D')
  await page.keyboard.up('w')
  await page.keyboard.press('r')
  await frame()
  const tyre = await page.evaluate(() => {
    const app = [...__playcanvasApps.keys()][0]
    app.timeScale = 0
    return app.root.findByName('Wheel 0 1').render.meshInstances[0].aabb.getMin().y
  })
  expect(tyre).toBeCloseTo(0, 4)
  // Use real key events, advancing the engine by reproducible 120 Hz steps
  // between them, independent of GPU load or screenshot timing.
  async function drive(t, ...keys) {
    for (const key of keys) await page.keyboard.down(key)
    await page.evaluate(
      (ticks) => {
        const app = [...__playcanvasApps.keys()][0]
        for (let i = 0; i < ticks; i++) app.update(1 / 120)
      },
      Math.round(t * 120),
    )
    for (const key of keys) await page.keyboard.up(key)
  }
  async function headings() {
    await frame()
    return page.evaluate(() => {
      const { root } = [...__playcanvasApps.keys()][0]
      const yaw = (name) => {
        const { x, z } = root.findByName(name).forward
        return Math.atan2(x, -z)
      }
      return { front: yaw('Bus front'), rear: yaw('Bus rear'), camera: yaw('Chase camera') }
    })
  }
  await drive(3, 'w')
  await drive(0.1, 'd')
  await drive(0.05)
  const released = await headings()
  await drive(0.6)
  const coasting = await headings()
  await drive(1)
  const settled = await headings()
  expect(released.front).toBeGreaterThan(0)
  expect(settled.rear).toBeGreaterThan(released.rear)
  expect(settled.front).toBeCloseTo(coasting.front, 3)
  expect(settled.camera - settled.front).toBeCloseTo(released.camera - released.front, 5)
  await page.keyboard.press('m')
  await expect(page.locator('#audio')).toHaveAccessibleName('Enable sound')
  await page.locator('#audio').click()
  await expect(page.locator('#audio')).toHaveAccessibleName('Mute sound')
  await page.keyboard.press('r')
  await drive(1, 's')
  await expect(page.locator('#gear')).toHaveText('R')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toBeVisible()
  await page.getByText('Resume', { exact: true }).click()
  await page.keyboard.press('r')
  await frame()
  await expect(page.locator('#time')).toHaveText('00:00.00')
  await drive(4.24, 'w')
  await drive(4.1, 'Space')
  await expect(page.locator('#name')).toHaveText('Place Guillaume')
  await drive(4.4, 'ArrowUp')
  await expect(page.locator('#prompt')).toContainText('Brake to')
  await drive(1.1, 'Space')
  await expect(page.locator('#speed')).toHaveText('29')
  await drive(1.3, 'ArrowRight')
  await expect(page.locator('#slip')).toBeVisible()
  await drive(1.1, 'd')
  await shot('corner')
  const before = await headings()
  const clock = await page.locator('#time').innerText()
  await page.keyboard.press('v')
  await shot('original-corner')
  expect(await headings()).toEqual(before)
  await look.click()
  await frame()
  expect(await headings()).toEqual(before)
  await expect(page.locator('#time')).toHaveText(clock)
  await page.keyboard.press('c')
  await shot('top')
  await page.keyboard.press('c')
  await shot('chase')
  await page.keyboard.press('c')
  await shot('angled')
  await page.keyboard.press('c')
  await drive(1.38, 'd')
  await drive(2.35, 'w')
  await drive(0.72, 'a')
  await drive(0.17, 'w')
  await drive(4.25, 'Space')
  await expect(page.locator('#name')).toHaveText('Gare Centrale')
  await drive(4.28, 'w')
  await drive(1.02, 'Space')
  await drive(3.78, 'd')
  await drive(2.35, 'w')
  await drive(0.72, 'a')
  await drive(1, 'w')
  await drive(4.5, 'Space')
  await expect(page.locator('dialog')).toContainText('Cheers, farmer!')
  await shot('finish')
  console.log(await page.locator('dialog').innerText())
  await page.locator('#resume').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  await expect(page.locator('#game')).toHaveCSS('height', '844px')
  const go = page.locator('[data-key="ArrowUp"]')
  await go.hover()
  await page.mouse.down()
  await drive(0.5)
  await page.mouse.up()
  await expect(page.locator('#gear')).toHaveText('D')
  await expect(page.locator('#name')).toHaveText('Parc Municipal')
  expect(errors).toEqual([])
} finally {
  await browser.close()
}
