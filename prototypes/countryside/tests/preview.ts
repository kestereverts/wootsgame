import type { Application } from 'playcanvas'
import { chromium, type Page } from 'playwright-core'
import { preview } from 'vite'

declare global {
  interface Window {
    landscape: Application
  }
}

export async function inspect(run: (page: Page) => Promise<void>) {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  try {
    const url = server.resolvedUrls?.local[0]
    if (!url) throw new Error('No preview URL')
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (e) => {
        if (e.type() === 'error') errors.push(e.text())
      })
      await page.addInitScript(() => {
        const apps = new Map()
        Reflect.set(globalThis, Symbol.for('playcanvas.inspector'), {
          playcanvasApps: apps,
          register(app: Application, info: unknown) {
            apps.set(app, info)
            window.landscape = app
          },
          unregister(app: Application) {
            apps.delete(app)
          },
        })
      })
      await page.goto(url)
      await page.locator('main').waitFor({ timeout: 10000 })
      await run(page)
      if (errors.length) throw new Error(errors.join('\n'))
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
}
