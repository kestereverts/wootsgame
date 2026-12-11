import {
  Application,
  Color,
  Entity,
  FILLMODE_FILL_WINDOW,
  RESOLUTION_AUTO,
  StandardMaterial,
  TONEMAP_NEUTRAL,
} from 'playcanvas'
import { renderScale } from './resolution.ts'

const canvas = document.querySelector('canvas')
const status = document.querySelector('[role=status]')
if (!canvas || !status) throw new Error('Missing game canvas or status element')

function start(canvas: HTMLCanvasElement, status: Element) {
  const app = new Application(canvas, { graphicsDeviceOptions: { antialias: true } })
  app.setCanvasFillMode(FILLMODE_FILL_WINDOW)
  app.setCanvasResolution(RESOLUTION_AUTO)
  const resize = () => {
    app.graphicsDevice.maxPixelRatio = renderScale(innerWidth, innerHeight, devicePixelRatio)
    app.resizeCanvas()
    app.renderNextFrame = true
  }
  window.addEventListener('resize', resize)
  resize()

  // Temporary render check. One straw bale exercises the camera, materials and lighting.
  const camera = new Entity('Camera')
  camera.addComponent('camera', {
    clearColor: new Color(16 / 255, 28 / 255, 42 / 255),
    toneMapping: TONEMAP_NEUTRAL,
  })
  camera.setPosition(4, 4, 8)
  camera.lookAt(0, 0, 0)
  app.root.addChild(camera)
  app.scene.ambientLight = new Color(0.65, 0.71, 0.83)
  const sun = new Entity('Sun')
  sun.addComponent('light', { type: 'directional', intensity: 1.35 })
  sun.setEulerAngles(-32, 130, 0)
  app.root.addChild(sun)
  const bale = new Entity('Bale')
  app.root.addChild(bale)
  function box(name: string, x: number, width: number, size: number, color: string) {
    const part = new Entity(name)
    const material = new StandardMaterial()
    material.diffuse.fromString(color)
    material.update()
    part.addComponent('render', { type: 'box', material })
    bale.addChild(part)
    part.setLocalPosition(x, 0, 0)
    part.setLocalScale(width, size, size)
  }
  box('Straw', 0, 2.3, 1.22, '#ffb521')
  for (const x of [-0.66, 0.66]) box('Twine', x, 0.105, 1.24, '#935820')

  app.autoRender = false
  app.once('frameend', () => {
    const backend = app.graphicsDevice.webgl2 ? 'WebGL 2' : 'WebGPU'
    status.textContent = `PlayCanvas ready · ${backend}`
  })
  app.start()
  import.meta.hot?.dispose(() => {
    window.removeEventListener('resize', resize)
    app.destroy()
  })
}

try {
  start(canvas, status)
} catch (error) {
  status.textContent = 'Renderer unavailable. Check that WebGL 2 is enabled.'
  throw error
}
