import assert from 'node:assert/strict'
import type { Entity, WebgpuGraphicsDevice } from 'playcanvas'
import previous from '../src/bangkok/night-v4.json'
import forward from '../src/bangkok/night-v5.json'
import { recordKey, time } from '../src/records.ts'
import { nightRules } from '../src/simulation/bangkok.ts'
import { command } from '../src/simulation/commands.ts'
import { hz } from '../src/simulation/harvest.ts'
import { maxTicks, readReplay } from '../src/simulation/replay.ts'
import { night, safeLanding } from './bangkok-route.ts'
import recovery from './fixtures/bangkok-recovery-v6.json'
import weave from './fixtures/bangkok-return-v14.json'
import { keyboard } from './keyboard.ts'
import { inspect, retryMemory, sceneReady } from './preview.ts'
import { checkFreeLook, checkPanelDepth } from './visibility.ts'

function crossingQuality() {
  const app = window.landscape
  const device = app.graphicsDevice as WebgpuGraphicsDevice
  const scene = [...device.targets].find((t) => t.colorBuffer?.name === 'SceneColor')
  const storefront = [...device.textures].find((t) => t.name === 'West frontage')
  // Engine VRAM misses native allocations from rebuilding the same mip bindings each frame.
  const mips = device.mipmapRenderer
  const generate = mips.generate
  const create = GPUDevice.prototype.createBindGroup
  let chains = 0,
    groups = 0
  mips.generate = function (texture, layer, filter) {
    if (layer === undefined) return generate.call(this, texture, layer, filter)
    chains++
    GPUDevice.prototype.createBindGroup = function (descriptor) {
      groups++
      return create.call(this, descriptor)
    }
    try {
      generate.call(this, texture, layer, filter)
    } finally {
      GPUDevice.prototype.createBindGroup = create
    }
  }
  try {
    app.render()
  } finally {
    mips.generate = generate
  }
  if (chains < 3 || groups) throw new Error(`${chains} warm mip chains created ${groups} bind groups`)
  let close = 0,
    total = 0
  const rows = app.root.findByName('Bangkok')?.children ?? []
  for (const row of rows) {
    if (!/^Traffic · \w+( · (close|distant))?$/.test(row.name)) continue
    const count = (row as Entity).render?.meshInstances[0]?.instancingCount ?? 0
    if (row.name.endsWith(' · close')) close += count
    total += count
  }
  const taxi = app.root.findByName('Traffic · taxi') as Entity
  return {
    close,
    total,
    simple: taxi.render?.meshInstances[0]?.material?.getDefine('LOW_LIGHTING'),
    storefront: storefront?.width,
    samples: (scene ?? device.backBuffer)?.samples,
    pixels: device.width * device.height,
  }
}

const key = recordKey(night.mode, night.seed)
await inspect(
  async (page) => {
    const click = (action: string) => page.locator(`[data-do="${action}"]:visible`).click({ timeout: 4000 })
    const press = (key: string) => page.keyboard.press(key)
    const text = (id: string) => page.locator(`#${id}`).textContent()
    const stored = () => page.evaluate((k) => localStorage.getItem(k), key)
    const frame = () =>
      page.evaluate(() => new Promise<void>((resolve) => window.landscape.once('frameend', () => resolve())))
    // Round up across floating point boundaries such as (16134 / 120) * 120 = 16133.999999999998.
    const drive = (ticks: number) =>
      page.evaluate((t) => window.landscape.fire('update', t), (ticks + 1e-6) / hz)
    const wait = () => sceneReady(page)
    async function capture(name: string) {
      await frame()
      if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/${name}.png` })
    }
    async function pose() {
      await frame()
      return page.evaluate(() => {
        const app = window.landscape
        const root = app.root.findByName('Bangkok') as Entity | null
        if (!root) throw new Error('Bike scenery missing')
        const node = (name: string) => root.findByName(name) as Entity
        function bottom(name: string) {
          const tyre = node(name),
            mesh = tyre.render?.meshInstances[0]?.mesh
          if (!mesh) throw new Error('Missing tyre')
          const positions: number[] = []
          mesh.getPositions(positions)
          const m = tyre.getWorldTransform().data
          let min = Infinity
          for (let i = 0; i < positions.length; i += 3) {
            const x = positions[i] ?? 0,
              y = positions[i + 1] ?? 0,
              z = positions[i + 2] ?? 0
            min = Math.min(min, (m[1] ?? 0) * x + (m[5] ?? 0) * y + (m[9] ?? 0) * z + (m[13] ?? 0))
          }
          return min
        }
        return {
          front: bottom('Front tyre'),
          rear: bottom('Rear tyre'),
          x: node('Motorcycle').getPosition().x,
          s: -node('Motorcycle').getPosition().z,
          head: node('Head').enabled,
          reflection: node('Rainwater reflection').camera?.renderTarget?.width,
          spray: node('Tyre spray').enabled,
          traffic: node('Traffic · taxi').render?.meshInstances[0]?.instancingCount,
          footprint: app.stats.vramTotalBytes,
          draws: app.stats.drawCallCount,
          entities: root.findComponents('render').length,
        }
      })
    }
    const lazy = () =>
      page.evaluate(
        () =>
          performance
            .getEntriesByType('resource')
            .filter((r) => /bangkok-.*\.(?:glb|webp|bin)\b|ducatij\.glb/.test(r.name)).length,
      )
    assert.equal(await lazy(), 0)
    await click('practice')
    await click('bangkok')
    await wait()
    await capture('ready')
    await checkFreeLook(page)
    assert.equal(await lazy(), 22)
    const fleet = await page.evaluate(() => {
      const root = window.landscape.root
      const entries = []
      for (const type of ['scooter', 'taxi', 'compact', 'pickup', 'van']) {
        for (const detail of [' · close', '']) {
          const visual = root.findByName(`Traffic · ${type}${detail}`) as Entity
          const part = visual.render?.meshInstances[0],
            mesh = part?.mesh
          const data = part?.getParameter('spindles')
          const axes = data && 'data' in data ? data.data : null
          if (!mesh || !(axes instanceof Float32Array)) throw new Error('Missing close traffic')
          const points: number[] = [],
            colors: number[] = [],
            indices: number[] = []
          mesh.getPositions(points)
          mesh.getColors(colors)
          mesh.getIndices(indices)
          const radius = axes[0] ?? 0
          let peak = 0
          for (let i = 3; i < colors.length; i += 4) peak = Math.max(peak, colors[i] ?? 0)
          const scale = peak > 255 ? 257 : peak > 1 ? 1 : 1 / 255
          const band = (i: number) => Math.round((colors[i * 4 + 3] ?? -1) / scale) >> 5
          let wheels = 0,
            min = Infinity,
            max = 0
          for (let i = 0; i < points.length / 3; i++) {
            const group = band(i)
            if (group !== 1 && group !== 2) continue
            const station = axes[group] ?? 0
            if ((group === 1) !== station < 0) throw new Error('Axles switched')
            const y = points[i * 3 + 1] ?? 0,
              z = points[i * 3 + 2] ?? 0
            const radial = Math.hypot(y - radius, z - station)
            if (radial > radius + 0.001)
              throw new Error(`${type} rotating part outside tyre on group ${group}`)
            wheels |= group
            min = Math.min(min, y)
            max = Math.max(max, radial)
          }
          for (let j = 0; j < indices.length; j += 3) {
            const group = band(indices[j] ?? 0)
            if (group !== band(indices[j + 1] ?? 0) || group !== band(indices[j + 2] ?? 0))
              throw new Error(`${type} axle tears at ${j / 3}`)
          }
          const tolerance = 0.001
          if (wheels !== 3 || Math.abs(min) > tolerance || Math.abs(max - radius) > tolerance)
            throw new Error(`Bad contact on ${type}${detail}. Lowest y ${min}, radius ${max}`)
          entries.push([type + detail, points.length / 3, indices.length / 3, min])
        }
      }
      return entries
    })
    assert.equal(fleet.length, 10)
    const initial = await pose()
    assert.ok(Math.abs(initial.rear) < 0.001 && Math.abs(initial.front) < 0.001)
    assert.ok((initial.traffic ?? 0) > 0 && (initial.reflection ?? 0) >= 840)
    await press('q')
    await press('r')
    await drive(hz)
    assert.equal(await text('clock'), time(0))
    await page.keyboard.down('w')
    await page.keyboard.down('e')
    await drive(180)
    const raised = await pose()
    assert.ok(raised.front > 0.45 && raised.front < 0.6 && Math.abs(raised.rear) < 0.001 && raised.spray)
    await capture('wheelie')
    await press('v')
    await drive(2 * hz)
    await page.mouse.wheel(0, -100)
    assert.ok(await page.locator('#photo').isVisible())
    const download = page.waitForEvent('download')
    await click('savePhoto')
    assert.match((await download).suggestedFilename(), /^Bangkok-404-180\.png$/)
    await press('Escape')
    await page.keyboard.up('w')
    await page.keyboard.up('e')
    assert.equal(await text('clock'), time(180))
    await drive(150)
    assert.ok(Math.abs((await pose()).front) < 0.003)
    await press('c')
    await capture('helmet')
    assert.equal((await pose()).head, false)
    for (const name of ['overhead', 'tracking', 'chase']) {
      await press('c')
      await capture(name)
    }
    await press('Escape')
    await click('restart')
    await page.keyboard.down('w')
    await drive(520)
    await page.keyboard.down('d')
    await drive(341)
    await page.keyboard.up('d')
    await drive(339)
    const wrongWay = await pose()
    assert.ok(wrongWay.x > 3)
    assert.ok(Math.abs(wrongWay.front) < 0.001 && Math.abs(wrongWay.rear) < 0.001)
    await capture('oncoming')
    await drive(400)
    assert.ok((await pose()).x < 0)
    await page.keyboard.up('w')
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await page.locator('#pause').waitFor()
    await drive(hz)
    await click('resume')
    assert.equal(await text('clock'), time(1600))
    await press('Escape')
    await click('restart')
    await keyboard(page, weave, true)
    const returned = await pose()
    assert.equal(await text('clock'), time(weave.ticks))
    assert.ok(returned.x < -1.65 && Math.abs(returned.s - 528.395) < 0.015)
    await press('Escape')
    await click('restart')
    const straight = command(1, 0)
    await keyboard(
      page,
      {
        ticks: 1180,
        commands: [0, straight, 520, command(1, 1), 720, straight],
      },
      true,
    )
    const stuck = await pose()
    assert.ok(Math.abs(stuck.x) < 0.2 && Math.abs(stuck.s - 179.238) < 0.01)
    assert.equal(await text('tip'), 'Hold S to back up')
    await page.keyboard.down('s')
    await page.keyboard.down('a')
    await drive(600)
    const backed = await pose()
    assert.ok(backed.x < -3.4 && backed.s < stuck.s - 6)
    assert.equal(await text('gearbox'), 'R')
    assert.equal(await text('speed'), '6')
    assert.match((await text('tip')) ?? '', /guess hos bak/)
    await capture('backing-up')
    await page.keyboard.up('a')
    await page.keyboard.up('s')
    await page.keyboard.down('w')
    await drive(520)
    await page.keyboard.up('w')
    assert.ok((await pose()).s > 220)
    assert.equal(await text('clock'), time(2300))
    await press('Escape')
    await click('restart')
    const warm = await pose()
    const memory = await retryMemory(page)
    for (let i = 0; i < 6; i++) {
      await page.keyboard.down('w')
      await drive(250)
      await page.keyboard.up('w')
      await press('Escape')
      await click('restart')
      const retry = await pose()
      assert.equal(retry.entities, warm.entities)
      assert.deepEqual((await retryMemory(page)).scene, memory.scene)
      assert.equal(await text('clock'), time(0))
    }
    // Continue the new out-and-back trace on throttle through the finish. The
    // renderer and railway comparisons below still use the archived recordings.
    await keyboard(page, weave, true)
    await page.keyboard.down('w')
    await drive(maxTicks - weave.ticks)
    await page.keyboard.up('w')
    const current = readReplay(JSON.parse((await stored()) ?? 'null'))
    assert.equal(current.rules, nightRules)
    assert.deepEqual(current.commands, weave.commands)
    await capture('night-result')
    assert.equal(await text('resultTime'), time(current.ticks))
    await press('m')
    assert.equal(await text('firstLabel'), 'Top speed')
    assert.equal(await text('secondLabel'), 'Wheelie')
    await press('m')
    await pad(0)
    await pad(4096)
    assert.ok(await page.locator('#splitSheet summary:focus').isVisible())
    await pad(0)
    await pad(1)
    assert.ok(await page.locator('#stopTimes').isVisible())
    assert.deepEqual(await page.locator('#stopTimes time').allTextContents(), current.districts?.map(time))
    await click('home')
    const brakeTick = 13230,
      crossingTick = 16134
    const seventhKey = recordKey(night.mode, night.seed, night.rules)
    await page.evaluate(({ key, replay }) => localStorage.setItem(key, JSON.stringify(replay)), {
      key: seventhKey,
      replay: safeLanding,
    })
    const oldKey = recordKey('bangkok', previous.seed, 4)
    const sixthKey = recordKey('bangkok', recovery.seed, recovery.rules)
    await page.evaluate(({ key, replay }) => localStorage.setItem(key, JSON.stringify(replay)), {
      key: sixthKey,
      replay: recovery,
    })
    await page.evaluate(({ key, replay }) => localStorage.setItem(key, JSON.stringify(replay)), {
      key: recordKey('bangkok', forward.seed, 5),
      replay: forward,
    })
    await page.evaluate(({ key, replay }) => localStorage.setItem(key, JSON.stringify(replay)), {
      key: oldKey,
      replay: previous,
    })
    await page.reload()
    await page.locator('#home').waitFor()
    await click('records')
    await page.locator('#records[aria-busy=false]').waitFor()
    assert.equal(await text('bangkokBest'), time(current.ticks))
    await click('watchBangkok7')
    await wait()
    await drive(crossingTick)
    assert.equal(await text('clock'), time(crossingTick))
    const clear = await pose()
    assert.ok(Math.abs(clear.x + 8.65) < 0.001 && Math.abs(clear.s - 1335.998) < 0.001)
    await drive(safeLanding.ticks - crossingTick)
    assert.equal(await text('resultTime'), time(safeLanding.ticks))
    await click('home')
    await page.evaluate(({ key, replay }) => localStorage.setItem(key, JSON.stringify(replay)), {
      key: seventhKey,
      replay: night,
    })
    await click('records')
    await click('watchBangkok6')
    await wait()
    await drive(brakeTick)
    await drive(crossingTick - brakeTick)
    assert.equal(await text('clock'), time(crossingTick))
    const oldLanding = await pose()
    assert.ok(Math.abs(oldLanding.x + 6.9) < 0.001 && Math.abs(oldLanding.s - 1341.998) < 0.001)
    await drive(recovery.ticks - crossingTick)
    assert.equal(await text('resultTime'), time(recovery.ticks))
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), sixthKey), JSON.stringify(recovery))
    await click('home')
    await click('records')
    await click('watchBangkok5')
    await wait()
    await drive(forward.ticks)
    assert.equal(await text('resultTime'), time(forward.ticks))
    assert.equal(await text('resultTitle'), 'Replay complete')
    await click('home')
    await click('records')
    await click('watchBangkok4')
    await wait()
    await drive(previous.ticks)
    assert.equal(await text('resultTime'), time(previous.ticks))
    assert.equal(await text('resultTitle'), 'Replay complete')
    assert.deepEqual(JSON.parse((await stored()) ?? 'null'), current)
    await click('home')
    await click('records')
    await click('watchBangkok')
    await wait()
    await drive(current.ticks)
    assert.equal(await text('resultTime'), time(current.ticks))
    assert.equal(await text('resultTitle'), 'Replay complete')
    await click('home')
    await click('records')
    await click('watchBangkok7')
    await wait()
    await drive(24 * hz)
    assert.equal((await pose()).head, false)
    await page.mouse.click(600, 450)
    await page.waitForFunction(() => document.pointerLockElement)
    await page.mouse.move(710, 450)
    await page.mouse.down()
    await page.mouse.up()
    await drive(7 * hz)
    assert.equal((await pose()).head, false)
    await press('x')
    await drive(5 * hz)
    await capture('crossing')
    assert.match((await text('tip')) ?? '', /gates/)
    for (let i = 0; i < 4; i++) await press('c')
    await press('Escape')
    await click('settings')
    const traffic = async () => {
      await frame()
      return page.evaluate(crossingQuality)
    }
    const high = await traffic()
    assert.ok(high.total > 0 && high.close > 0 && high.samples === 4 && !high.simple)
    assert.equal(high.storefront, 672)
    await click('quality')
    const medium = await traffic()
    assert.equal(medium.samples, 4)
    assert.equal(medium.simple, false)
    assert.equal(medium.storefront, 672)
    assert.equal(medium.total, high.total)
    await click('quality')
    const low = await traffic()
    assert.equal(low.samples, 1)
    assert.equal(low.simple, true)
    assert.equal(low.storefront, 384)
    assert.ok(low.pixels <= 737_280)
    assert.ok(low.close < high.close)
    assert.equal(low.total, high.total)
    await click('quality')
    assert.deepEqual(await traffic(), high)
    await click('back')
    await click('resume')
    assert.equal(await text('clock'), time(36 * hz))
    await drive(night.ticks - 36 * hz)
    assert.equal(await text('resultTitle'), 'Replay complete')
    await click('home')
    await click('practice')
    await click('nightDemo')
    await wait()
    const checkedTick = await checkPanelDepth(page, 'bangkok')
    assert.equal(await text('clock'), time(checkedTick))
    await drive(night.ticks - checkedTick)
    assert.equal(await text('resultTime'), time(night.ticks))
    assert.deepEqual(JSON.parse((await stored()) ?? 'null'), current)
    await click('retry')
    async function pad(bits: number) {
      await page.evaluate((bits) => {
        const pad = {
          connected: true,
          mapping: 'standard',
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, (_, i) => ({
            pressed: !!(bits & (1 << i)),
            value: Number(!!(bits & (1 << i))),
          })),
        }
        Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
        window.landscape.fire('update', 0)
      }, bits)
    }
    await pad(0)
    await pad(129)
    await drive(174)
    assert.ok((await pose()).front > 0.45)
    await pad(64)
    await drive(300)
    assert.equal(await text('gearbox'), 'R')
    const reverse = (await pose()).s
    await drive(hz)
    assert.ok((await pose()).s < reverse - 1.6)
    await pad(0)
    await press('Escape')
    await click('settings')
    await click('quality')
    await click('quality')
    assert.equal(await text('quality'), 'Low')
    await click('back')
    await click('home')
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await page.setViewportSize({ width: 390, height: 844 })
    await click('language')
    await click('practice')
    await click('bangkok')
    await wait()
    await capture('portrait')
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'lb')
    assert.ok(((await pose()).reflection ?? 0) < 170)
    await page.setViewportSize({ width: 320, height: 568 })
    await frame()
    const route = page.locator('.night-job')
    const labelSize = await route
      .locator('.route-name')
      .evaluate((label) => parseFloat(getComputedStyle(label).fontSize))
    const panel = await route.boundingBox()
    const tools = await page.locator('#playing .tools').boundingBox()
    assert.ok(labelSize >= 11)
    assert.ok(panel && tools && panel.x + panel.width < tools.x)
    await page.setViewportSize({ width: 844, height: 390 })
    await capture('landscape')
    const points = []
    for (const name of ['drive', 'header']) {
      const rect = await page.locator(`[data-control=${name}]`).boundingBox()
      if (!rect) throw new Error(`No touch target ${name}`)
      points.push({ id: points.length + 1, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
    }
    await drive(168)
    assert.ok((await pose()).front > 0.45)
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await capture('touch')
    const rect = await page.locator('[data-control=reverse]').boundingBox()
    if (!rect) throw new Error('Missing reverse control')
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }],
    })
    await drive(300)
    assert.equal(await text('gearbox'), 'R')
    const backing = (await pose()).s
    await drive(hz)
    assert.ok((await pose()).s < backing - 1.6)
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    await page.evaluate(() => window.landscape.destroy())
    await press('Escape')
    assert.ok(await page.locator('#playing').isVisible())
    console.log(
      'Bangkok keyboard, replay, panel depth, gamepad, touch, lazy loading, photo, six restarts and teardown passed.',
      { initial, raised, wrongWay, fleet },
    )
  },
  undefined,
  true,
)
