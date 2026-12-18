// Find the mesh instances and materials that write non-finite or negative HDR values.
//   bun tests/shaders/trace-invalid.ts <harvest|ride|nightDemo> <seconds> [camera presses] [quality]
// Hides halves of the visible mesh instances until each invalid pixel has a culprit.
import type { MeshInstance } from 'playcanvas'
import { inspect } from '../preview.ts'
import { numericsScript } from './numerics-hooks.ts'

const [action = 'harvest', seconds = '10', presses = '0', quality = 'high'] = process.argv.slice(2)
const roots: Record<string, string> = {
  harvest: 'Gutland',
  ride: 'Luxembourg City',
  nightDemo: 'Bangkok',
  bus: 'Luxembourg City',
}
const root = roots[action]
if (!root) throw new Error(`Unknown job ${action}`)

await inspect(
  async (page) => {
    await page.locator('#home [data-do=practice]').click()
    await page.locator(`[data-do=${action}]`).click()
    await page.waitForFunction(
      (r) => window.landscape.root.findByName(r)?.enabled && document.getElementById('cityLoad')?.hidden,
      root,
      { timeout: 60000 },
    )
    for (let i = 0; i < Number(presses); i++) await page.keyboard.press('c')
    const report = await page.evaluate(
      async ({ seconds, drive }) => {
        const app = window.landscape
        const n = window.shaderNumerics
        if (!n) throw new Error('Missing numerics hooks')
        app.timeScale = 0
        app.autoRender = false
        if (drive) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
        app.fire('update', seconds)
        if (drive) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
        app.fire('update', 0)
        const invalid = async () => {
          app.render()
          const [scene] = await n.scanTargets('^SceneColor$')
          return (scene?.nonFinite ?? 0) + (scene?.negative ?? 0)
        }
        const before = await invalid()
        const [scene] = await n.scanTargets('^SceneColor$')
        const items: MeshInstance[] = []
        for (const component of app.root.findComponents('render'))
          if ('meshInstances' in component && Array.isArray(component.meshInstances))
            for (const item of component.meshInstances) if (item.visible) items.push(item)
        const culprits: MeshInstance[] = []
        async function search(group: MeshInstance[]): Promise<void> {
          for (const item of group) item.visible = false
          const remaining = await invalid()
          for (const item of group) item.visible = true
          const base = await invalid()
          if (remaining === base) return
          if (group.length === 1) {
            const [item] = group
            if (item) culprits.push(item)
            return
          }
          const half = Math.ceil(group.length / 2)
          await search(group.slice(0, half))
          await search(group.slice(half))
        }
        await search(items)
        return {
          before,
          samples: scene?.samples ?? [],
          searched: items.length,
          culprits: culprits.map((item) => ({
            node: item.node.name,
            path: item.node.path,
            material: item.material?.name ?? '',
            shader: item.material?.constructor.name ?? '',
          })),
        }
      },
      { seconds: Number(seconds), drive: action === 'harvest' },
    )
    console.log(JSON.stringify(report, null, 1))
  },
  async (page) => {
    await page.addInitScript({ content: numericsScript() })
    await page.addInitScript(
      (q) =>
        isSecureContext &&
        localStorage.setItem('woot.settings.1', JSON.stringify({ quality: q, sound: false })),
      quality,
    )
  },
)
