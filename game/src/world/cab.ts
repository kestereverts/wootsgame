import { type Application, Color, Entity, PIXELFORMAT_SRGBA8, StandardMaterial, Texture } from 'playcanvas'
import { cells } from '../simulation/field.ts'
import type { View } from '../simulation/harvest.ts'

export function instrument(app: Application, vehicle: Entity, layer: number) {
  const panel = new Entity('Grain monitor')
  const display = document.createElement('canvas')
  display.width = 512
  display.height = 320
  const screen = display.getContext('2d')
  if (!screen) throw new Error('No instrument surface')
  const texture = new Texture(app.graphicsDevice, {
    name: 'Cab monitor',
    width: display.width,
    height: display.height,
    format: PIXELFORMAT_SRGBA8,
    flipY: false,
  })
  texture.setSource(display)
  const material = new StandardMaterial()
  material.diffuse = Color.BLACK
  material.useLighting = false
  material.emissive = Color.WHITE
  material.emissiveMap = texture
  material.update()
  panel.addComponent('render', {
    type: 'plane',
    material,
    castShadows: false,
    receiveShadows: false,
    layers: [layer],
  })
  vehicle.addChild(panel)
  panel.setLocalPosition(0.59, 2.73, -1.285)
  panel.setLocalEulerAngles(59, -27, 0)
  panel.setLocalScale(0.397, 1, 0.248)
  let previous = -1
  app.on('destroy', () => {
    texture.destroy()
    material.destroy()
  })
  return (run: View, cab: boolean) => {
    panel.enabled = cab
    const speed = Math.round(Math.abs(run.speed) * 3.6)
    const percent = Math.floor((100 * run.cutCells) / cells)
    const reading = speed * 101 + percent
    if (!cab || reading === previous) return
    previous = reading
    screen.fillStyle = '#14191b'
    screen.fillRect(0, 0, 512, 320)
    screen.fillStyle = '#263633'
    screen.fillRect(16, 16, 480, 288)
    screen.fillStyle = '#fff9db'
    screen.font = 'bold 72px sans-serif'
    screen.fillText(String(speed), 40, 110)
    screen.font = 'bold 33px sans-serif'
    screen.fillText('km/h', 130, 108)
    screen.font = 'bold 65px sans-serif'
    screen.fillStyle = '#ffe07f'
    screen.fillText(`${percent}%`, 287, 108)
    screen.fillStyle = '#789181'
    screen.fillRect(38, 134, 436, 10)
    screen.fillStyle = '#ffe07f'
    screen.fillRect(38, 134, (436 * percent) / 100, 10)
    screen.fillStyle = '#bfd6c3'
    screen.font = 'bold 33px sans-serif'
    screen.fillText('LUX    10 °C    ☂', 39, 202)
    screen.fillStyle = '#fff5cf'
    screen.font = 'bold 40px monospace'
    screen.fillText('pls remove rain', 39, 264)
    texture.upload()
  }
}
