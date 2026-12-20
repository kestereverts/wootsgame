import assert from 'node:assert/strict'
import type { AppBase, RenderComponent } from 'playcanvas'
import { text } from '../src/text.ts'
import { browserTimeout, inspect, sceneReady, software, withBrowser } from './preview.ts'

declare global {
  interface Window {
    gpu: GPUDevice
    loseDevice: (delay?: boolean) => void
    releaseDevice: () => void
  }
}

function simulateResets() {
  const request = GPUAdapter.prototype.requestDevice
  let replacement: Promise<void> | undefined
  GPUAdapter.prototype.requestDevice = async function (options) {
    if (replacement) {
      await replacement
      replacement = undefined
    }
    const device = await request.call(this, options)
    window.gpu = device
    // A deliberate destroy reports "destroyed", which the engine correctly
    // ignores. Supply a recoverable reason while releasing the real device.
    const simulated = new Promise<Pick<GPUDeviceLostInfo, 'reason' | 'message'>>((resolve) => {
      window.loseDevice = (delay = false) => {
        if (delay)
          replacement = new Promise((resume) => {
            window.releaseDevice = resume
          })
        resolve({ reason: 'unknown', message: 'Simulated device reset' })
        device.destroy()
      }
    })
    Object.defineProperty(device, 'lost', { value: Promise.race([simulated, device.lost]) })
    return device
  }
}

async function textures(names: readonly string[]) {
  const app = window.landscape
  await new Promise<void>((resolve) => app.once('frameend', () => resolve()))
  async function read(name: string) {
    const map = Array.from(app.graphicsDevice.textures).find((texture) => texture.name === name)
    if (!map || map.width <= 2 || map.height <= 2) throw new Error(`Missing ${name}`)
    const data = await map.read(0, 0, map.width, map.height, { immediate: true })
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    if (!bytes.some((v) => v !== bytes[0])) throw new Error(`Blank ${name}`)
    return bytes
  }
  const initial = new Map<string, Uint8Array>()
  for (const name of names) initial.set(name, await read(name))
  return async () => {
    for (const [name, before] of initial) {
      const after = await read(name)
      if (before.length !== after.length || before.some((v, i) => v !== after[i]))
        throw new Error(`Changed after device recovery: ${name}`)
    }
  }
}

async function visorMotion(limit: number) {
  const app = window.landscape
  const canvas = document.querySelector('canvas')
  const water: unknown = app.graphicsDevice.scope.resolve('visorWater').getValue()
  if (!canvas || !(water instanceof Float32Array)) throw new Error('Missing helmet view')
  const sample = document.createElement('canvas')
  sample.width = 960
  sample.height = 540
  const { width, height } = sample
  const pixels = sample.getContext('2d', { willReadFrequently: true })
  if (!pixels) throw new Error('No readback')
  const original = water.slice()
  const capture = (clock: number, strength: number) =>
    new Promise<Uint8ClampedArray>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('No helmet frame')), limit)
      app.once('prerender', () => water.set([clock, 0, 0, strength]))
      app.once('frameend', () => {
        clearTimeout(timeout)
        pixels.drawImage(canvas, 0, 0, width, height)
        resolve(pixels.getImageData(0, 0, width, height).data)
      })
    })
  const dry = await capture(0, 0)
  const first = await capture(0, 1)
  const next = await capture(0.1, 1)
  water.set(original)
  // Correlate drop highlights with the next frame above and below them.
  const highlight = (frame: Uint8ClampedArray, i: number) => Math.max(0, (frame[i] ?? 0) - (dry[i] ?? 0))
  const row = 4 * width
  let down = 0
  for (let i = 6 * row; i < dry.length - 6 * row; i += 4) {
    const weight = highlight(first, i)
    if (!weight) continue
    for (let y = row; y <= 6 * row; y += row)
      down += weight * (highlight(next, i + y) - highlight(next, i - y))
  }
  return down
}

await inspect(
  async (page) => {
    const street = '**/luxembourg.bin.gz'
    await page.route(
      street,
      async (route) => {
        await page.evaluate(() => {
          window.landscape.autoRender = true
          window.loseDevice(true)
        })
        await page.waitForFunction(() => window.landscape.graphicsDevice.contextLost)
        await route.fallback()
      },
      { times: 1 },
    )
    for (const [action, root, names] of [
      ['harvest', 'Gutland', ['Harvested area', 'Tyre imprints']],
      ['bus', 'Luxembourg City', ['Enseignes']],
      [
        'bangkok',
        'Bangkok',
        ['Soi signs', 'Tyre contact history', 'Displaced rain', 'Bangkok light volume', 'Tyre wave slopes'],
      ],
    ] as const) {
      if (software)
        await page.evaluate(() => {
          window.landscape.autoRender = false
        })
      await page.locator('[data-do=practice]').click()
      const received = action === 'bus' ? page.waitForResponse(street) : undefined
      if (action === 'bangkok') {
        await page.evaluate(() => {
          // Finish a pending compilation on the old device after its replacement is ready.
          const gpu = window.gpu
          const compile = gpu.createComputePipelineAsync.bind(gpu)
          gpu.createComputePipelineAsync = async (descriptor) => {
            const pipeline = await compile(descriptor)
            const app = window.landscape
            app.autoRender = true
            const restored = new Promise<void>((resolve) =>
              app.graphicsDevice.once('devicerestored', () => resolve()),
            )
            window.loseDevice()
            await restored
            return pipeline
          }
        })
      }
      await page.locator(`[data-do=${action}]`).click()
      if (received) {
        await (await received).finished()
        await page.evaluate(() => window.releaseDevice())
      }
      if (received || action === 'bangkok') {
        await page.locator('#pause').waitFor({ timeout: browserTimeout(10000) })
        await page.locator('[data-do=resume]').click()
      }
      await sceneReady(page, root)
      await page.keyboard.press('c')
      if (action === 'harvest') await page.keyboard.press('e')
      await page.keyboard.down('w')
      await page.evaluate(() => {
        window.landscape.autoRender = true
        window.landscape.fire('update', 2)
      })
      await page.waitForFunction(() => document.getElementById('clock')?.textContent === '00:02.000')
      const compare = await page.evaluateHandle(textures, names)
      const previous = await page.evaluateHandle(() => window.gpu)
      await page.evaluate((lateUpload) => {
        const app = window.landscape
        if (lateUpload) {
          const components = app.root.findComponents('render') as RenderComponent[]
          const mesh = components.find((c) => c.meshInstances[0]?.mesh?.indexBuffer[0])?.meshInstances[0]
            ?.mesh
          const indices = mesh?.indexBuffer[0]
          if (!mesh || !indices) throw new Error('Missing indexed geometry')
          // A pending model decode can finish between the loss sweep and the new device.
          app.graphicsDevice.once('devicelost', () => {
            mesh.vertexBuffer.unlock()
            indices.unlock()
          })
        }
        window.loseDevice()
      }, action === 'harvest')
      await page.locator('#pause').waitFor({ timeout: browserTimeout(10000) })
      await page.keyboard.up('w')
      assert.equal(await page.locator('#clock').textContent(), '00:02.000')
      assert.ok(await previous.evaluate((device) => device !== window.gpu))
      await previous.dispose()
      assert.ok(await page.evaluate(() => window.landscape.stats.drawCallCount > 0))
      await compare.evaluate((check) => check())
      await compare.dispose()
      if (action === 'bangkok')
        assert.ok((await page.evaluate(visorMotion, browserTimeout(5000))) > 0, 'Drops should fall at rest')
      if (software)
        await page.evaluate(() => {
          window.landscape.autoRender = false
        })
      await page.locator('[data-do=resume]').click()
      await page.evaluate(() => {
        window.landscape.fire('update', 0.1)
      })
      assert.equal(await page.locator('#clock').textContent(), '00:02.100')
      await page.keyboard.press('Escape')
      await page.locator('[data-do=home]:visible').click()
      console.log('Recovered', action, names)
    }
  },
  async (page) => {
    await page.addInitScript(simulateResets)
    await page.addInitScript(() =>
      localStorage.setItem('woot.settings.1', JSON.stringify({ quality: 'high', sound: false })),
    )
  },
  true,
)

await withBrowser(async (page, url) => {
  const exceptions: string[] = []
  page.on('pageerror', (error) => exceptions.push(error.message))
  await page.addInitScript(simulateResets)
  await page.addInitScript(() => {
    localStorage.setItem('woot.settings.1', JSON.stringify({ language: 'lb', sound: false }))
    if (location.hash === '#canvas') {
      const canvas = HTMLCanvasElement.prototype
      canvas.getContext = new Proxy(canvas.getContext, {
        apply(target, self: HTMLCanvasElement, args: [string, ...unknown[]]) {
          return args[0] === 'webgpu' || args[0] === 'webgl2' ? null : Reflect.apply(target, self, args)
        },
      })
    }
    if (location.hash === '#legacy')
      Object.defineProperty(GPUCanvasContext.prototype, 'getConfiguration', { value: undefined })
    Reflect.set(globalThis, Symbol.for('playcanvas.inspector'), {
      register(app: AppBase) {
        window.landscape = app
        if (location.hash !== '#validation' || sessionStorage.getItem('tried')) return
        sessionStorage.setItem('tried', 'yes')
        app.once('prerender', () => window.gpu.createShaderModule({ code: 'invalid WGSL' }))
      },
    })
  })
  const stopped = async (message: string) => {
    await page.locator('#reload').waitFor({ timeout: browserTimeout(10000) })
    assert.equal(await page.locator('#loadingText').textContent(), message)
    const detail = page.locator('#loadingError')
    assert.ok(await detail.isVisible())
    assert.ok((await detail.textContent())?.trim())
    assert.equal(await detail.evaluate((node) => getComputedStyle(node).userSelect), 'text')
    assert.ok(await page.locator('main').isHidden())
  }
  await page.goto(`${url}?test=canvas#canvas`)
  await stopped(text('lb').webgpu)
  assert.ok(await page.locator('#compatibility').isHidden())
  await page.goto(`${url}?test=validation#validation`)
  await stopped(text('lb').graphicsError)
  assert.equal(await page.locator('#compatibility').textContent(), text('lb').compatibility)
  assert.ok(await page.locator('#compatibility').isVisible())
  await page.locator('#reload').click()
  await page.locator('#home').waitFor()
  await page.evaluate(() => {
    const device = window.landscape.graphicsDevice
    const restore = device.restoreContext.bind(device)
    device.restoreContext = () => {
      window.gpu.createShaderModule({ code: 'invalid WGSL during recovery' })
      restore()
    }
    window.loseDevice()
  })
  await stopped(text('lb').graphicsError)
  await page.locator('#reload').click()
  await page.locator('#home').waitFor()
  await page.evaluate(() => {
    window.landscape.graphicsDevice.restoreContext = () => {
      throw new Error('Simulated resource restoration failure')
    }
    window.loseDevice()
  })
  await stopped(text('lb').graphicsError)
  assert.match(
    (await page.locator('#loadingError').textContent()) ?? '',
    /Simulated resource restoration failure/,
  )
  await page.goto(`${url}?test=legacy#legacy`)
  await page.locator('#home').waitFor()
  await page.evaluate(() => {
    navigator.gpu.requestAdapter = async () => null
    const app = window.landscape
    const destroy = app.destroy.bind(app)
    app.destroy = () => {
      destroy()
      throw new Error('Simulated teardown failure')
    }
    window.loseDevice()
  })
  await stopped(text('lb').graphicsError)
  await page.locator('#reload').click()
  await page.locator('#home').waitFor()
  assert.ok(await page.locator('#loading').isHidden())
  await page.route('**/models/bangkok-street.bin.gz', (route) => route.fulfill({ status: 404 }), { times: 1 })
  await page.locator('[data-do=practice]').click()
  await page.locator('[data-do=bangkok]').click()
  const assetError = page.locator('#cityError')
  await assetError.waitFor()
  assert.match((await assetError.textContent()) ?? '', /bangkok-street\.bin/)
  assert.equal(await assetError.evaluate((node) => getComputedStyle(node).userSelect), 'text')
  assert.deepEqual(exceptions, [])
  console.log(
    'Canvas, startup validation, restore validation and adapter loss stopped safely. Retry reached the menu.',
  )
})
