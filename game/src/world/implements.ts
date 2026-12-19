import { type Entity, Vec3 } from 'playcanvas'
import { cutter, halfHeader } from '../simulation/field.ts'
import { headerTime, hz, pipeTime, type View } from '../simulation/harvest.ts'
import { fieldHeight } from '../simulation/relief.ts'
import { centre, pivotHeight } from '../simulation/suspension.ts'
import { Spring } from './spring.ts'

const degrees = 180 / Math.PI
const tau = 2 * Math.PI
const idle = 850 / 120

function linkage(chassis: Entity, feeder: Entity, header: Entity) {
  const socket = new Vec3(0, 0.582, -2.56)
  const pin = feeder.getLocalPosition()
  const anchor = new Vec3(pin.x, pin.y - pivotHeight, pin.z - centre)
  const reach = pin.distance(socket)
  const neutral = Math.atan2(socket.y - pin.y, pin.z - socket.z)
  const fromKnife = new Vec3(0, socket.y - 0.29, socket.z + cutter)
  const base = new Vec3(),
    offset = new Vec3()
  return (run: View, height: number, pitch: number, roll: number) => {
    // Keep the feeder rigid between its chassis pin and the rocking backplate.
    // The knife sets the height. The arm's arc supplies the fore/aft travel.
    const s = run.suspension
    chassis.getLocalTransform().transformPoint(anchor, base)
    header.setLocalEulerAngles(pitch * degrees, 0, roll * degrees)
    const rotation = header.getLocalRotation()
    const target = height + 0.29 + rotation.transformVector(fromKnife, offset).y
    const rise = Math.min(reach, Math.max(-reach, (target - base.y) / Math.cos(s.roll)))
    const slope = Math.asin(rise / reach)
    feeder.setLocalEulerAngles((slope - neutral - s.pitch) * degrees, 0, 0)
    rotation.transformVector(socket, offset)
    header.setLocalPosition(
      base.x - rise * Math.sin(s.roll) - offset.x,
      base.y + rise * Math.cos(s.roll) - offset.y,
      base.z - reach * Math.cos(slope) - offset.z,
    )
  }
}

export function implementsRig(
  chassis: Entity,
  feeder: Entity,
  header: Entity,
  reel: Entity,
  stack: Entity,
  pipe: Entity,
) {
  const place = linkage(chassis, feeder, header)
  const lift = new Spring(144, 16),
    tilt = new Spring(100, 14),
    rake = new Spring(81, 13),
    torque = new Spring(640, 28)
  let recoveries = 0,
    spin = 0,
    phase = 0,
    ignition = -1

  function trace(run: View) {
    if (!run.ticks) return
    const reset = run.ticks === 1 || run.recoveries !== recoveries
    recoveries = run.recoveries
    if (run.ticks === 1) {
      spin = phase = 0
      ignition = -1
    }
    const s = run.suspension
    const frame = s.lift + (centre + cutter) * s.pitch
    lift.follow(s.headerHeight - frame, reset)
    tilt.follow(s.headerRoll, reset)
    rake.follow(Math.atan2(s.headerHeight - fieldHeight(run.x, run.z), cutter), reset)
    torque.follow(run.boosting ? 1 : 0, reset)
    if (!run.boosting) ignition = -1
    else if (ignition < 0) ignition = run.ticks
    const governor = Math.max(run.header / headerTime, run.pouring ? 0.86 : Math.abs(run.speed) / 7.5)
    const frequency = idle + 3.2 * governor - 0.64 * run.workload + 2.45 * torque.value
    phase = (phase + (frequency * tau) / hz) % tau
    spin = (spin + run.reelSpeed / hz) % tau
  }

  function pose(run: View, waiting: number) {
    const s = run.suspension
    const t = run.ticks ? run.ticks / hz : waiting
    const crank = run.ticks ? phase : t * idle * tau
    const kick = run.boosting ? Math.exp((-12 * (run.ticks - ignition)) / hz) : 0
    const boost = run.ticks ? torque.value + kick * 0.6 : 0
    const pulse = Math.sin(crank) + 0.24 * Math.sin(2 * crank + 0.6)
    const rock = Math.cos(crank + 0.32 * Math.sin(13 * t)) + 0.27 * Math.sin(29 * t)
    const shake = 0.013 + 0.005 * run.workload + (0.003 * Math.abs(run.speed)) / 7.5 + 0.018 * boost
    stack.setLocalEulerAngles(0.66 * shake * rock * degrees, 0, shake * pulse * degrees)
    const fold = run.pipe / pipeTime
    const flex = boost * (1 - fold) * 0.0026
    pipe.setLocalEulerAngles(flex * pulse * degrees, -90 * fold + 0.6 * flex * rock * degrees, 0)

    const f = run.header / headerTime
    const work = f * f * (3 - 2 * f)
    const frame = s.lift + (centre + cutter) * s.pitch
    const error = Math.min(0.006, Math.max(-0.006, tilt.value - s.headerRoll))
    // Limit downward lag at either guard. The simulation already samples under the full knife.
    const float = Math.max(
      halfHeader * Math.abs(error) - 0.019,
      Math.min(0.048, frame + lift.value - s.headerHeight),
    )
    place(
      run,
      (0.66 + frame) * (1 - work) + (s.headerHeight + float + 0.003 * boost * rock) * work,
      (s.pitch + 0.065) * (1 - work) + (rake.value + 0.002 * boost * pulse) * work,
      s.roll * (1 - work) + (s.headerRoll + error + 0.00094 * boost * pulse) * work,
    )
    reel.setLocalEulerAngles(run.ticks ? -spin * degrees : 0, 0, 0)
    return kick
  }
  return { trace, pose }
}
