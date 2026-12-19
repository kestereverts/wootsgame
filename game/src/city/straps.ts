import {
  type AppBase,
  BoundingBox,
  BUFFER_DYNAMIC,
  type Entity,
  Mat4,
  type MeshInstance,
  Vec3,
  VertexBuffer,
  VertexFormat,
} from 'playcanvas'
import { rollAngle } from '../simulation/articulation.ts'
import type { BusView } from '../simulation/bus.ts'
import { Spring } from '../world/spring.ts'

const deg = 180 / Math.PI
const gravity = 9.81

export function straps(app: AppBase, mesh: MeshInstance, pivots: Entity[], front: Entity, back: Entity) {
  const data = new Float32Array(pivots.length * 16)
  const device = app.graphicsDevice
  const buffer = new VertexBuffer(device, VertexFormat.getDefaultInstancingFormat(device), pivots.length, {
    usage: BUFFER_DYNAMIC,
    data,
  })
  app.on('destroy', () => buffer.destroy())
  mesh.setInstancing(buffer, true)
  // Both banks, including rear swing at the articulation limit, in the hinge frame.
  mesh.setCustomAabb(new BoundingBox(new Vec3(0, 2.2, -1), new Vec3(3.9, 1, 5)))

  const tail = back.parent
  if (!tail) throw new Error('Missing rear axle frame')
  const rearFrame = new Mat4(),
    transform = new Mat4()
  const grips = pivots.map((pivot, i) => {
    const length = 0.244 + ((i * 7) % 11) * 0.0025
    const friction = 2.25 + ((i * 3) % 7) * 0.14
    return {
      pivot,
      aft: pivot.parent === back,
      pitch: new Spring(gravity / length, friction),
      roll: new Spring(gravity / length, friction + 0.35),
    }
  })
  let recoveries = 0
  function trace(run: BusView) {
    if (!run.ticks) return
    const reset = run.ticks === 1 || run.recoveries !== recoveries
    recoveries = run.recoveries
    const b = run.body
    // In the coach frame, forward acceleration trails a grip toward +Z.
    // The webbing resists bending along the rail more than across it.
    const pitch = -Math.atan(b.acceleration / gravity) * 0.68 - b.pitch
    const kneel = run.kneel * rollAngle
    const front = kneel - b.roll - Math.atan(b.sideG) * 0.8
    const rear = kneel - b.rearRoll - Math.atan(b.rearG) * 0.8
    for (const grip of grips) {
      grip.pitch.follow(pitch, reset)
      grip.roll.follow(grip.aft ? rear : front, reset)
    }
  }
  const update = (run: BusView, incline: number, aft: number) => {
    // PlayCanvas multiplies instance matrices by the batch's model matrix.
    // Stay in hinge space to avoid both a second transform and world-space jitter.
    rearFrame.mul2(tail.getLocalTransform(), back.getLocalTransform())
    const frontFrame = front.getLocalTransform()
    let offset = 0
    for (const grip of grips) {
      const pitch = (run.ticks ? grip.pitch.value : 0) - (grip.aft ? aft : incline)
      const roll = run.ticks ? grip.roll.value : 0
      grip.pivot.setLocalEulerAngles(pitch * deg, 0, roll * deg)
      transform.mul2(grip.aft ? rearFrame : frontFrame, grip.pivot.getLocalTransform())
      data.set(transform.data, offset)
      offset += 16
    }
    buffer.setData(data)
  }
  return { trace, update }
}
