import {
  type AppBase,
  Color,
  Entity,
  LAYERID_WORLD,
  PIXELFORMAT_SRGBA8,
  RENDERTARGET_ORIGIN_TOP,
  RenderTarget,
  StandardMaterial,
  Texture,
  TONEMAP_NONE,
  type Vec3,
} from 'playcanvas'
import { trailerX } from '../simulation/field.ts'
import { dischargeTime, type View } from '../simulation/harvest.ts'

export type CameraMode = 'chase' | 'cab' | 'high'
export type Shot = CameraMode | 'menu' | 'transfer'
const degrees = 180 / Math.PI

function mirror(app: AppBase, camera: Entity, layer: number, rearLayer: number, side: number) {
  const name = side < 0 ? 'Left mirror' : 'Right mirror'
  const texture = new Texture(app.graphicsDevice, {
    name,
    width: 256,
    height: 160,
    format: PIXELFORMAT_SRGBA8,
    mipmaps: false,
  })
  const target = new RenderTarget({
    name,
    colorBuffer: texture,
    depth: true,
    origin: RENDERTARGET_ORIGIN_TOP,
  })
  const rear = new Entity(name)
  rear.addComponent('camera', {
    fov: 48,
    priority: side < 0 ? -2 : -1,
    nearClip: 0.18,
    farClip: 106,
    toneMapping: TONEMAP_NONE,
    renderTarget: target,
    layers: [LAYERID_WORLD, rearLayer],
  })
  app.root.addChild(rear)
  const glass = new StandardMaterial()
  glass.useLighting = false
  glass.diffuse = Color.BLACK
  glass.emissive = Color.WHITE
  glass.emissiveMap = texture
  glass.emissiveMapTiling.set(-1, 1)
  glass.emissiveMapOffset.set(1, 0)
  glass.update()
  const panel = new Entity(`${name} display`)
  panel.addComponent('render', {
    type: 'plane',
    castShadows: false,
    receiveShadows: false,
    material: glass,
    layers: [layer],
  })
  const rim = new Entity(`${name} casing`)
  const material = new StandardMaterial()
  material.diffuse.set(0.075, 0.078, 0.09)
  material.useLighting = false
  material.update()
  rim.addComponent('render', {
    type: 'box',
    castShadows: false,
    receiveShadows: false,
    material,
    layers: [layer],
  })
  camera.addChild(rim)
  camera.addChild(panel)
  panel.setLocalEulerAngles(90, 0, 0)
  app.on('destroy', () => {
    target.destroy()
    texture.destroy()
    glass.destroy()
    material.destroy()
  })
  function update(run: View, on: boolean, aspect: number) {
    rear.enabled = panel.enabled = rim.enabled = on
    if (!on) return
    const s = Math.sin(run.heading),
      c = Math.cos(run.heading)
    rear.setPosition(
      run.x + side * 2.38 * c + 1.35 * s,
      3.257 + run.suspension.lift + side * 2.38 * run.suspension.roll,
      run.z + side * 2.38 * s - 1.35 * c,
    )
    rear.setEulerAngles(-18, 180 - run.heading * degrees + side * 9, 0)
    const w = Math.min(0.167 * aspect, 0.34)
    const x = side * (0.705 * aspect - w * 0.59)
    panel.setLocalPosition(x, 0.344, -1)
    panel.setLocalScale(w, 1, w * 0.625)
    rim.setLocalPosition(x * 1.009, 0.347, -1.009)
    rim.setLocalScale(w + 0.021, w * 0.625 + 0.021, 0.012)
  }
  if (!rear.camera) throw new Error('Missing rear camera')
  return { view: rear.camera, update }
}

export function cameras(app: AppBase, camera: Entity, layer: number, rearLayer: number) {
  const component = camera.camera
  if (!component) throw new Error('Missing camera')
  const left = mirror(app, camera, layer, rearLayer, -1),
    right = mirror(app, camera, layer, rearLayer, 1)
  const device = app.graphicsDevice
  const shot = (run: View, mode: Shot, time: number, look: number, eye: Vec3) => {
    const aspect = device.width / device.height
    const cab = mode === 'cab'
    left.update(run, cab, aspect)
    right.update(run, cab, aspect)
    const heading = run.heading + look
    const sin = Math.sin(heading),
      cos = Math.cos(heading)
    if (mode === 'menu') {
      const a = 0.252 + Math.sin(time * 0.075) * 0.073
      const range = aspect < 1 ? 17 : 14
      camera.setPosition(
        run.x - range * Math.sin(a),
        3.68 + 0.26 * Math.cos(time * 0.12) + run.suspension.lift,
        run.z + range * Math.cos(a),
      )
      camera.setEulerAngles(aspect < 1 ? 2 : -5.5, (aspect < 1 ? -a : 0.177 - a) * degrees, 0)
      component.fov = aspect < 1 ? 65 : 46
    } else if (mode === 'transfer') {
      const t = run.unloaded / dischargeTime
      camera.setPosition(trailerX - 10 + 6 * t, 6.45 + 1.35 * Math.sin(t * Math.PI), run.truckZ + 9 - 14 * t)
      camera.lookAt(trailerX + 2 * (1 - t), 2.82, run.truckZ - 6 * t * t)
      component.fov = 51
    } else if (cab) {
      camera.setPosition(eye)
      camera.setEulerAngles(0, -heading * degrees, 0)
      camera.rotateLocal(-16 + run.suspension.pitch * degrees * 0.72, 0, run.suspension.roll * degrees * 0.57)
      component.fov = Math.max(75, Math.min(89, 2 * degrees * Math.atan(1.48 / aspect)))
    } else {
      const high = mode === 'high'
      const zoom = Math.max(1, Math.min(1.62, 1.08 / aspect))
      const orbit = 1 - Math.cos(look)
      const range = (high ? 11.7 : 15.6 - orbit * 1.32) * zoom
      camera.setPosition(
        run.x - range * sin,
        (high ? 26 : 5.86 - orbit * 0.64) * zoom + run.suspension.lift * 0.9,
        run.z + range * cos,
      )
      camera.setEulerAngles(high ? -57 : -7.9, -heading * degrees, 0)
      component.fov = high ? 53 : 52
    }
  }
  return { shot, player: component, mirrors: [left.view, right.view] }
}
