import { type AppBase, Color, Entity, PIXELFORMAT_SRGBA8, StandardMaterial, Texture } from 'playcanvas'
import { dischargeTime, type View } from '../simulation/harvest.ts'

function permit(c: CanvasRenderingContext2D) {
  c.save()
  c.fillStyle = '#ede0b7'
  c.fillRect(16, 16, 480, 288)
  c.fillStyle = '#22483d'
  c.fillRect(16, 16, 480, 64)
  c.fillStyle = '#fff7dd'
  c.font = 'bold 36px system-ui'
  c.fillText('FARM PERMIT', 34, 60)
  c.textAlign = 'right'
  c.fillText('WOOT', 469, 60)
  c.fillStyle = '#192c23'
  c.font = 'bold 37px system-ui'
  c.textAlign = 'left'
  c.fillText('Farm experience?', 34, 138)
  c.fillText('Are you sure?', 34, 196)
  c.fillStyle = '#203b76'
  c.font = 'italic bold 49px Georgia, serif'
  c.fillText('nah', 378, 138)
  c.fillText('nah', 378, 196)
  c.translate(253, 256)
  c.rotate(-0.06)
  c.lineWidth = 6
  c.strokeStyle = c.fillStyle = '#9b331d'
  c.strokeRect(-152, -30, 304, 60)
  c.font = '900 45px system-ui'
  c.textAlign = 'center'
  c.fillText('APPROVED', 0, 16)
  c.restore()
}

export function instrument(app: AppBase, vehicle: Entity, layer: number) {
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
    const percent = Math.floor(100 * (run.unloaded ? run.unloaded / dischargeTime : run.cutCells / run.area))
    const boost = run.boosting
    const reading = run.phase === 'ready' ? -2 : speed * 101 + percent + (boost ? 10000 : 0)
    if (!cab || reading === previous) return
    previous = reading
    screen.fillStyle = '#14191b'
    screen.fillRect(0, 0, 512, 320)
    if (run.phase === 'ready') {
      permit(screen)
      texture.upload()
      return
    }
    screen.fillStyle = boost ? '#114374' : '#263633'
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
    screen.fillText(boost ? 'NITROS' : run.targetTick ? 'GRAIN   →   BAKERY' : 'LUX    10 °C    ☂', 39, 202)
    screen.fillStyle = '#fff5cf'
    screen.font = 'bold 40px monospace'
    screen.fillText(
      boost
        ? 'upgrade installed'
        : run.unloaded
          ? 'GRAIN OUT'
          : run.targetTick
            ? 'when truck'
            : 'pls remove rain',
      39,
      264,
    )
    texture.upload()
  }
}
