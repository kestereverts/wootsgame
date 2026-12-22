import assert from 'node:assert/strict'
import type { AppBase } from 'playcanvas'
import { chromium, firefox, type Page } from 'playwright-core'
import { preview } from 'vite'
// matrix.ts reads this one-line JSON adapter record from every suite's log.
import { evidenceTag } from './shaders/matrix-evidence.ts'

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
/**
 * From navigation to the first drawn frame. Windows hardware gets 30 s: Firefox 162 on the
 * UHD 770 took 10.6 s to start the production build. Frame and interaction tests keep their own limits.
 */
export const startupTimeout = software ? 120000 : process.platform === 'win32' ? 30000 : 10000

/** The adapter that did the work, as the page reports it. Firefox leaves the strings empty. */
export interface AdapterInfo {
  vendor: string
  architecture: string
  description: string
  /** null when the browser does not disclose it. */
  fallback: boolean | null
}
export interface AdapterEvidence extends AdapterInfo {
  /** Playwright's browser type (chromium or firefox) and its version. */
  browser: string
  version: string
}
/** matrix.ts sets this on Windows so its memory sampler sees each suite's device alive. */
export const evidenceHoldMs = Math.max(0, Number(process.env.WEBGPU_EVIDENCE_HOLD_MS) || 0)
/** One hold per renderer is enough for the sampler; a suite can open many browsers. */
const held = new Set<string>()
let launched = { browser: 'none', version: '' }

/**
 * Print the adapter evidence line. With WEBGPU_SOFTWARE=1 or WEBGPU_HARDWARE=1 the adapter must
 * also report the matching fallback status; an undisclosed status fails a hardware run.
 */
export function reportAdapter(adapter: AdapterInfo): AdapterEvidence {
  const evidence = { ...launched, ...adapter }
  console.log(`${evidenceTag} ${JSON.stringify(evidence)}`)
  if (software || process.env.WEBGPU_HARDWARE === '1')
    assert.equal(
      evidence.fallback,
      software,
      `${software ? 'Software' : 'Hardware'} run, but the adapter reports fallback ${evidence.fallback}`,
    )
  return evidence
}

export async function speedrunReady(page: Page) {
  await page
    .locator('#playing:not([hidden]), #preparation[data-state=error]:not([hidden])')
    .waitFor({ timeout: 120000 })
  if (await page.locator('#preparation').isVisible())
    throw new Error((await page.locator('#prepareError').textContent()) || 'Preparation failed')
  assert.ok(await page.locator('#cityLoad').isHidden())
  assert.equal(await page.locator('#clock').textContent(), '00:00.000')
  const ready = await page.evaluate(() => {
    const { root, graphicsDevice } = window.landscape
    return {
      field: root.findByName('Gutland')?.enabled,
      city: root.findByName('Luxembourg City')?.enabled,
      night: root.findByName('Bangkok')?.enabled,
      warming: Array.from(graphicsDevice.textures).some((t) => t.name === 'Pipeline warm-up'),
    }
  })
  assert.deepEqual(ready, { field: true, city: false, night: false, warming: false })
}

/** Windows hardware gets a minute: Firefox on the UHD 770 prepares all three jobs in about 36 s. */
export async function sceneReady(page: Page, name = 'Bangkok') {
  await page.waitForFunction(
    (root) => window.landscape.root.findByName(root)?.enabled && document.getElementById('cityLoad')?.hidden,
    name,
    { timeout: browserTimeout(process.platform === 'win32' ? 60000 : 15000) },
  )
}

export async function withBrowser(
  run: (page: Page, url: string) => Promise<void>,
  webgl2: 'forbid' | 'unavailable' | 'allow' = 'forbid',
) {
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
    launched = { browser: browser.browserType().name(), version: browser.version() }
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
      await page.addInitScript((mode) => {
        for (const canvas of [HTMLCanvasElement, globalThis.OffscreenCanvas]) {
          if (!canvas) continue
          const prototype = canvas.prototype
          prototype.getContext = new Proxy(prototype.getContext, {
            apply(target, self: HTMLCanvasElement | OffscreenCanvas, args: [string, ...unknown[]]) {
              if (args[0] === 'webgl2' && mode === 'unavailable') return null
              if (args[0].includes('webgl') && !(mode === 'allow' && args[0] === 'webgl2')) {
                console.error('Unexpected WebGL context', args[0])
                return null
              }
              return Reflect.apply(target, self, args)
            },
          })
        }
      }, webgl2)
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
  renderer: 'webgpu' | 'webgl2' = 'webgpu',
) {
  async function visit(page: Page, url: string) {
    if (renderer === 'webgpu' && process.env.WEBGPU_CORE === '1') {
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
    await page.goto(renderer === 'webgl2' ? `${url}?renderer=webgl2` : url, {
      timeout: browserTimeout(30000),
    })
    await page
      .waitForFunction(
        () =>
          (window.landscape?.stats.drawCallCount > 0 && !document.querySelector('main')?.hidden) ||
          document.getElementById('reload')?.hidden === false,
        undefined,
        { timeout: startupTimeout },
      )
      .catch((error: unknown) => {
        if (errors.length) throw new Error(errors.join('\n'))
        throw error
      })
    if (await page.locator('#reload').isVisible())
      throw new Error([await page.locator('#loadingText').textContent(), ...errors].join('\n'))
    assert.equal(await page.evaluate(() => window.landscape.graphicsDevice.deviceType), renderer)
    // The adapter PlayCanvas actually created its device from.
    if (renderer === 'webgpu')
      reportAdapter(
        await page.evaluate(() => {
          // Private in the PlayCanvas types; set by WebgpuGraphicsDevice.initFromGpuDevice.
          const adapter: unknown = Reflect.get(window.landscape.graphicsDevice, 'gpuAdapter')
          if (!(adapter instanceof GPUAdapter)) throw new Error('PlayCanvas exposes no WebGPU adapter')
          const info = adapter.info
          return {
            vendor: info.vendor,
            architecture: info.architecture,
            description: info.description,
            fallback: typeof info.isFallbackAdapter === 'boolean' ? info.isFallbackAdapter : null,
          }
        }),
      )
    else {
      const card = await page.evaluate(() => {
        const gl = window.landscape.graphicsDevice.canvas.getContext('webgl2')
        const info = gl?.getExtension('WEBGL_debug_renderer_info')
        return String(gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
      })
      reportAdapter({
        vendor: card,
        architecture: 'webgl2',
        description: '',
        fallback: /swiftshader|llvmpipe|basic render/i.test(card),
      })
    }
    if (evidenceHoldMs && !held.has(renderer)) {
      await page.waitForTimeout(evidenceHoldMs)
      held.add(renderer)
    }
    await run(page)
    if (errors.length) throw new Error(errors.join('\n'))
  }
  await withBrowser(visit, renderer === 'webgl2' ? 'allow' : 'forbid')
}

/** A landscape phone, as far as the page can tell. Settings start on the touch default. */
export async function emulatePhone(page: Page) {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.addInitScript(() => {
    const match = window.matchMedia.bind(window)
    window.matchMedia = (query) => match(query.replace('(pointer: coarse)', 'all'))
  })
}
