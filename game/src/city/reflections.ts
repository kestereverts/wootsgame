import { type AppBase, Entity, Layer, type RenderComponent, type Texture, Vec3 } from 'playcanvas'
import { PlanarRenderer } from 'playcanvas/scripts/esm/planar-renderer.mjs'
import type { Quality } from '../world/light.ts'
import type { BusCamera } from './cameras.ts'
import type { fleet } from './fleet.ts'
import type { CityLight } from './sun.ts'

function pane(bus: Entity, camera: Entity, layer: Layer, id: number) {
  const name = ['Leading saloon', 'Trailing saloon', 'End glass'][id] ?? ''
  const mirror = new Entity(`${name} · street reflection`)
  mirror.addComponent('camera', { priority: -12 + id, layers: [layer.id] })
  mirror.addComponent('script')
  const renderer = mirror.script?.create(PlanarRenderer, {
    properties: {
      sceneCameraEntity: camera,
      scale: id === 2 ? 0.241 : 0.313,
      mipmaps: false,
      hdr: true,
    },
  })
  if (!renderer || !mirror.camera) throw new Error('Missing planar renderer')
  const reflection = renderer
  bus.addChild(mirror)
  mirror.camera.enabled = false
  const origin = new Vec3(),
    axis = new Vec3(),
    delta = new Vec3()
  function update(section: Entity, active: boolean, sign: number) {
    const lens = mirror.camera
    if (!lens) return null
    lens.enabled = active
    if (!active) return null
    const transform = section.getWorldTransform()
    if (id === 2) {
      origin.set(0, 1.671, sign === 1 ? 7.475 : -10.389)
      axis.set(0, 0.141, sign)
    } else {
      origin.set(sign * 1.243, 1.67, id === 0 ? -5.1 : 3.74)
      axis.set(sign, 0.108, 0)
    }
    transform.transformPoint(origin, reflection.planePoint)
    transform.transformVector(axis, reflection.planeNormal).normalize()
    if (delta.sub2(camera.getPosition(), reflection.planePoint).dot(reflection.planeNormal) < 0.21) {
      lens.enabled = false
      return null
    }
    const visible = reflection.frameUpdate()
    lens.farClip = 145
    return visible
  }
  return { update, matrix: reflection.viewProjectionMatrix.data }
}

export function reflections(
  app: AppBase,
  camera: Entity,
  root: Entity,
  bus: Awaited<ReturnType<typeof fleet>>,
  light: CityLight,
  sky: Texture,
) {
  const layer = new Layer({ name: 'Street reflected in 317' })
  app.scene.layers.insert(layer, 1)
  // Keep the coach out of its own maps. The same reduced façades serve the kerb mirrors.
  for (const render of root.findComponents('render') as RenderComponent[]) {
    if (
      !render.enabled ||
      !/^(Reflected façades|Luxembourg · morning|Linden |Corniche |Gare Centrale|Cast iron lamps|Traffic |Night service|Allée |Kirchberg ·|Carriageway|Pavements|Haute ville|Notre-Dame)/.test(
        render.entity.name,
      )
    )
      continue
    layer.addMeshInstances([...render.meshInstances], true)
  }
  if (light.sun.light) light.sun.light.layers = [...light.sun.light.layers, layer.id]
  const leading = pane(root, camera, layer, 0),
    trailing = pane(root, camera, layer, 1),
    end = pane(root, camera, layer, 2)
  const materials = [light.panes, light.windshield, light.bus]
  const on = new Float32Array(4)
  for (const material of materials) {
    material.setParameter('reflectFront', sky)
    material.setParameter('reflectTail', sky)
    material.setParameter('reflectEnd', sky)
    material.setParameter('reflectFrontVP', leading.matrix)
    material.setParameter('reflectTailVP', trailing.matrix)
    material.setParameter('reflectEndVP', end.matrix)
    material.setParameter('reflectionOn', on)
  }
  const offset = new Vec3()
  function update(mode: BusCamera, q: Quality) {
    const outside = (mode === 'chase' || mode === 'scenic') && q !== 'low'
    const inside = mode === 'saloon' || mode === 'kerb' || mode === 'cab'
    const opacity = inside ? 0.089 : 0.744
    if (light.panes.opacity !== opacity) {
      light.panes.opacity = opacity
      light.panes.update()
    }
    const eye = offset.sub2(camera.getPosition(), bus.front.getPosition())
    const aft = eye.dot(bus.back.forward) < 0
    const headSide = eye.dot(bus.front.right)
    const tailSide = eye.dot(bus.back.right)
    const a = leading.update(bus.front, outside, Math.sign(headSide))
    const b = trailing.update(bus.back, outside, Math.sign(tailSide))
    const c = end.update(aft ? bus.back : bus.front, outside, aft ? 1 : -1)
    on[0] = Number(!!a)
    on[1] = Number(!!b)
    on[2] = Number(!!c)
    on[3] = Number(inside)
    for (const material of materials) {
      material.setParameter('reflectFront', a ?? sky)
      material.setParameter('reflectTail', b ?? sky)
      material.setParameter('reflectEnd', c ?? sky)
    }
  }
  return { layer, update }
}
