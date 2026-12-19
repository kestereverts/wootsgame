import { type Entity, Vec3 } from 'playcanvas'
import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { smooth, stops } from '../simulation/streets.ts'
import type { RiderRig } from './rider-rig.ts'

// Opt-in review angles for the automatic Watch camera only.
export function bakerShot(camera: Entity, front: Entity) {
  const eye = new Vec3(),
    target = new Vec3()
  const side = new URLSearchParams(location.search).get('baker') === 'side'
  return (run: BusView, baker: RiderRig) => {
    const { path } = baker
    const lens = camera.camera
    if (!lens || !path.visible) return
    const t = run.ticks,
      split = run.splitTicks[0] ?? 0
    const first = run.passengers.riders[0]
    if (!first || first.door === 2 || (t - first.end > 160 && path.leaving)) return
    const door = path.leaving ? t - first.end : (first.end || 301) - t
    const arrival = Math.hypot(run.x - stops[1].x, run.z - stops[1].z)
    const bend = !path.leaving && split && t - split > 3 * hz && arrival > 63
    if (bend && (run.z > 37 || path.passedBend > 29)) return
    const space = front.getWorldTransform()
    if (door > (path.leaving ? -50 : -8)) {
      eye.set(path.leaving ? 2.598 : 3.43, 1.16, path.leaving ? -12.02 : -11.24)
      const step = path.leaving ? smooth((door + 30) / 144) : 0
      target.set(1.63 - 0.49 * smooth((111 - door) / 113) + 0.69 * step, 0.789, -9 - 1.418 * step)
      lens.fov = 52
    } else if (door > (path.leaving ? -324 : -254)) {
      const dolly = smooth((-door - 32) / 243)
      eye.set(0.13 + 0.07 * dolly, 1.191 + 0.284 * dolly, -5.84 + 0.471 * dolly)
      target.set(0.107 - 0.584 * dolly, 0.944 + 0.318 * dolly, -8.38 + 1.9 * dolly)
      lens.fov = 57
    } else if (side || bend) {
      eye.set(0.654, 0.938, -6.409)
      target.set(-0.71, 0.925, -6.63)
      lens.fov = 78
    } else {
      eye.set(-0.935, 1.337, -8.093)
      target.set(-0.649 - 0.231 * baker.sit, 1.211 - 0.288 * baker.sit, -6.511 + 0.246 * baker.sit)
      lens.fov = 54
    }
    space.transformPoint(eye, eye)
    space.transformPoint(target, target)
    camera.setPosition(eye)
    camera.lookAt(target)
  }
}
