import { type Application, type ContainerResource, Entity, Quat, Vec3 } from 'playcanvas'
import { cells, trailerX, trailerZ } from '../simulation/field.ts'
import { dischargeTime, headerTime, pipeTime, type View } from '../simulation/harvest.ts'
import { centre, pivotHeight, runningGear } from '../simulation/suspension.ts'
import { instrument } from './cab.ts'
import { discharge } from './grain.ts'

const degrees = 180 / Math.PI

function instance(app: Application, name: string, asset: ContainerResource, ground: number) {
  const root = new Entity(name)
  const model = asset.instantiateRenderEntity({ castShadows: true, receiveShadows: true })
  model.setLocalPosition(0, ground, 0)
  root.addChild(model)
  app.root.addChild(root)
  return root
}

function part(root: Entity, name: string) {
  const item = root.findByName(name)
  if (!(item instanceof Entity)) throw new Error(`Missing model node ${name}`)
  return item
}

export function vehicles(
  app: Application,
  combine: ContainerResource,
  truck: ContainerResource,
  layer: number,
) {
  const vehicle = instance(app, 'Combine', combine, 0)
  const tractor = instance(app, 'Grain truck', truck, -0.005)
  tractor.setPosition(trailerX, 0, trailerZ)
  const header = part(vehicle, 'Header'),
    reel = part(vehicle, 'Reel'),
    pipe = part(vehicle, 'Pipe'),
    driver = part(vehicle, 'Driver'),
    head = part(vehicle, 'Driver head')
  const wheels = ['FrontLeft', 'FrontRight', 'RearLeft', 'RearRight'].map((name) => part(vehicle, name))
  const { wheels: contacts } = runningGear()
  for (const [i, wheel] of wheels.entries()) {
    for (const mesh of wheel.render?.meshInstances ?? [])
      mesh.setParameter('wheelRadius', contacts[i]?.radius ?? 0)
  }
  const glazing = part(vehicle, 'Glazing')
  if (glazing.render) glazing.render.castShadows = false
  const chassis = new Entity('Sprung chassis'),
    mounts = new Entity('Chassis fittings')
  const assembly = vehicle.children[0]
  if (!assembly) throw new Error('Empty combine')
  vehicle.addChild(chassis)
  chassis.addChild(mounts)
  mounts.setLocalPosition(0, -pivotHeight, -centre)
  assembly.reparent(mounts)
  for (const item of wheels) item.reparent(vehicle)
  header.reparent(vehicle)
  const monitor = instrument(app, mounts, layer)
  const outlet = new Vec3(0, 0.325, 5.41),
    pourAt = new Vec3()
  const seat = new Vec3(0, 3.315, -0.46),
    eye = new Vec3()
  const steering = part(vehicle, 'Steering'),
    rimAxis = new Vec3(0, 0.266, 0.1).normalize(),
    rotation = new Quat()
  const load = part(tractor, 'Load')
  const bin = part(vehicle, 'Grain bin')
  const grainMeshes = [...(bin.render?.meshInstances ?? []), ...(load.render?.meshInstances ?? [])]
  // The empty tank is outside the mirror frustum until the chassis rolls into a turn.
  for (const mesh of grainMeshes) mesh.cull = false
  const pour = discharge(app)
  app.once('frameend', () => {
    for (const mesh of grainMeshes) mesh.cull = true
  })
  let spin = 0,
    priming = true
  return (run: View, cab: boolean, dt: number) => {
    vehicle.setPosition(run.x, 0, run.z)
    vehicle.setEulerAngles(0, -run.heading * degrees, 0)
    monitor(run, cab)
    driver.enabled = glazing.enabled = !cab
    const suspension = run.suspension,
      work = run.header / headerTime
    const glance = 0.048 * Math.sin(run.ticks * 0.009) + 0.026 * Math.sin(run.ticks * 0.013)
    head.setLocalEulerAngles(
      -2 - suspension.pitch * degrees * 0.58,
      (-run.steer * 0.42 + glance) * degrees,
      -suspension.roll * degrees * 0.67,
    )
    chassis.setLocalPosition(0, pivotHeight + suspension.lift, centre)
    chassis.setLocalEulerAngles(suspension.pitch * degrees, 0, suspension.roll * degrees)
    const raised = 0.66 + suspension.lift + (centre + 3.5) * suspension.pitch
    header.setLocalPosition(0, raised * (1 - work) + suspension.headerHeight * work, 0)
    header.setLocalEulerAngles(0, 0, (suspension.headerRoll * work + suspension.roll * (1 - work)) * degrees)
    spin = (spin + (dt * 4.85 * run.header) / headerTime) % (Math.PI * 2)
    if (run.phase === 'ready') spin = 0
    reel.setLocalEulerAngles(-spin * degrees, 0, 0)
    pipe.setLocalEulerAngles(0, (-90 * run.pipe) / pipeTime, 0)
    steering.setLocalRotation(rotation.setFromAxisAngle(rimAxis, -run.steer * 200))
    for (let i = 0; i < wheels.length; i++) {
      const w = suspension.wheels[i],
        item = wheels[i]
      if (!w || !item) continue
      item.setLocalPosition(w.side, w.height + w.radius, w.back)
      item.setLocalEulerAngles(-w.angle * degrees, w.steer * degrees, 0)
    }
    const progress = run.unloaded / dischargeTime
    const fill = (run.cutCells / cells) * (1 - progress)
    bin.enabled = priming || fill > 0.002
    bin.setLocalScale(1, Math.max(0.001, fill), 1)
    load.enabled = priming || progress > 0
    load.setLocalScale(1, Math.max(0.001, progress), 1)
    const active = run.phase === 'unloading'
    if (active) pipe.getWorldTransform().transformPoint(outlet, pourAt)
    pour(pourAt, progress, active, priming)
    priming = false
    return mounts.getWorldTransform().transformPoint(seat, eye)
  }
}
