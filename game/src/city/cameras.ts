import { type AppBase, type Entity, Vec3 } from 'playcanvas'
import { rollAngle } from '../simulation/articulation.ts'
import type { BusView } from '../simulation/bus.ts'
import { elevation, halfRoad, roadDistance, smooth, stops } from '../simulation/streets.ts'
import type { CameraMode } from '../world/cameras.ts'

export type BusCamera = CameraMode | 'scenic' | 'saloon' | 'kerb'
export type Direction = 'live' | 'replay' | 'manual'

const degrees = 180 / Math.PI
export function viewpoints(app: AppBase, camera: Entity) {
  const lookAt = new Vec3()
  const road = { x: 0, z: 0, s: 0, h: 0 }
  let platform = false,
    bearing = 0,
    radius = 0

  function follow(
    x: number,
    y: number,
    z: number,
    heading: number,
    distance: number,
    height: number,
    lead: number,
    orbitLimit?: number,
    chaseLimit = 5.99,
  ) {
    const dx = Math.sin(heading),
      dz = -Math.cos(heading)
    let cx = x - distance * dx,
      cz = z - distance * dz
    const gap = roadDistance(cx, cz, road)
    const clearance = orbitLimit ?? chaseLimit
    if (gap > clearance && Number.isFinite(gap)) {
      const move = gap - clearance
      if (orbitLimit !== undefined) {
        // Trade reach for height along the chosen bearing, keeping the full bus in frame.
        const across = ((road.x - cx) * dx + (road.z - cz) * dz) / gap
        const reach = Math.max(0.5, distance - move / Math.max(0.01, across))
        cx = x - dx * reach
        cz = z - dz * reach
        const raised = 1.81 + Math.sqrt((height - 1.81) ** 2 + distance ** 2 - reach ** 2)
        height += (raised - height) * smooth(move / 1.5)
      } else {
        cx += ((road.x - cx) * move) / gap
        cz += ((road.z - cz) * move) / gap
        height += move * 0.731
      }
    }
    camera.setPosition(cx, y + height, cz)
    camera.lookAt(lookAt.set(x + dx * lead, y + 1.81, z + dz * lead))
  }

  return (run: BusView, eye: Vec3, mode: BusCamera, look: number, direction: Direction) => {
    const lens = camera.camera
    if (!lens) return
    const b = run.body
    const aspect = app.graphicsDevice.width / app.graphicsDevice.height
    const h = b.h + look
    const turn = Math.abs(Math.sin(look * 0.5))
    const swing = smooth(turn * 2.4)
    const incline = Math.atan(
      (elevation(run.x + 7.5 * Math.sin(b.h), run.z - 7.5 * Math.cos(b.h)) - elevation(run.x, run.z)) / 7.5,
    )
    const x = run.x,
      z = run.z,
      y = elevation(x, z)
    const directed = mode === 'chase' && !look && direction !== 'manual'
    const scenic = (mode === 'scenic' && !look) || (directed && direction === 'replay')
    const atStop = Math.abs(run.along) < 19 && Math.abs(run.side) < 5 && b.speed === 0
    const opening =
      directed &&
      !run.stop &&
      (!run.revisedStops ||
        (Math.abs(run.along) < 3 && run.service !== 'driving' && run.service !== 'stopping')) &&
      run.service !== 'rising' &&
      run.service !== 'closing'
    if (!look)
      platform =
        opening ||
        (scenic &&
          atStop &&
          Math.abs(run.along) < 1.76 &&
          ((!run.revisedStops && !run.stop) || run.service !== 'driving'))
    const portrait = Math.min(1.62, Math.max(1, 1.42 / aspect))
    if (mode === 'kerb') {
      camera.setPosition(eye)
      camera.setEulerAngles(0.6, -(b.h + 0.932) * degrees, 0)
      camera.rotateLocal((b.pitch + incline) * degrees, 0, (b.roll - run.kneel * rollAngle) * degrees)
      lens.fov = aspect < 0.8 ? 35 : 23
    } else if (mode === 'saloon') {
      camera.setPosition(eye)
      camera.setEulerAngles(-8.3, -(b.tail + look + 0.076) * degrees, 0)
      const aft = Math.atan(
        (elevation(x, z) - elevation(x - 4.65 * Math.sin(b.tail), z + 4.65 * Math.cos(b.tail))) / 4.65,
      )
      camera.rotateLocal((b.pitch + aft) * degrees, 0, (b.rearRoll - run.kneel * rollAngle) * degrees)
      lens.fov = 72
    } else if (mode === 'cab') {
      camera.setPosition(eye)
      camera.setEulerAngles(-12, -(b.h + 0.174 + look * 0.52) * degrees, 0)
      camera.rotateLocal((b.pitch + incline) * degrees, 0, (b.roll - run.kneel * rollAngle) * degrees)
      lens.fov = Math.max(68, Math.min(89, 2 * Math.atan(1.425 / aspect) * degrees))
    } else if (directed && run.finished) {
      camera.setPosition(x + 16.04, y + 2.644, z + 10.642)
      camera.lookAt(x - 3.246, y + 6.546, z - 3.911)
      lens.fov = 55
    } else if (platform && look) {
      // Start at the doors, then widen to keep both halves in shot as the camera leaves the kerb.
      const along = 6.118 - 4.7 * swing
      const tx = x + Math.sin(b.h) * along,
        tz = z - Math.cos(b.h) * along
      const height = 1.756 + 11 * smooth(turn * 4)
      follow(tx, y, tz, h + bearing, radius + (23 - radius) * swing, height, 0, halfRoad + 2.76 * (1 - swing))
      camera.lookAt(tx, y + 1.338 + 0.47 * swing, tz)
      lens.fov = Math.min(86, 51.72 * portrait)
    } else if (platform) {
      const a = run.target.h,
        c = Math.cos(a),
        s = Math.sin(a)
      const kerb = run.target.kerb
      const lateral = run.stop === 3 ? 4.7 : run.stop === 2 ? 3.04 : 2.556
      const along = Math.min(14.03, run.along + 13.082)
      const cx = kerb.x + lateral * c + along * s,
        cz = kerb.z + lateral * s - along * c
      camera.setPosition(cx, y + 1.756, cz)
      const tx = x + 6.118 * s,
        tz = z - 6.118 * c
      bearing = Math.atan2(tx - cx, cz - tz) - b.h
      radius = Math.hypot(tx - cx, cz - tz)
      camera.lookAt(tx, y + 1.338, tz)
      lens.fov = Math.min(86, 51.72 * portrait)
    } else if (scenic && z < 23 && z > -17 && x < 20 && x > -16 && aspect > 1.25) {
      camera.setPosition(x - 3.42, y + 3.98, z + 17.92)
      camera.setEulerAngles(-1.57, -0.217 * degrees, 0)
      lens.fov = Math.max(35.9, 2 * Math.atan((Math.tan(19 / degrees) * 16) / (9 * aspect)) * degrees)
    } else if (scenic && z < -235 && x > 117 && x < 215 && aspect > 1.3) {
      camera.setPosition(158 + (x - 168) * 0.5, 15.23, -104)
      camera.lookAt(x, 20.984, -254)
      lens.fov = 37.91
    } else if (mode === 'scenic') {
      const reach = 18 * Math.max(1, Math.min(1.33, 1.575 / aspect))
      follow(x, y, z, h + 0.379, reach + 6 * swing, 3.54, 0.8, look ? halfRoad : undefined)
      camera.lookAt(lookAt.set(x + Math.sin(h) * 0.8, y + 2.748, z - Math.cos(h) * 0.8))
      lens.fov = 42
    } else {
      const high = mode === 'high'
      const settle = run.stop === 0 && run.service === 'rising' ? smooth(run.kneel) : 0
      // Frame the door side on approach. Use position so a departure or a
      // change of target never snaps the camera back across the roof.
      let framing = 0,
        clearance = 5.99
      if (run.revisedStops && !high) {
        for (const stop of stops) {
          const d = Math.hypot(x - stop.x, z - stop.z)
          if (d >= 76) continue
          framing = smooth((76 - d) / 46) * (1 - swing)
          clearance += (stop.edge + 0.82 - clearance) * framing
          break
        }
      }
      follow(
        x + 2.54 * framing * Math.cos(h),
        y,
        z + 2.54 * framing * Math.sin(h),
        h,
        (high ? 10.4 : 20 + 4 * swing + 1.25 * framing) * Math.max(1, Math.min(1.49, 1.14 / aspect)),
        high ? 28 : 6.48 + settle * 0.9 + framing * 2.72,
        (high ? 5.7 : 8) * (1 - swing),
        look ? halfRoad : undefined,
        clearance,
      )
      lens.fov = high ? 56 : 49
    }
  }
}
