import { chromium, expect } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rulesVersion, ticksPerSecond } from '../src/drive.ts'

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
  await page.evaluate(() => localStorage.setItem('woot.line10.v2', '1'))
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
  async function applyInput(ticks, keys, ticksPerUpdate) {
    for (const key of keys) await page.keyboard.down(key)
    const checkpoint = await page.evaluate(
      ({ ticks, ticksPerUpdate }) => {
        const app = [...__playcanvasApps.keys()][0]
        for (let i = 0; i < ticks; i += ticksPerUpdate) {
          app.update(Math.min(ticksPerUpdate, ticks - i) / 120)
        }
        const front = app.root.findByName('Bus front')
        const rear = app.root.findByName('Bus rear')
        const { x, z } = front.getPosition()
        return {
          x,
          z,
          front: [front.forward.x, front.forward.z],
          rear: [rear.forward.x, rear.forward.z],
          speed: document.querySelector('#speed').textContent,
          stop: document.querySelector('#name').textContent,
          time: document.querySelector('#time').textContent,
        }
      },
      { ticks, ticksPerUpdate },
    )
    for (const key of keys) await page.keyboard.up(key)
    return checkpoint
  }
  const route = []
  const actions = { w: 'gas', ArrowUp: 'gas', d: 'right', ArrowRight: 'right', a: 'left', s: 'reverse', Space: 'brake' }
  const bindings = { gas: 'ArrowUp', right: 'ArrowRight', left: 'ArrowLeft', reverse: 'ArrowDown', brake: 'Space' }
  async function drive(t, ...keys) {
    const ticks = Math.round(t * ticksPerSecond)
    const checkpoint = await applyInput(ticks, keys, 1)
    route.push({ ticks, commands: keys.map((key) => actions[key]), checkpoint })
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
  const paused = await applyInput(0, [], 1)
  expect(await applyInput(120, ['w'], 4)).toEqual(paused)
  await page.getByText('Resume', { exact: true }).click()
  await page.keyboard.press('r')
  await frame()
  await expect(page.locator('#time')).toHaveText('00:00.00')
  route.length = 0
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
  const bestKey = `woot.line10.v${rulesVersion}`
  const saved = await page.evaluate((key) => localStorage.getItem(key), bestKey)
  expect(await page.evaluate(() => localStorage.getItem('woot.line10.v2'))).toBe('1')
  expect(Number(saved)).toBe(5087)
  const trace = route.map(({ ticks, commands }) => [ticks, commands])
  for (const batch of [2, 4]) {
    await page.locator('#resume').click()
    let tick = 0
    for (const { ticks, commands, checkpoint } of route) {
      tick += ticks
      const keys = commands.map((action) => bindings[action])
      const context = `Line 10 v${rulesVersion}, fixed course, tick ${tick}, batch ${batch}: ${JSON.stringify(trace)}`
      expect(await applyInput(ticks, keys, batch), context).toEqual(checkpoint)
    }
    await expect(page.locator('dialog')).toContainText('Cheers, farmer!')
    expect(await page.evaluate((key) => localStorage.getItem(key), bestKey)).toBe(saved)
    console.log(`Matched all ${route.length} replay checkpoints at ${batch} ticks per update.`)
  }
  await page.locator('#resume').click()
  await frame()
  const resources = () => page.evaluate(() => {
    const app = [...__playcanvasApps.keys()][0]
    return { apps: __playcanvasApps.size, children: app.root.children.length, bytes: app.stats.vramTotalBytes }
  })
  const baseline = await resources()
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('r')
    await frame()
    expect(await resources()).toEqual(baseline)
  }
  const keyboard = await applyInput(60, ['w'], 1)
  await page.keyboard.press('r')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  await expect(page.locator('#game')).toHaveCSS('height', '844px')
  const go = page.locator('[data-key="ArrowUp"]')
  await go.hover()
  await page.mouse.down()
  expect(await applyInput(60, [], 4)).toEqual(keyboard)
  await page.mouse.up()
  await expect(page.locator('#gear')).toHaveText('D')
  await expect(page.locator('#name')).toHaveText('Parc Municipal')
  await page.evaluate(() => [...__playcanvasApps.keys()][0].destroy())
  await page.keyboard.press('m')
  await expect(page.locator('#audio')).toHaveAccessibleName('Mute sound')
  expect(await page.evaluate(() => __playcanvasApps.size)).toBe(0)
  expect(errors).toEqual([])
} finally {
  await browser.close()
}
