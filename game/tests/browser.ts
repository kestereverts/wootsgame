import assert from 'node:assert/strict'
import type { Entity, RenderComponent, Texture } from 'playcanvas'
import { recordKey, time } from '../src/records.ts'
import { Brake, Header, Pipe, steering, throttle } from '../src/simulation/commands.ts'
import { trailerZ } from '../src/simulation/field.ts'
import { harvestRules, hz } from '../src/simulation/harvest.ts'
import { fieldHeight } from '../src/simulation/relief.ts'
import { keyboard } from './keyboard.ts'
import { checkPreparation } from './preparation.ts'
import { browserTimeout, inspect, retryMemory, sceneReady } from './preview.ts'
import { fieldRun } from './route.ts'
import { checkFreeLook } from './visibility.ts'

declare global {
  interface Window {
    peak: () => number
    copied: string
  }
}
await inspect(checkPreparation, (page) => page.setViewportSize({ width: 960, height: 540 }))

const run = fieldRun(true, harvestRules)
const legacy = fieldRun(true)
const key = recordKey(run.mode, run.seed)
await inspect(async (page) => {
  await page.evaluate(() => {
    const createGain = AudioContext.prototype.createGain
    AudioContext.prototype.createGain = function () {
      const node = createGain.call(this)
      const analyser = this.createAnalyser()
      node.connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      window.peak = () => {
        analyser.getFloatTimeDomainData(samples)
        let peak = 0
        for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
        return peak
      }
      AudioContext.prototype.createGain = createGain
      return node
    }
  })
  const click = (action: string) => page.locator(`[data-do="${action}"]:visible`).click({ timeout: 3000 })
  const press = (name: string) => page.keyboard.press(name)
  const frame = () =>
    page.evaluate(() => new Promise<void>((resolve) => window.landscape.once('frameend', () => resolve())))
  async function capture(name: string) {
    await frame()
    if (process.env.CAPTURES)
      await page.screenshot({ path: `${process.env.CAPTURES}/${name}.jpg`, quality: 94 })
  }
  async function impressions() {
    return page.evaluate(() => {
      const soil = window.landscape.root.findByName('Sage hills') as Entity | null
      const uniform = soil?.render?.meshInstances[0]?.material?.getParameter('tracks')
      if (!uniform || !('data' in uniform)) throw new Error('Missing tyre imprint map')
      const map = uniform.data as Texture
      const bytes = map.lock()
      if (!(bytes instanceof Uint8Array)) throw new Error('Expected single channel imprint texture')
      let touched = 0,
        checksum = 2166136261
      for (const byte of bytes) {
        if (byte > 0) touched++
        checksum = Math.imul(checksum ^ byte, 16777619)
      }
      map.unlock()
      return { touched, checksum }
    })
  }
  async function advance(ticks: number) {
    await page.evaluate(
      ({ count, rate }) => {
        const app = window.landscape
        for (let i = 0; i < count; i += 12) app.fire('update', Math.min(12, count - i) / rate)
      },
      { count: ticks, rate: hz },
    )
  }
  assert.equal(await page.title(), "woot's game")
  const startButton = page.locator('[data-do="speedrun"]')
  assert.equal(await startButton.textContent(), 'Start speedrun')
  await capture('home')
  await click('language')
  assert.equal(await page.locator('html').getAttribute('lang'), 'lb')
  assert.equal(await startButton.textContent(), 'Speedrun starten')
  await page.waitForFunction(() => window.peak?.() > 0.001)
  await click('sound')
  await page.waitForFunction(() => window.peak() < 0.0001)
  await click('sound')
  await page.waitForFunction(() => window.peak() > 0.001)
  await click('settings')
  await capture('settings')
  for (const pixels of [1_800_000, 737_280, 2_700_000]) {
    await click('quality')
    await frame()
    const area = await page.evaluate(
      () => window.landscape.graphicsDevice.width * window.landscape.graphicsDevice.height,
    )
    assert.ok(area <= pixels + 2000 && area >= Math.min(pixels, 1920 * 1080) - 4000)
  }
  await click('music')
  await page.reload()
  await page.locator('#home').waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'lb')
  await click('controls')
  await capture('controls-lb')
  await press('Escape')
  await click('language')
  assert.equal(await page.locator('#home nav button').count(), 5)
  assert.equal(
    await page.evaluate(
      () => performance.getEntriesByType('resource').filter((e) => e.name.includes('practice-')).length,
    ),
    0,
  )
  await click('practice')
  await capture('practice')
  const selected = () => page.evaluate(() => document.activeElement?.getAttribute('data-do'))
  assert.equal(await selected(), 'harvest')
  await press('ArrowRight')
  assert.equal(await selected(), 'bus')
  await press('ArrowDown')
  assert.equal(await selected(), 'ride')
  await press('ArrowRight')
  assert.equal(await selected(), 'bangkok')
  await press('ArrowLeft')
  assert.equal(await selected(), 'bus')
  await press('Escape')
  assert.equal(await selected(), 'practice')
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  assert.equal(await selected(), 'harvest')
  await click('harvest')
  await sceneReady(page, 'Gutland')
  await capture('ready')
  assert.equal(await page.locator('#playing [data-do=camera] kbd').textContent(), 'C')
  const direction = () => page.evaluate(() => window.landscape.root.findByName('Player')?.forward.z ?? 0)
  assert.equal((await impressions()).touched, 0)
  await page.mouse.move(380, 490)
  await page.mouse.down()
  await page.mouse.move(1340, 490, { steps: 10 })
  await capture('front')
  assert.ok((await direction()) > 0.96)
  await page.mouse.up()
  await frame()
  assert.ok((await direction()) > 0.96)
  await press('x')
  await frame()
  assert.ok((await direction()) < -0.9)
  await checkFreeLook(page)
  const bounds = await page.evaluate(() => {
    const { root } = window.landscape
    const names = ['Header', 'FrontLeft', 'RearRight', 'Trailer', 'Tractor', 'Pipe', 'Driver']
    for (let i = 1; i <= 3; i++) names.push(`Tractor axle ${i}`, `Trailer axle ${i}`)
    return names.map((name) => {
      const item = root.findByName(name) as Entity | null
      if (!item) throw new Error(name)
      const part = item.findComponent('render') as RenderComponent
      const low = [Infinity, Infinity, Infinity],
        high = [-Infinity, -Infinity, -Infinity]
      const v = item.getPosition().clone()
      for (const mi of part.meshInstances) {
        const pos: number[] = []
        if (!mi.mesh) throw new Error(name)
        mi.mesh.getPositions(pos)
        const transform = mi.node.getWorldTransform()
        for (let i = 0; i < pos.length; i += 3) {
          v.set(pos[i] ?? 0, pos[i + 1] ?? 0, pos[i + 2] ?? 0)
          transform.transformPoint(v, v)
          low[0] = Math.min(v.x, low[0] ?? Infinity)
          low[1] = Math.min(v.y, low[1] ?? Infinity)
          low[2] = Math.min(v.z, low[2] ?? Infinity)
          high[0] = Math.max(v.x, high[0] ?? -Infinity)
          high[1] = Math.max(v.y, high[1] ?? -Infinity)
          high[2] = Math.max(v.z, high[2] ?? -Infinity)
        }
      }
      return { name, low, high }
    })
  })
  console.log('World bounds', JSON.stringify(bounds))
  for (const { name, low, high } of bounds) {
    if (name === 'Header') assert.ok(Math.abs((high[0] ?? 0) - (low[0] ?? 0) - 10.13) < 0.01)
    if (['FrontLeft', 'RearRight'].includes(name) || name.includes(' axle '))
      assert.ok(Math.abs(low[1] ?? Infinity) < 0.01)
  }
  await press('c')
  await capture('cab-ready')
  await page.evaluate(() => {
    const app = window.landscape
    const rear = app.scene.layers.getLayerByName('Rear views')
    const detail = app.scene.layers.getLayerByName('Main camera details')
    if (!rear || !detail) throw new Error('Missing harvest layers')
    const part = (name: string) => {
      const item = app.root.findByName(name) as Entity | null
      if (!item) throw new Error(name)
      return item
    }
    for (const name of ['Left mirror', 'Right mirror']) {
      const camera = part(name).camera
      if (!camera?.enabled || !camera.layers.includes(rear.id) || camera.layers.includes(detail.id))
        throw new Error('Wrong mirror scene')
      if (camera.renderTarget?.width !== 256 || camera.renderTarget.height !== 160)
        throw new Error('Unexpected mirror dimensions')
    }
    if (part('Player').camera?.layers.includes(rear.id)) throw new Error('Mirror proxies visible to player')
    for (const name of [
      'Sage hills',
      'Rail coach bolts',
      'Poplars trunks',
      'Wheat canopy',
      'Pollen',
      'Grain monitor',
    ]) {
      const layers = part(name).render?.layers
      if (layers?.length !== 1 || layers[0] !== detail.id) throw new Error(`Redrawing ${name} in mirrors`)
    }
    const parameter = (name: string, key: string) => {
      const param = part(name).render?.meshInstances[0]?.material?.getParameter(key)
      if (!param || !('data' in param)) throw new Error(`Missing ${name} ${key}`)
      return param.data
    }
    const clouds = parameter('Sage hills', 'cloudLight')
    for (const name of ['Chaff', 'Wheat canopy', 'Engine panels']) {
      if (clouds !== parameter(name, 'cloudLight')) throw new Error(`Different sun exposure on ${name}`)
    }
    const crop = parameter('Sage hills', 'cropMap')
    for (const name of ['Reflected wheat', 'Wheat canopy', 'Engine panels']) {
      if (crop !== parameter(name, 'cropMap')) throw new Error(`Stale crop mask on ${name}`)
    }
    if (parameter('Reflected meadow', 'tracks') !== parameter('Sage hills', 'tracks'))
      throw new Error('Mirror tracks diverged')
  })
  const crop = { x: 480, y: 475, width: 610, height: 104 }
  const before = await page.screenshot({ clip: crop })
  await page.waitForTimeout(360)
  assert.ok(
    !before.equals(await page.screenshot({ clip: crop })),
    'Wind should move wheat while the machine is stationary',
  )
  assert.equal(await page.locator('#clock').textContent(), time(0))
  await press('e')
  await page.keyboard.down('w')
  await page.waitForFunction(
    () => Number.parseInt(document.getElementById('percent')?.textContent ?? '0', 10) > 0,
  )
  await capture('cab')
  const residue = await page.evaluate(() => {
    function dust(name: string) {
      const body = window.landscape.root.findByName(name) as Entity
      const value = body.render?.meshInstances[0]?.material?.getParameter('harvestDust')
      if (!value || !('data' in value) || typeof value.data !== 'number') throw new Error(name)
      return value.data
    }
    return { combine: dust('Engine panels'), truck: dust('Trailer') }
  })
  assert.ok(residue.combine > 0 && residue.truck === 0)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.locator('#pause').waitFor()
  const frozen = await page.locator('#clock').textContent()
  await frame()
  await frame()
  assert.equal(await page.locator('#clock').textContent(), frozen)
  await page.keyboard.up('w')
  await click('resume')
  await page.waitForFunction(() => document.getElementById('speed')?.textContent === '0')
  await press('c')
  await capture('high')
  await press('r')
  await press('Escape')
  await click('restart')
  assert.equal(await page.locator('#clock').textContent(), time(0))
  assert.equal(await page.locator('#percent').textContent(), '0%')
  await press('Escape')
  await click('home')
  await page.evaluate(() => {
    window.landscape.timeScale = 0
  })
  await click('practice')
  await click('harvest')
  await sceneReady(page, 'Gutland')
  async function body() {
    await frame()
    return page.evaluate(() => {
      const root = window.landscape.root
      const chassis = root.findByName('Sprung chassis')
      if (!chassis) throw new Error('No chassis')
      const a = chassis.getLocalEulerAngles()
      const contacts = ['FrontLeft', 'FrontRight', 'RearLeft', 'RearRight'].map((name) => {
        const item = root.findByName(name)
        if (!item) throw new Error(name)
        const p = item.getPosition()
        return { x: p.x, y: p.y, z: p.z, radius: name.startsWith('Front') ? 1.043 : 0.838 }
      })
      return { pitch: a.x, roll: a.z, contacts }
    })
  }
  await page.keyboard.down('w')
  await advance(60)
  const accelerating = await body()
  await page.keyboard.up('w')
  await page.keyboard.down('Space')
  await advance(24)
  const braking = await body()
  await page.keyboard.up('Space')
  await advance(360)
  const settled = await body()
  await page.keyboard.down('w')
  await page.keyboard.down('d')
  // The curved rail stops this full-lock turn at tick 810. Measure roll before contact.
  await advance(300)
  const turning = await body()
  await page.keyboard.up('w')
  await page.keyboard.up('d')
  assert.ok(accelerating.pitch > 0.8 && braking.pitch < -0.9 && Math.abs(settled.pitch) < 0.05)
  assert.ok(turning.roll > 1.75)
  for (const sample of [accelerating, braking, settled, turning])
    for (const w of sample.contacts) assert.ok(Math.abs(w.y - w.radius - fieldHeight(w.x, w.z)) < 0.001)
  console.log(
    'Chassis degrees at ticks 60, 84, 444 and 744',
    accelerating.pitch,
    braking.pitch,
    settled.pitch,
    turning.roll,
  )
  await capture('suspension')
  assert.ok((await impressions()).touched > 0)
  await press('Escape')
  await click('home')
  await click('practice')
  await click('harvest')
  await sceneReady(page, 'Gutland')
  await page.keyboard.press('e')
  await page.keyboard.down('w')
  await advance(2 * hz)
  await page.keyboard.down('f')
  await advance(hz)
  await capture('nitros')
  const firing = () => page.evaluate(() => window.landscape.root.findByName('NITROS exhaust')?.enabled)
  assert.equal(await firing(), true)
  await page.keyboard.up('f')
  await advance(hz)
  assert.equal(await firing(), false)
  assert.equal(await page.locator('#nitrosTime').textContent(), '6.0 s')
  await page.keyboard.down('f')
  await advance(hz / 2)
  assert.equal(await firing(), true)
  await page.keyboard.up('f')
  await page.keyboard.up('w')
  await advance(1)
  assert.equal(await page.locator('#nitrosTime').textContent(), '5.5 s')
  await press('Escape')
  await click('restart')
  const data = run.commands
  const down = new Set<string>()
  for (let i = 0; i < data.length; i += 2) {
    const command = data[i + 1] ?? 0
    const next = new Set<string>()
    if (throttle(command) > 0) next.add('w')
    if (steering(command) < 0) next.add('a')
    if (steering(command) > 0) next.add('d')
    if (command & Brake) next.add('Space')
    for (const k of down)
      if (!next.has(k)) {
        await page.keyboard.up(k)
        down.delete(k)
      }
    for (const k of next)
      if (!down.has(k)) {
        await page.keyboard.down(k)
        down.add(k)
      }
    if (command & Header) await press('e')
    if (command & Pipe) await press('q')
    const duration = (data[i + 2] ?? run.ticks) - (data[i] ?? 0)
    if (i === 2) {
      await advance(1200)
      await capture('chase')
      await advance(duration - 1200)
    } else if (i === 4) {
      await advance(280)
      await capture('turn')
      await advance(duration - 280)
    } else if (i === data.length - 2) {
      await capture('approach')
      const truck = await page.evaluate(() => {
        const root = window.landscape.root
        return {
          z: root.findByName('Grain truck')?.getPosition().z,
          pouring: root.findByName('Pouring grain')?.enabled,
        }
      })
      assert.equal(truck.z, trailerZ)
      assert.equal(truck.pouring, false)
      await advance(240)
      await capture('unloading')
      assert.equal(
        await page.evaluate(() => window.landscape.root.findByName('Pouring grain')?.enabled),
        true,
      )
      await advance(duration - 240)
    } else await advance(duration)
  }
  for (const k of down) await page.keyboard.up(k)
  await capture('results')
  const imprints = await impressions()
  console.log('Tyre marks at finish', imprints)
  assert.ok(imprints.touched > 0)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: (value: string) => {
          window.copied = value
          return Promise.resolve()
        },
      },
    })
  })
  const share = page.locator('[data-do=share]')
  assert.equal(await share.textContent(), 'Copy result')
  await click('share')
  assert.equal(await share.textContent(), 'Result copied')
  assert.equal(
    await page.evaluate(() => window.copied),
    `woot's game · Practice · Wheat harvest · ${time(run.ticks)}\n95% harvested · ${time(run.targetTick)}`,
  )
  assert.equal(await page.locator('#resultTime').textContent(), time(run.ticks))
  const stored = await page.evaluate((k) => localStorage.getItem(k), key)
  assert.deepEqual(JSON.parse(stored ?? 'null'), run)
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), recordKey('speedrun', run.seed)), null)
  await page.reload()
  await page.locator('#home').waitFor()
  await page.evaluate(() => {
    window.landscape.timeScale = 0
  })
  await click('records')
  await page.locator('#records[aria-busy=false]').waitFor()
  await capture('records')
  assert.equal(await page.locator('#practiceBest').textContent(), time(run.ticks))
  await click('watchPractice')
  await press('q')
  await advance(run.ticks)
  assert.equal(await page.locator('#resultTitle').textContent(), 'Replay complete')
  assert.deepEqual(await impressions(), imprints)
  assert.equal(await page.locator('#resultTime').textContent(), time(run.ticks))
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), stored)
  await click('retry')
  await frame()
  assert.equal((await impressions()).touched, 0)
  const start = await retryMemory(page)
  for (let i = 0; i < 6; i++) {
    await press('e')
    await advance(150)
    await press('Escape')
    await click('restart')
    await frame()
  }
  const end = await retryMemory(page)
  console.log('Tracked bytes for six retries', start, end)
  assert.deepEqual(end.scene, start.scene)
  await page.keyboard.down('ArrowDown')
  await advance(12)
  await press('Escape')
  await page.keyboard.down('ArrowDown')
  await page.keyboard.up('ArrowDown')
  assert.equal(await selected(), 'resume')
  await press('Enter')
  assert.equal(await page.locator('#clock').textContent(), time(12))
  await press('Escape')
  await press('ArrowDown')
  assert.equal(await selected(), 'restart')
  await click('home')
  await press('Enter')
  await page.locator('#playing').waitFor({ timeout: browserTimeout(30000) })
  const pad = async (buttons: number, turn = 0) =>
    page.evaluate(
      ({ buttons, turn }) => {
        const gamepad = {
          connected: true,
          mapping: 'standard',
          axes: [turn, 0],
          buttons: Array.from({ length: 17 }, (_, index) => {
            const pressed = Boolean(buttons & (1 << index))
            return { value: pressed ? 1 : 0, pressed }
          }),
        }
        Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [gamepad] })
        window.landscape.fire('update', 0)
      },
      { buttons, turn },
    )
  await pad(0)
  await pad(1 | 128, 0.25)
  assert.equal(await page.locator('#playing [data-do=camera] kbd').textContent(), 'Y')
  await advance(120)
  assert.equal(await page.locator('#header').textContent(), 'Down')
  assert.equal(await page.locator('#gearbox').textContent(), 'D')
  await pad(32 | 128)
  await advance(hz / 2)
  assert.equal(await firing(), true)
  await pad(128)
  await advance(hz / 2)
  assert.equal(await firing(), false)
  assert.equal(await page.locator('#nitrosTime').textContent(), '6.5 s')
  await pad(512 | 128)
  await page.locator('#pause').waitFor()
  await pad(128)
  await click('restart')
  await advance(120)
  assert.equal(await page.locator('#clock').textContent(), time(0))
  await pad(0)
  await pad(128)
  await advance(120)
  assert.equal(await page.locator('#gearbox').textContent(), 'D')
  const beforeBlur = await page.locator('#clock').textContent()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => false })
  })
  await advance(12)
  await pad(0)
  await pad(1)
  await advance(120)
  assert.ok(await page.locator('#pause').isVisible())
  assert.equal(await page.locator('#clock').textContent(), beforeBlur)
  await page.evaluate(() => Reflect.deleteProperty(document, 'hasFocus'))
  await pad(1)
  assert.ok(await page.locator('#pause').isVisible())
  await pad(0)
  await pad(1)
  assert.ok(await page.locator('#playing').isVisible())
  assert.equal(await page.locator('#clock').textContent(), beforeBlur)
  await pad(0)
  await press('Escape')
  await click('home')
  const client = await page.context().newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('phone')
  await click('records')
  await click('watchPractice')
  await advance(3 * hz)
  assert.ok(await page.locator('#watching').isVisible())
  assert.ok(await page.locator('#touch').isHidden())
  await page.setViewportSize({ width: 844, height: 390 })
  await capture('phone-replay')
  assert.ok(await page.locator('#touch').isHidden())
  await click('pause')
  await click('home')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('speedrun')
  await page.locator('#playing').waitFor({ timeout: browserTimeout(30000) })
  await capture('phone-hud')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  async function touch(...names: string[]) {
    const touchPoints = []
    for (const name of names) {
      const rect = await page.locator(`[data-control="${name}"]`).boundingBox()
      if (!rect) throw new Error(`Missing touch control ${name}`)
      touchPoints.push({
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
        id: touchPoints.length + 1,
      })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    await advance(120)
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await touch('header')
  await touch('drive')
  assert.equal(await page.locator('#header').textContent(), 'Down')
  assert.equal(await page.locator('#gearbox').textContent(), 'D')
  await page.setViewportSize({ width: 844, height: 390 })
  await capture('phone-landscape')
  await advance(240)
  assert.equal(await page.locator('#speed').textContent(), '0')
  await touch('drive', 'nitros')
  assert.equal(await page.locator('#nitrosTime').textContent(), '6.0 s')
  await advance(240)
  assert.equal(await firing(), false)
  assert.equal(await page.locator('#nitrosTime').textContent(), '6.0 s')
  assert.equal(await page.locator('#speed').textContent(), '0')
  await client.detach()
  await page.evaluate(() => window.landscape.destroy())
  await press('Escape')
  assert.ok(await page.locator('#playing').isVisible())
  console.log(
    'Speedrun, practice, five keyboard passes, record, replay, cameras, settings and teardown passed.',
  )
})

await inspect(
  async (page) => {
    const click = (action: string) => page.locator(`[data-do="${action}"]:visible`).click({ timeout: 3000 })
    const stored = () => page.evaluate((k) => localStorage.getItem(k), key)
    const publish = (key: string, value: string) =>
      page.evaluate(
        ({ key, value }) => {
          const other = window.open()
          if (!other) throw new Error('Second tab blocked')
          other.localStorage.setItem(key, value)
          other.close()
        },
        { key, value },
      )
    await page.evaluate(() => {
      Object.defineProperty(window, 'Worker', { value: undefined, configurable: true })
    })
    await click('records')
    assert.equal(await page.locator('#practiceBest').textContent(), 'No time yet')
    await publish(recordKey('speedrun', run.seed, 1), JSON.stringify({ ...legacy, mode: 'campaign' }))
    await page.locator('[data-do=watchLegacy]').waitFor({ timeout: 3000 })
    assert.equal(await page.locator('#legacyBest').textContent(), time(legacy.ticks))
    await publish(recordKey('practice', run.seed, 1), JSON.stringify({ ...legacy, mode: 'practice' }))
    await click('watchPractice1')
    await page.evaluate((dt) => window.landscape.fire('update', dt), legacy.ticks / hz)
    assert.equal(await page.locator('#resultTime').textContent(), time(legacy.ticks))
    await click('home')
    await publish(key, JSON.stringify(run))
    await click('practice')
    await click('harvest')
    await sceneReady(page, 'Gutland')
    await keyboard(page, { ticks: hz, commands: [0, Brake] })
    await keyboard(page, run)
    assert.equal(await page.locator('#resultTime').textContent(), time(run.ticks + hz))
    assert.equal(
      await page.locator('#comparison').textContent(),
      `Best time · ${time(run.ticks)} (+00:01.000)`,
    )
    assert.deepEqual(JSON.parse((await stored()) ?? 'null'), run)
    await click('home')
    await click('records')
    assert.equal(await page.locator('#practiceBest').textContent(), time(run.ticks))
    await click('back')
    await page.evaluate((k) => {
      localStorage.removeItem(k)
      Storage.prototype.setItem = () => {
        throw new DOMException('No storage space', 'QuotaExceededError')
      }
    }, key)
    await click('practice')
    await click('harvest')
    await sceneReady(page, 'Gutland')
    await keyboard(page, run)
    assert.match((await page.locator('#notice').textContent()) ?? '', /only in memory/)
    assert.equal(await stored(), null)
    await click('home')
    await click('records')
    assert.equal(await page.locator('#practiceBest').textContent(), time(run.ticks))
    await click('watchPractice')
    await page.evaluate((dt) => window.landscape.fire('update', dt), run.ticks / hz)
    assert.equal(await page.locator('#resultTitle').textContent(), 'Replay complete')
    assert.equal(await page.locator('#resultTime').textContent(), time(run.ticks))
    assert.equal(await stored(), null)
    console.log('Keyboard without gamepad access, cross-tab bests and session-only replay passed.')
  },
  async (page) => {
    await page.route('**/', async (route) => {
      const response = await route.fetch()
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'permissions-policy': 'gamepad=()' },
      })
    })
  },
  true,
)
