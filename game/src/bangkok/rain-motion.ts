import { Quat, Vec3 } from 'playcanvas'
import type { BusCamera } from '../city/cameras.ts'

export class RainMotion {
  readonly velocity = new Float32Array(3)
  readonly turn = new Float32Array(4)
  private readonly eye = new Vec3()
  private readonly rotation = new Quat()
  private readonly step = new Vec3()
  private readonly delta = new Quat()
  private mode?: BusCamera
  private time = -1

  sample(
    eye: Vec3,
    rotation: Quat,
    mode: BusCamera,
    time: number,
    heading: number,
    speed: number,
    height: number,
  ) {
    const dt = time - this.time
    const v = this.velocity,
      w = this.turn
    w[3] = 2 / Math.max(1, height)
    if (!dt && mode === this.mode && eye.equals(this.eye) && rotation.equals(this.rotation)) return
    const displacement = this.step.sub2(eye, this.eye)
    const q = this.delta.conjugate(this.rotation)
    q.mul2(rotation, q)
    // Reject cuts and seeks. Repeated renders at a frozen pose keep the same exposure.
    if (
      mode === this.mode &&
      dt >= 0.001 &&
      dt < 0.1 &&
      displacement.lengthSq() < (85 * dt) ** 2 &&
      Math.abs(q.w) > 0.98 &&
      q.x * q.x + q.y * q.y + q.z * q.z < (6 * dt) ** 2
    ) {
      v[0] = displacement.x / dt
      v[1] = displacement.y / dt
      v[2] = displacement.z / dt
      const k = (2 * Math.sign(q.w)) / dt
      w[0] = q.x * k
      w[1] = q.y * k
      w[2] = q.z * k
    } else {
      v[0] = speed * Math.sin(heading)
      v[1] = 0
      v[2] = -speed * Math.cos(heading)
      w.fill(0, 0, 3)
    }
    this.eye.copy(eye)
    this.rotation.copy(rotation)
    this.time = time
    this.mode = mode
  }
}
