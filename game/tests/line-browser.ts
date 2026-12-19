import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import type { CameraComponent, Entity, RenderComponent } from 'playcanvas'
import oldNight from '../src/bangkok/night-v4.json'
import forward from '../src/bangkok/night-v5.json'
import recording from '../src/city/line-10-v2.json'
import { planting } from '../src/city/valley.ts'
import { recordKey, time } from '../src/records.ts'
import { approachRules } from '../src/simulation/approaches.ts'
import { lowerTime } from '../src/simulation/bus.ts'
import { harvestRules, hz } from '../src/simulation/harvest.ts'
import { type Replay, readReplay } from '../src/simulation/replay.ts'
import { elevation } from '../src/simulation/streets.ts'
import { currentNight, currentSpeedrun, fullSpeedrun } from './bangkok-route.ts'
import { bakeryDrive, busReplay, speedrunReplay } from './bus-route.ts'
import recovery from './fixtures/bangkok-recovery-v6.json'
import { keyboard } from './keyboard.ts'
import { inspect, retryMemory } from './preview.ts'
import { fieldRun } from './route.ts'
import { checkFreeLook, checkPanelDepth } from './visibility.ts'

const firstTwo = speedrunReplay(),
  speedrun = currentSpeedrun(),
  thirteenth = fullSpeedrun(),
  field = fieldRun(true, harvestRules),
  seventh = fullSpeedrun(firstTwo),
  savedSpeedrun = { ...speedrun, mode: 'campaign' },
  earlier = fullSpeedrun(firstTwo, readReplay(oldNight)),
  fifth = fullSpeedrun(firstTwo, readReplay(forward)),
  sixth = fullSpeedrun(firstTwo, readReplay(recovery)),
  bus = busReplay(),
  practice = busReplay(false, 0, approachRules),
  old = fieldRun(true)
const key = (r: Replay) => recordKey(r.mode, r.seed, r.rules)

await inspect(
  async (page) => {
    const click = (action: string) => page.locator(`[data-do="${action}"]:visible`).click({ timeout: 4000 })
    const press = (name: string) => page.keyboard.press(name)
    const text = (id: string) => page.locator(`#${id}`).textContent()
    const waitForCity = () =>
      page.waitForFunction(
        () =>
          window.landscape.root.findByName('Luxembourg City')?.enabled &&
          document.getElementById('cityLoad')?.hidden,
      )
    const stored = (r: Replay) => page.evaluate((k) => localStorage.getItem(k), key(r))
    const frame = () =>
      page.evaluate(() => new Promise<void>((resolve) => window.landscape.once('frameend', () => resolve())))
    async function capture(name: string) {
      await frame()
      if (process.env.CAPTURES)
        await page.screenshot({ path: `${process.env.CAPTURES}/${name}.jpg`, quality: 94 })
    }
    async function advance(ticks: number) {
      await page.evaluate(
        ({ ticks, hz }) => {
          for (let i = 0; i < ticks; i += 12) window.landscape.fire('update', Math.min(12, ticks - i) / hz)
        },
        { ticks, hz },
      )
    }
    const drive = (run: Pick<Replay, 'ticks' | 'commands'>) => keyboard(page, run)
    async function pose() {
      return page.evaluate(() => {
        const root = window.landscape.root
        const node = (name: string) => root.findByName(name) as Entity
        const front = node('Front suspension'),
          rear = node('Rear suspension')
        const sill = (name: string) => node(name).getPosition().y
        const mirrors = (root.findComponents('camera') as CameraComponent[]).filter(
          (c) => c.entity.name.startsWith('317 · ') && c.entity.enabled,
        )
        return {
          front: sill('Front door A'),
          rear: sill('Rear door A'),
          tyre: sill('Steer R'),
          wheel: sill('Drive R'),
          eye: sill('Player'),
          angles: [front.getLocalEulerAngles().z, rear.getLocalEulerAngles().z],
          door: node('Front door A').getLocalEulerAngles().y,
          rearDoor: node('Rear door A').getLocalEulerAngles().y,
          mirrors: mirrors.map((m) => m.renderTarget?.width),
        }
      })
    }
    const lightingRequests = () =>
      page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((entry) => new URL(entry.name).pathname)
          .filter((path) => /\/(luxembourg|saloon)\.bin\.gz$/.test(path))
          .sort(),
      )
    await capture('home')
    assert.deepEqual(await lightingRequests(), [])
    const construction = await page.evaluateHandle(() => {
      const app = window.landscape
      let bus = 0,
        roads = 0
      const frames = app.on('frameend', () => {
        const city = app.root.findByName('Luxembourg City')
        if (!city?.findByName('Fleet 317')) return
        if (!city.findByName('Driver · 317')) bus++
        else if (!city.findByName('Carriageway')) roads++
        else frames.off()
      })
      return () => ({ bus, roads })
    })
    await click('speedrun')
    await page.waitForFunction(() => !!window.landscape.root.findByName('Shop and stop signs'))
    const slices = await construction.evaluate((read) => read())
    await construction.dispose()
    assert.ok(slices.bus > 1 && slices.roads > 1, 'Bus and road construction must each span multiple frames')
    assert.equal(
      await page.evaluate(() => window.landscape.root.findByName('Luxembourg City')?.enabled),
      false,
    )
    await drive(field)
    await waitForCity()
    assert.equal(await text('clock'), time(field.ticks))
    assert.equal(await text('nextStop'), 'Boulangerie')
    assert.ok(await page.locator('#cityLoad').isHidden())
    assert.ok(await page.locator('#results').isHidden())
    assert.equal(await stored(old), null)
    assert.deepEqual(await lightingRequests(), ['/luxembourg.bin.gz', '/saloon.bin.gz'])
    const barkBase = await page.evaluate(() => {
      const row = window.landscape.root.findByName('Corniche branches') as Entity
      const mesh = row.render?.meshInstances[0]?.mesh
      if (!mesh) throw new Error('Missing Corniche bark')
      return mesh.aabb.getMin().y
    })
    for (const [x, y, z, , scale] of planting().shadeTree)
      assert.ok(y + scale * barkBase <= elevation(x, z), 'Corniche bark must reach the pavement')
    await capture('handover')
    await drive(practice)
    await page.waitForFunction(() => window.landscape.root.findByName('Bangkok')?.enabled)
    assert.equal(await text('clock'), time(field.ticks + practice.ticks))
    assert.ok(await page.locator('#results').isHidden())
    assert.equal(await stored(speedrun), null)
    assert.equal(await text('district'), 'Nana')
    await capture('night-handover')
    await keyboard(page, currentNight, true)
    await capture('speedrun-result')
    assert.equal(await text('resultTitle'), 'Speedrun complete')
    assert.match((await text('resultMode')) ?? '', /^Speedrun · Bangkok/)
    await page.locator('#splitSheet summary').click()
    assert.deepEqual(
      await page.locator('#stopTimes time').allTextContents(),
      [...(practice.stops ?? []), ...(currentNight.districts ?? [])].map(time),
    )
    await capture('speedrun-splits')
    await page.locator('#splitSheet summary').click()
    assert.equal(await text('resultTime'), time(speedrun.ticks))
    assert.equal(await text('cutTime'), time(field.ticks))
    assert.equal(await text('finishTime'), time(practice.ticks))
    assert.equal(await text('rideTime'), time(currentNight.ticks))
    assert.equal(await stored(currentNight), null)
    assert.equal(await stored(practice), null)
    assert.equal(await stored(field), null)
    assert.equal(await stored(thirteenth), null)
    assert.equal(key(speedrun), `woot.best.1.${speedrun.rules}.campaign.${speedrun.seed}`)
    assert.deepEqual(JSON.parse((await stored(speedrun)) ?? 'null'), savedSpeedrun)
    assert.equal(await stored(bus), null)
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: (s: string) => {
            window.copied = s
            return Promise.resolve()
          },
        },
      }),
    )
    await click('share')
    await press('m')
    assert.equal(await text('share'), 'Result copied')
    assert.equal(await text('firstLabel'), 'Wheat harvest')
    assert.equal(await text('secondLabel'), 'Line 10')
    await press('m')
    assert.equal(
      await page.evaluate(() => window.copied),
      "woot's game · Speedrun · " +
        time(speedrun.ticks) +
        '\nWheat harvest ' +
        time(field.ticks) +
        ' · Line 10 ' +
        time(practice.ticks) +
        ' · Bangkok ' +
        time(currentNight.ticks) +
        ' · Close passes ' +
        currentNight.passes,
    )
    await click('home')
    await click('practice')
    await click('ride')
    await waitForCity()
    await advance(20 * hz)
    await capture('ride')
    await advance(3 * hz)
    assert.equal((await pose()).mirrors.length, 3)
    await page.mouse.click(600, 450)
    await page.waitForFunction(() => document.pointerLockElement)
    await page.mouse.move(710, 450)
    await page.mouse.down()
    await page.mouse.up()
    await advance(7 * hz)
    assert.equal((await pose()).mirrors.length, 3)
    await press('x')
    await frame()
    assert.equal((await pose()).mirrors.length, 0)
    await advance(59 * hz)
    await capture('ride-saloon')
    await advance(bus.ticks - 89 * hz)
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.equal(await stored(bus), null)
    await click('home')
    await click('practice')
    await click('bus')
    await waitForCity()
    await capture('line')
    await checkFreeLook(page)
    await press('v')
    await capture('fresh-photo')
    assert.ok(await page.locator('#photo').isVisible())
    const eye = () =>
      page.evaluate(() => window.landscape.root.findByName('Player')?.getPosition().toString())
    const beforePan = await eye()
    await click('zoomIn')
    await page.mouse.move(820, 460)
    await page.mouse.down()
    await page.mouse.move(653, 511)
    await page.mouse.up()
    await capture('kerb-photo')
    assert.equal(await eye(), beforePan)
    await advance(320)
    assert.equal(await text('clock'), time(0))
    const [png] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), click('savePhoto')])
    const bytesPNG = await readFile(await png.path())
    assert.equal(png.suggestedFilename(), 'Luxembourg-317-0.png')
    assert.equal(bytesPNG.readUInt32BE(16), 1920)
    assert.equal(bytesPNG.readUInt32BE(20), 1080)
    assert.ok(bytesPNG.length > 150000)
    await press('Escape')
    assert.ok(await page.locator('#playing').isVisible())
    assert.equal(await text('clock'), time(0))
    assert.match((await text('tip')) ?? '', /W · Pull away/)
    await drive({ ...bakeryDrive, ticks: 934 })
    assert.equal(await text('nextStop'), 'Boulangerie')
    assert.equal(await text('speed'), '6')
    assert.match((await text('tip')) ?? '', /E · Kneel/)
    await press('e')
    await advance(15)
    assert.equal((await pose()).door, 0)
    assert.ok(Number(await text('speed')) > 0)
    await advance(145 + lowerTime)
    const wide = await pose()
    assert.equal(await text('speed'), '0')
    assert.ok(Math.abs(wide.door) > 89 && Math.abs(wide.rearDoor) > 89)
    await capture('wide-stop')
    await press('Escape')
    await click('restart')
    await press('c')
    await capture('line-cab')
    await page.keyboard.down('Shift')
    await frame()
    await capture('line-mirror')
    const kerbView = await page.evaluate(
      () => (window.landscape.root.findByName('Player') as Entity).camera?.fov,
    )
    assert.equal(kerbView, 23)
    await page.keyboard.up('Shift')
    await drive(bakeryDrive)
    await frame()
    const start = await pose()
    assert.deepEqual(start.mirrors.sort(), [160, 160, 288])
    await press('q')
    await advance(73)
    const half = await pose()
    assert.ok(start.front - half.front > 0.035 && start.front - half.front < 0.046)
    await press('Escape')
    const frozen = await text('clock')
    await advance(220)
    assert.equal(await text('clock'), frozen)
    await click('resume')
    await press('e')
    await advance(72)
    const low = await pose()
    assert.ok(Math.abs(start.front - low.front - 0.08) < 0.002)
    assert.ok(Math.abs(start.rear - low.rear - 0.08) < 0.002)
    assert.equal(start.tyre, low.tyre)
    assert.equal(start.wheel, low.wheel)
    assert.ok(Math.abs(low.eye - start.eye) > 0.008)
    for (const roll of low.angles) assert.ok(roll < -1.7 && roll > -1.9)
    await press('f')
    await press('e')
    await advance(96)
    assert.ok(Math.abs((await pose()).door) > 89)
    await capture('line-open')
    await press('c')
    await advance(1)
    assert.equal((await pose()).mirrors.length, 0)
    await capture('line-high')
    await press('c')
    await advance(72)
    await capture('line-kerb')
    await press('c')
    await advance(33)
    await capture('line-saloon')
    // Keep the doorway geometry and the camera fixed to isolate the admitted light.
    const portal = await page.evaluate(() => {
      const app = window.landscape
      const coach = app.root.findByName('Fleet 317') as Entity
      const surfaces = coach.findComponents('render') as RenderComponent[]
      const panel = surfaces
        .flatMap((c) => c.meshInstances)
        .find((item) => item.material?.name === '317 enamel')
      const setting = panel?.material?.getParameter('doorOpening')
      const canvas = document.querySelector('canvas')
      if (!setting || !('data' in setting) || !(setting.data instanceof Float32Array) || !canvas)
        throw new Error('Missing door lighting')
      const doors = setting.data
      const actual = doors.slice()
      const picture = () => {
        app.render()
        return canvas.toDataURL()
      }
      const open = picture()
      doors.fill(0)
      const dark = picture()
      doors.set(actual)
      return { admitted: actual.some((t) => t > 0), changes: dark !== open, restored: picture() === open }
    })
    assert.deepEqual(portal, { admitted: true, changes: true, restored: true })
    await press('c')
    await advance(467)
    assert.equal(await text('nextStop'), 'Ville Haute')
    await press('r')
    await advance(10)
    await press('Escape')
    await click('restart')
    await capture('line-restart')
    const memory = await retryMemory(page)
    for (let i = 0; i < 6; i++) {
      await drive(bakeryDrive)
      await press('q')
      await advance(150)
      await press('Escape')
      await click('restart')
      await frame()
      assert.equal(await text('clock'), time(0))
    }
    assert.deepEqual((await retryMemory(page)).scene, memory.scene)
    async function pad(buttons: number) {
      await page.evaluate((bits) => {
        const controller = {
          connected: true,
          mapping: 'standard',
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, (_, index) => {
            const pressed = !!(bits & (1 << index))
            return { pressed, value: Number(pressed) }
          }),
        }
        Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [controller] })
        window.landscape.fire('update', 0)
      }, buttons)
    }
    await drive(bakeryDrive)
    await pad(0)
    await pad(4 | 1)
    await advance(241)
    assert.ok(Math.abs((await pose()).door) > 89)
    await pad(0)
    await pad(2048)
    await frame()
    assert.equal((await pose()).mirrors.length, 3)
    await pad(0)
    await pad(1)
    await advance(516)
    await pad(0)
    assert.equal(await text('nextStop'), 'Ville Haute')
    await pad(128)
    await advance(66)
    assert.equal(await text('gearbox'), 'D')
    await pad(0)
    await press('Escape')
    await click('restart')
    await drive(practice)
    assert.equal(await text('resultTime'), time(practice.ticks))
    assert.deepEqual(JSON.parse((await stored(practice)) ?? 'null'), practice)
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), { k: key(bus), r: bus })
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), { k: key(old), r: old })
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), {
      k: recordKey('bus', recording.seed, 2),
      r: recording,
    })
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), {
      k: key(seventh),
      r: { ...seventh, mode: 'campaign' },
    })
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), {
      k: key(firstTwo),
      r: firstTwo,
    })
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), {
      k: key(earlier),
      r: earlier,
    })
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), {
      k: key(fifth),
      r: { ...fifth, mode: 'campaign' },
    })
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), {
      k: key(sixth),
      r: { ...sixth, mode: 'campaign' },
    })
    await page.evaluate(({ k, r }) => localStorage.setItem(k, JSON.stringify(r)), {
      k: key(thirteenth),
      r: { ...thirteenth, mode: 'campaign' },
    })
    await page.reload()
    await page.locator('#home').waitFor()
    const checker = page.waitForEvent('worker', { timeout: 5000 })
    await click('records')
    assert.match((await checker).url(), /record-worker/)
    await page.locator('#records[aria-busy=false]').waitFor()
    await capture('line-records')
    assert.equal(await text('speedrunBest'), time(speedrun.ticks))
    assert.equal(await text('legacyBest'), time(old.ticks))
    assert.equal(await text('busBest'), time(practice.ticks))
    await click('watchBus')
    await waitForCity()
    await advance(practice.ticks)
    assert.equal(await text('resultTime'), time(practice.ticks))
    await click('home')
    await click('records')
    await click('watchBus3')
    await waitForCity()
    const checkedTick = await checkPanelDepth(page, 'city')
    assert.equal(await text('clock'), time(checkedTick))
    await advance(bus.ticks - checkedTick)
    assert.equal(await text('resultTime'), time(bus.ticks))
    await click('home')
    await click('records')
    await click('watchBus2')
    await waitForCity()
    await advance(recording.ticks)
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.equal(await text('resultTime'), time(recording.ticks))
    await click('home')
    await click('records')
    await click('watchLegacy')
    await advance(old.ticks)
    assert.equal(await text('resultTime'), time(old.ticks))
    await click('home')
    await click('records')
    await click('watchSpeedrun3')
    await advance(old.ticks)
    await waitForCity()
    await advance(bus.ticks)
    assert.equal(await text('resultTime'), time(firstTwo.ticks))
    assert.equal(await text('resultTitle'), 'Replay complete')
    await click('home')
    await click('records')
    await click('watchSpeedrun4')
    await advance(old.ticks)
    await waitForCity()
    await advance(bus.ticks)
    await page.waitForFunction(() => window.landscape.root.findByName('Bangkok')?.enabled)
    await advance(oldNight.ticks)
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.equal(await text('resultTime'), time(earlier.ticks))
    assert.deepEqual(JSON.parse((await stored(earlier)) ?? 'null'), earlier)
    assert.deepEqual(JSON.parse((await stored(speedrun)) ?? 'null'), savedSpeedrun)
    await click('home')
    await click('records')
    await click('watchSpeedrun5')
    await advance(old.ticks)
    await waitForCity()
    await advance(bus.ticks)
    await page.waitForFunction(() => window.landscape.root.findByName('Bangkok')?.enabled)
    await advance(forward.ticks)
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.equal(await text('resultTime'), time(fifth.ticks))
    assert.deepEqual(JSON.parse((await stored(fifth)) ?? 'null'), { ...fifth, mode: 'campaign' })
    await click('home')
    await click('records')
    await click('watchSpeedrun6')
    await page.evaluate((dt) => window.landscape.fire('update', dt), sixth.ticks / hz)
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.equal(await text('resultTime'), time(sixth.ticks))
    assert.deepEqual(JSON.parse((await stored(sixth)) ?? 'null'), { ...sixth, mode: 'campaign' })
    await click('home')
    await click('records')
    await click('watchSpeedrun7')
    await page.evaluate((dt) => window.landscape.fire('update', dt), seventh.ticks / hz)
    assert.equal(await text('resultTime'), time(seventh.ticks))
    await click('home')
    await click('records')
    await click('watchSpeedrun13')
    await page.evaluate((dt) => window.landscape.fire('update', dt), thirteenth.ticks / hz)
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.equal(await text('resultTime'), time(thirteenth.ticks))
    assert.deepEqual(JSON.parse((await stored(thirteenth)) ?? 'null'), { ...thirteenth, mode: 'campaign' })
    await click('home')
    await click('records')
    await click('watchSpeedrun')
    await page.waitForFunction(() => !!window.landscape.root.findByName('Shop and stop signs'))
    await advance(field.ticks)
    await waitForCity()
    await press('q')
    await advance(20 * hz)
    await capture('replay-bend')
    await advance(practice.ticks - 20 * hz)
    await page.waitForFunction(() => window.landscape.root.findByName('Bangkok')?.enabled)
    await advance(currentNight.ticks)
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.equal(await text('resultTime'), time(speedrun.ticks))
    assert.deepEqual(JSON.parse((await stored(speedrun)) ?? 'null'), savedSpeedrun)
    await click('home')
    const client = await page.context().newCDPSession(page)
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('#locale').click()
    await click('practice')
    await click('bus')
    await waitForCity()
    await capture('line-portrait')
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'lb')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    const touch = async (name: string) => {
      const box = await page.locator(`[data-control="${name}"]`).boundingBox()
      if (!box) throw new Error(`Missing touch control ${name}`)
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
      })
      await advance(16)
      if (name === 'glance') assert.equal((await pose()).mirrors.length, 3)
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await touch('glance')
    await drive(bakeryDrive)
    await touch('pipe')
    await touch('header')
    await advance(223)
    assert.ok(Math.abs((await pose()).door) > 89)
    await page.setViewportSize({ width: 844, height: 390 })
    await capture('line-landscape')
    await touch('header')
    await advance(543)
    assert.equal(await text('nextStop'), 'Ville Haute')
    await client.detach()
    await page.evaluate(() => window.landscape.destroy())
    console.log(
      'Keyboard speedrun, Bangkok handover, Line 10, panel depth, earlier runs through v13, Q/E interlocks, three mirrors, five views, gamepad, touch and teardown checked.',
      { speedrun: time(speedrun.ticks), line: time(practice.ticks), memory, drop: start.front - low.front },
    )
  },
  undefined,
  true,
)
