import { Color, Entity, LIGHTFALLOFF_LINEAR } from 'playcanvas'
import type { RideView } from '../simulation/bangkok.ts'
import { shelter } from '../simulation/water.ts'
import type { Quality } from '../world/light.ts'

const sodium = new Color(1, 0.772, 0.52)
const white = new Color(0.711, 0.887, 1)
const cold = new Color(0.787, 0.912, 1)

function beam(root: Entity, name: string, colour: Color, range: number, angle: number) {
  const node = new Entity(name)
  node.addComponent('light', {
    type: 'spot',
    color: colour,
    intensity: 1,
    range,
    falloffMode: LIGHTFALLOFF_LINEAR,
    innerConeAngle: angle * 0.42,
    outerConeAngle: angle,
    castShadows: false,
  })
  root.addChild(node)
  const light = node.light
  if (!light) throw new Error('Unlit street fixture')
  return { node, light }
}

export function scattering(root: Entity, projector: Entity) {
  const lamps = Array.from({ length: 10 }, () => beam(root, 'Illuminated rain', sodium, 12.9, 37))
  const dipped = beam(projector, 'Twin projectors', cold, 29, 17)
  dipped.node.setLocalEulerAngles(90, 0, 0)
  const oncoming = Array.from({ length: 5 }, () => beam(root, 'Approaching headlights', cold, 17.5, 17))
  return (run: RideView, q: Quality) => {
    const active = q !== 'low'
    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i]
      if (!lamp) continue
      const pole = Math.floor(run.s / 30) + (i >> 1) - 1
      const s = pole * 30
      lamp.node.enabled = active && (s < 6120 || s >= 6660)
      if (!lamp.node.enabled) continue
      const side = i % 2 ? 1 : -1
      const roof = shelter(s)
      lamp.node.setLocalPosition(side * 9.56, 8.398 - roof * 0.82, -s)
      lamp.node.setLocalEulerAngles(0, 0, -7 * side)
      lamp.light.color = roof || pole % 2 === 0 ? sodium : white
      lamp.light.intensity = 0.87 * (1 - Math.min(1, Math.max(0, (Math.abs(run.s - s) - 58) / 27)))
    }
    const a = 180 / Math.PI
    dipped.node.enabled = active
    dipped.light.intensity = 1.25
    let i = 0
    if (active)
      for (const v of run.traffic) {
        const offset = v.s - run.s
        if (v.direction > 0 || offset < -12 || offset > 57) continue
        const car = oncoming[i++]
        if (!car) break
        const small = v.shape === 'scooter'
        car.node.enabled = true
        car.node.setLocalPosition(v.x, small ? 0.93 : 0.69, -v.s + v.half)
        car.node.setLocalEulerAngles(87, 180 - v.h * a, 0)
        car.light.intensity = (small ? 0.48 : 0.76) * Math.min(1, (57 - offset) * 0.078)
      }
    for (; i < oncoming.length; i++) {
      const car = oncoming[i]
      if (car) car.node.enabled = false
    }
  }
}
