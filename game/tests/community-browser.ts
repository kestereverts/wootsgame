import assert from 'node:assert/strict'
import { time } from '../src/records.ts'
import { harvestRules, hz } from '../src/simulation/harvest.ts'
import { currentSpeedrun, fullSpeedrun, night } from './bangkok-route.ts'
import { busReplay } from './bus-route.ts'
import { keyboard } from './keyboard.ts'
import { inspect, sceneReady } from './preview.ts'
import { fieldRun } from './route.ts'

process.env.WOOT_DB = ':memory:'
const record = fieldRun(true, harvestRules)
const archive = { ...fieldRun(true), mode: 'practice' }
const folder = process.env.CAPTURES
await inspect(
  async (page) => {
    const capture = async (name: string) => {
      if (folder) await page.screenshot({ path: `${folder}/${name}.jpg`, quality: 92 })
    }
    const click = (key: string) => page.locator(`[data-do="${key}"]:visible`).click({ timeout: 5000 })
    const at = () => page.locator('#resultTime').textContent()
    const base = page.url()
    const submit = (data: unknown) => page.request.post(new URL('/api/replays', base).href, { data })
    await capture('home')
    await click('practice')
    await click('harvest')
    await sceneReady(page, 'Gutland')
    await keyboard(page, record)
    assert.equal(await at(), time(record.ticks))
    await capture('finish')
    await click('publish')
    await page.locator('#makeLink').click()
    const field = page.locator('#replayURL')
    await field.waitFor()
    const link = await field.inputValue()
    assert.ok(link.startsWith(`${base}#replay=`))
    assert.deepEqual(await (await page.request.get(`${base}api/leaderboard/practice`)).json(), [])
    await page.locator('#nickname').fill('Mëttwoch')
    await page.locator('#submitScore').click()
    await page.locator('#viewBoard').waitFor()
    await capture('posted')
    const connected = currentSpeedrun()
    const earlier = fullSpeedrun()
    for (const replay of [archive, earlier, connected, busReplay(), night]) {
      const result = await submit({ name: 'Woot', replay })
      assert.equal(result.status(), 201)
    }
    await page.locator('#viewBoard').click()
    await page.locator('#times li').first().waitFor()
    assert.deepEqual(await page.locator('#times b').allTextContents(), ['Mëttwoch', 'Woot'])
    assert.match((await page.locator('#times').textContent()) ?? '', /Older version · v1/)
    await capture('board')
    await page.setViewportSize({ width: 390, height: 844 })
    await capture('phone-board')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    await page.setViewportSize({ width: 1280, height: 768 })
    for (const tab of ['bus', 'bangkok', 'speedrun', 'practice']) {
      await page.locator(`[data-event="${tab}"]`).click()
      await page.locator('#times li').first().waitFor()
      if (tab === 'speedrun') {
        assert.deepEqual(await page.locator('#times h3').allTextContents(), [
          'Current version · v16',
          'Older version · v13',
        ])
        assert.deepEqual(await page.locator('#times time').allTextContents(), [
          time(connected.ticks),
          time(earlier.ticks),
        ])
        assert.equal(await page.locator('#times li .controls').count(), 2)
      }
    }
    await page.locator('#times button').first().click()
    await page.locator('#watching').waitFor()
    await page.evaluate((dt) => window.landscape.fire('update', dt), record.ticks / hz)
    assert.equal(await at(), time(record.ticks))
    assert.equal(await page.locator('[data-do=publish]').isVisible(), false)
    await click('home')
    await click('records')
    await page.locator('.share-best:visible').first().click()
    await page.locator('#makeLink').click()
    await field.waitFor()
    assert.equal(await field.inputValue(), link)
    await page.evaluate(() => localStorage.clear())
    await page.goto('about:blank')
    await page.goto(link)
    await page.locator('#playShared').waitFor()
    await capture('shared')
    await page.locator('#playShared').click()
    await page.locator('#watching').waitFor()
    await page.evaluate((dt) => window.landscape.fire('update', dt), record.ticks / hz)
    assert.equal(await at(), time(record.ticks))
    assert.ok(
      await page.evaluate(() => !Object.keys(localStorage).some((key) => key.startsWith('woot.best.'))),
    )
    await click('home')
    await page.goto(`${base}#replay=broken`)
    await page.locator('#shared').waitFor()
    assert.match((await page.locator('#sharedStatus').textContent()) ?? '', /invalid/)
    console.log(
      'Verified private link, public result, four leaderboards, older runs, fresh storage, playback and invalid link.',
    )
  },
  async (page) => {
    await page.setViewportSize({ width: 1280, height: 768 })
    if (folder)
      await page.route(
        '**/assets/index-*.js',
        async (route) => {
          await page.locator('#loading').waitFor()
          await page.screenshot({ path: `${folder}/loading.jpg` })
          await route.continue()
        },
        { times: 1 },
      )
  },
  true,
)
