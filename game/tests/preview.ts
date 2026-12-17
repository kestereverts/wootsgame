import assert from 'node:assert/strict'
import type { AppBase } from 'playcanvas'
import { chromium, firefox, type Page } from 'playwright-core'
import { preview } from 'vite'

declare global {
  interface Window {
    landscape: AppBase
  }
}

function checkMemory(sample: { textures: number; tracked: number }) {
  assert.ok(sample.textures > 0 && sample.textures <= 256 * 1048576, JSON.stringify(sample))
  assert.ok(sample.tracked >= sample.textures && sample.tracked <= 512 * 1048576, JSON.stringify(sample))
}

export async function retryMemory(page: Page) {
  const sample = await page.evaluate(async () => {
    const app = window.landscape
    const context = document.querySelector('canvas')?.getContext('webgpu')
    if (!(context instanceof GPUCanvasContext)) throw new Error('Missing canvas')
    const gpu = context.getConfiguration?.()?.device
    if (!gpu) throw new Error('No WebGPU queue for the restart measurement')
    // PlayCanvas counts reusable upload buffers as uniforms. Let pending maps
    // return them to the free list before comparing the scene across retries.
    const rendering = app.autoRender
    app.autoRender = false
    try {
      await gpu.queue.onSubmittedWorkDone()
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      const { stats, graphicsDevice } = app
      const pool = graphicsDevice.dynamicBuffers
      const staging = pool.stagingBuffers.length * pool.bufferSize
      return {
        tracked: stats.vramTotalBytes,
        textures: stats.vramTextureBytes,
        staging,
        scene: {
          textures: stats.vramTextureBytes,
          vertices: stats.vramVertexBufferBytes,
          indices: stats.vramIndexBufferBytes,
          storage: stats.vramStorageBufferBytes,
          uniforms: stats.vramUniformBufferBytes - staging,
          buffers: graphicsDevice.buffers.size,
          maps: graphicsDevice.textures.size,
        },
      }
    } finally {
      app.autoRender = rendering
    }
  })
  checkMemory(sample)
  assert.ok(sample.staging > 0 && sample.scene.uniforms >= 0, JSON.stringify(sample))
  return sample
}

export async function trackMemory(page: Page) {
  const monitor = await page.evaluateHandle(() => {
    const app = window.landscape
    let textures = 0,
      tracked = 0
    const frames = app.on('frameend', () => {
      textures = Math.max(textures, app.stats.vramTextureBytes)
      tracked = Math.max(tracked, app.stats.vramTotalBytes)
    })
    return () => {
      frames.off()
      return { textures, tracked }
    }
  })
  return async () => {
    const peak = await monitor.evaluate((stop) => stop())
    await monitor.dispose()
    checkMemory(peak)
    return peak
  }
}

export const software = process.env.WEBGPU_SOFTWARE === '1'
export const browserTimeout = (ms: number) => (software ? 120000 : ms)

export async function sceneReady(page: Page, name = 'Bangkok') {
  await page.waitForFunction(
    (root) => window.landscape.root.findByName(root)?.enabled && document.getElementById('cityLoad')?.hidden,
    name,
    { timeout: browserTimeout(15000) },
  )
}

export async function withBrowser(run: (page: Page, url: string) => Promise<void>) {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  try {
    const url = server.resolvedUrls?.local[0]
    if (!url) throw new Error('No preview URL')
    // Stock Firefox exposes no WebGPU adapter when headless, so it runs in a window.
    const browser =
      process.env.WEBGPU_BROWSER === 'firefox'
        ? await firefox.launch({
            channel: 'moz-firefox',
            headless: false,
            ...(process.env.WEBGPU_FIREFOX ? { executablePath: process.env.WEBGPU_FIREFOX } : {}),
          })
        : await chromium.launch({
            ...(process.env.WEBGPU_CHROME
              ? { executablePath: process.env.WEBGPU_CHROME }
              : { channel: 'chrome' }),
            args: software
              ? ['--use-webgpu-adapter=swiftshader', '--enable-unsafe-webgpu']
              : [
                  '--disable-gpu-shader-disk-cache',
                  // Exposes the adapter description for the hardware matrix. Changes no rendering.
                  ...(process.env.WEBGPU_ADAPTER_DETAILS === '1'
                    ? ['--enable-webgpu-developer-features']
                    : []),
                ],
          })
    try {
      const page = await browser.newPage({
        viewport: software ? { width: 480, height: 270 } : { width: 1920, height: 1080 },
      })
      if (software) {
        page.setDefaultTimeout(browserTimeout(30000))
        await page.route('**/*', (route) =>
          new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort(),
        )
      }
      const webgl: string[] = []
      page.on('console', (entry) => {
        if (entry.text().startsWith('Unexpected WebGL')) webgl.push(entry.text())
      })
      await page.addInitScript(() => {
        for (const canvas of [HTMLCanvasElement, globalThis.OffscreenCanvas]) {
          if (!canvas) continue
          const prototype = canvas.prototype
          prototype.getContext = new Proxy(prototype.getContext, {
            apply(target, self: HTMLCanvasElement | OffscreenCanvas, args: [string, ...unknown[]]) {
              if (args[0].includes('webgl')) {
                console.error('Unexpected WebGL context', args[0])
                return null
              }
              return Reflect.apply(target, self, args)
            },
          })
        }
      })
      await run(page, url)
      assert.deepEqual(webgl, [])
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
}

export async function inspect(
  run: (page: Page) => Promise<void>,
  configure?: (page: Page) => Promise<void>,
  freeze = false,
) {
  await withBrowser(async (page, url) => {
    if (process.env.WEBGPU_CORE === '1') {
      await page.addInitScript(() => {
        const request = GPUAdapter.prototype.requestDevice
        GPUAdapter.prototype.requestDevice = function () {
          return request.call(this)
        }
      })
    }
    const errors: string[] = []
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
      if (process.env.VERBOSE) console.log(e.type(), e.text().slice(0, 600))
    })
    await page.addInitScript((paused) => {
      const apps = new Map<AppBase, unknown>()
      Reflect.set(globalThis, Symbol.for('playcanvas.inspector'), {
        playcanvasApps: apps,
        register(app: AppBase, info: unknown) {
          apps.set(app, info)
          if (paused) app.timeScale = 0
          window.landscape = app
        },
        unregister(app: AppBase) {
          apps.delete(app)
        },
      })
    }, freeze)
    await configure?.(page)
    await page.goto(url, { timeout: browserTimeout(30000) })
    await page
      .waitForFunction(
        () =>
          (window.landscape?.stats.drawCallCount > 0 && !document.querySelector('main')?.hidden) ||
          document.getElementById('reload')?.hidden === false,
        undefined,
        { timeout: browserTimeout(10000) },
      )
      .catch((error: unknown) => {
        if (errors.length) throw new Error(errors.join('\n'))
        throw error
      })
    if (await page.locator('#reload').isVisible())
      throw new Error([await page.locator('#loadingText').textContent(), ...errors].join('\n'))
    assert.equal(await page.evaluate(() => window.landscape.graphicsDevice.deviceType), 'webgpu')
    if (software || process.env.WEBGPU_HARDWARE === '1') {
      const adapter = await page.evaluate(() => {
        const context = document.querySelector('canvas')?.getContext('webgpu')
        if (!(context instanceof GPUCanvasContext)) throw new Error('Missing canvas')
        const info = context.getConfiguration?.()?.device.adapterInfo
        return [info?.isFallbackAdapter, info?.architecture]
      })
      assert.equal(adapter[0], software)
      console.log('WebGPU adapter', adapter[1] || 'undisclosed', software ? 'software' : 'hardware')
    }
    await run(page)
    if (errors.length) throw new Error(errors.join('\n'))
  })
}
