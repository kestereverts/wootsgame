import { Application, Entity, FILLMODE_FILL_WINDOW, RESOLUTION_AUTO, TONEMAP_NEUTRAL } from 'playcanvas'
import { atmosphere } from '../../atmosphere/index.ts'
import { crops, terrain, verge } from './fields.ts'
import { flight } from './flight.ts'
import { profiles, type Quality, scale } from './land.ts'
import { lighting } from './light.ts'
import { village, woodland } from './village.ts'

const canvas = document.querySelector('canvas')
if (!canvas) throw new Error('Canvas unavailable')
const app = new Application(canvas, { graphicsDeviceOptions: { antialias: true } })
app.setCanvasFillMode(FILLMODE_FILL_WINDOW)
app.setCanvasResolution(RESOLUTION_AUTO)
let quality: Quality = 'high'
function resize() {
  app.graphicsDevice.maxPixelRatio = scale(innerWidth, innerHeight, devicePixelRatio, quality)
  app.resizeCanvas()
}
resize()
window.addEventListener('resize', resize)
const camera = new Entity('Tour camera')
camera.addComponent('camera', { fov: 54, nearClip: 0.14, farClip: 900, toneMapping: TONEMAP_NEUTRAL })
app.root.addChild(camera)
const materials = lighting(app, camera)
terrain(app, materials)
const updateFields = crops(app, materials)
verge(app, materials)
const trees = woodland(app, materials)
village(app, materials)
const tour = flight(camera, canvas)
const qualitySelect = document.querySelector('#quality') as HTMLSelectElement
function applyQuality() {
  quality = qualitySelect.value as Quality
  const light = materials.sun.light
  if (light) {
    light.shadowResolution = profiles[quality].shadow
    light.shadowDistance = profiles[quality].reach
    light.numCascades = quality === 'high' ? 3 : 2
  }
  resize()
}
qualitySelect.value = matchMedia('(pointer:coarse)').matches ? 'medium' : 'high'
qualitySelect.onchange = () => {
  applyQuality()
  qualitySelect.blur()
}
applyQuality()
const fps = document.querySelector('#fps') as HTMLElement
const details = document.querySelector('#details') as HTMLElement
const frames: number[] = []
let elapsed = 0,
  interval = 0
app.on('frameend', () => {
  const ms = app.stats.frameTime
  if (ms <= 0 || document.hidden) return
  frames.push(ms)
  interval += ms
  if (interval < 600) return
  const rate = Math.round((frames.length * 1000) / interval)
  fps.textContent = String(rate)
  const indicator = document.querySelector('#stats i') as HTMLElement
  indicator.style.background = rate >= 55 ? '#a4ec90' : rate >= 30 ? '#ffd77d' : '#fa9872'
  frames.sort((a, b) => a - b)
  const p95 = frames[Math.floor(frames.length * 0.95)] ?? 0
  const device = app.graphicsDevice
  details.textContent = [
    `WebGL 2   ${device.width} × ${device.height}`,
    `P95       ${p95.toFixed(1)} ms`,
    `Draws     ${app.stats.drawCallCount}`,
    `Buffers   ${((app.stats.vramTotalBytes - app.stats.vramTextureBytes) / 1048576).toFixed(1)} MiB`,
    `Textures  ${(app.stats.vramTextureBytes / 1048576).toFixed(1)} MiB`,
  ].join('\n')
  interval = frames.length = 0
})
app.on('destroy', () => {
  window.removeEventListener('resize', resize)
  qualitySelect.onchange = null
  tour.destroy()
})
import.meta.hot?.dispose(() => app.destroy())
app.on('update', (dt: number) => {
  elapsed += dt
  tour.update(dt)
  const p = camera.getPosition()
  updateFields(p.x, p.y, p.z, quality)
  materials.update(elapsed, elapsed)
})
app.once('frameend', () => {
  document.querySelector('#loading')?.remove()
  document.querySelector('main')?.removeAttribute('hidden')
})
const sky = app.root.findByName('Drifting clouds')
const updateAtmosphere = await atmosphere(app, camera, materials.sun, false, (on) => {
  trees(on)
  if (sky) sky.enabled = !on
})
app.on('update', updateAtmosphere)
app.start()
