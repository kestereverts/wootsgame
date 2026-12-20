import {
  type AppBase,
  BoundingBox,
  Color,
  type ContainerResource,
  CULLFACE_NONE,
  Entity,
  LAYERID_WORLD,
  Mat4,
  Mesh,
  MeshInstance,
  PIXELFORMAT_SRGBA8,
  Quat,
  RENDERTARGET_ORIGIN_TOP,
  type RenderComponent,
  RenderTarget,
  SEMANTIC_COLOR,
  StandardMaterial,
  Texture,
  TONEMAP_NONE,
  TYPE_UINT8,
  TYPE_UINT16,
  Vec3,
} from 'playcanvas'
import { angle, halfWidth, rollAngle } from '../simulation/articulation.ts'
import { type BusView, revs } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { elevation, smooth } from '../simulation/streets.ts'
import { coachEdges } from '../world/bevel.ts'
import { projectFromEye } from '../world/projection.ts'
import { vapour } from '../world/vapour.ts'
import { coachFinish, handrailTag } from './finishes.ts'
import { exposeTreads } from './passenger-floor.ts'
import { straps } from './straps.ts'
import type { CityLight } from './sun.ts'

const deg = 180 / Math.PI
function part(root: Entity, name: string) {
  const entity = root.findByName(name)
  if (!(entity instanceof Entity)) throw new Error(`Missing 317 part ${name}`)
  return entity
}

function mirror(app: AppBase, index: number, rear: number, mount: Entity) {
  const name = ['Kerb left', 'Saloon mirror', 'Kerb right'][index] ?? 'Mirror'
  const texture = new Texture(app.graphicsDevice, {
    name,
    width: index === 1 ? 288 : 160,
    height: index === 1 ? 112 : 288,
    mipmaps: false,
    format: PIXELFORMAT_SRGBA8,
  })
  const target = new RenderTarget({
    name,
    colorBuffer: texture,
    depth: true,
    origin: RENDERTARGET_ORIGIN_TOP,
  })
  const camera = new Entity(`317 · ${name}`)
  camera.addComponent('camera', {
    renderTarget: target,
    layers: index === 1 ? [LAYERID_WORLD] : [LAYERID_WORLD, rear],
    priority: -6 + index,
    toneMapping: TONEMAP_NONE,
    nearClip: 0.086,
    farClip: index === 1 ? 32 : 111,
    fov: index === 1 ? 28 : 73,
  })
  const material = new StandardMaterial()
  material.name = name
  material.cull = CULLFACE_NONE
  material.useLighting = false
  material.diffuse = Color.BLACK
  material.emissive = Color.WHITE
  material.emissiveMap = texture
  projectFromEye(material)
  material.update()
  app.on('destroy', () => {
    material.destroy()
    target.destroy()
    texture.destroy()
  })
  const aisle = index === 1
  const centre = aisle
    ? new Vec3(-0.36, 2.21 - 0.32, -10)
    : new Vec3(
        index === 0 ? -1.535 : 1.535,
        (index === 0 ? 2.08 : 2.19) - 0.32,
        index === 0 ? -10.456 : -10.672,
      )
  mount.addChild(camera)
  camera.setLocalPosition(centre.sub(mount.getLocalPosition()))
  camera.enabled = false
  const bearing = new Quat().setFromEulerAngles(aisle ? -6 : -17, 180 + (index - 1) * 9, 0)
  const rotation = new Quat()
  function update(cab: boolean, phase: number, amplitude: number) {
    const travel = amplitude * (aisle ? 0.00052 : index === 0 ? 0.00125 : 0.00155)
    const pitch = travel * Math.sin(phase + index * 0.52)
    const yaw = travel * (0.57 * Math.cos(phase - index * 0.38) + 0.28 * Math.sin(phase * 0.5))
    mount.setLocalEulerAngles(pitch * deg, yaw * deg, 0)
    camera.enabled = cab
    // The reflection turns twice as far as the glass. The mount supplies the first half.
    if (cab) camera.setLocalRotation(rotation.setFromEulerAngles(pitch * deg, yaw * deg, 0).mul(bearing))
  }
  return { mount, material, update }
}

const finishes: Readonly<Record<string, number>> = {
  'Cellulose enamel': 1,
  'Brushed alloy': 0.27,
  Moquette: 0.08,
  EPDM: 0.13,
  LED: 0.69,
  Lamp: 0.69,
  'Prismatic lens': 0.55,
}

// Keep the Blender pivots. Pack rigid submeshes in the moving parent's space;
// colour alpha selects the paint response, so every seat needn't issue three draws.
class Panels {
  positions: number[] = []
  normals: number[] = []
  colors: number[] = []
  indices: number[] = []
  uv: number[] = []
  parent: Entity
  material: StandardMaterial
  layer: number
  cast: boolean
  constructor(parent: Entity, material: StandardMaterial, layer: number, cast: boolean) {
    this.parent = parent
    this.material = material
    this.layer = layer
    this.cast = cast
  }
  add(mi: MeshInstance, tag: number, mirrorIndex = -1) {
    const mesh = mi.mesh
    if (!mesh) return
    const transform = new Mat4().invert(this.parent.getWorldTransform()).mul(mi.node.getWorldTransform())
    const p: number[] = [],
      n: number[] = [],
      c: number[] = [],
      indices: number[] = []
    mesh.getPositions(p)
    mesh.getNormals(n)
    mesh.getColors(c)
    mesh.getIndices(indices)
    if (mirrorIndex < 0) coachEdges(mi.node.name, p, n, indices, tag === handrailTag)
    const type = mesh.vertexBuffer.format.elements.find((e) => e.name === SEMANTIC_COLOR)?.dataType
    const scale = type === TYPE_UINT16 ? 65535 : type === TYPE_UINT8 ? 255 : 1
    const base = this.positions.length / 3,
      vec = new Vec3()
    if (mi.node.name === 'Rear · low floor') exposeTreads(p, n, c, indices)
    for (let i = 0; i < p.length / 3; i++) {
      vec.set(p[i * 3] ?? 0, p[i * 3 + 1] ?? 0, p[i * 3 + 2] ?? 0)
      transform.transformPoint(vec, vec)
      this.positions.push(vec.x, vec.y, vec.z)
      if (mirrorIndex >= 0) {
        const cabin = mirrorIndex === 1
        const centre = cabin ? -0.36 : mirrorIndex === 0 ? -1.535 : 1.535
        const pivot = this.parent.getLocalPosition()
        const dx = vec.x + pivot.x - centre
        const height = vec.y + pivot.y + 0.32
        const u = dx / (cabin ? 0.36 : mirrorIndex === 2 ? 0.2 : 0.22)
        const v = cabin ? (height - 2.21) / 0.114 : (height - (mirrorIndex === 2 ? 2.08 : 1.97)) / 0.625
        this.uv.push(0.5 - u, 0.5 - v)
      }
      vec.set(n[i * 3] ?? 0, n[i * 3 + 1] ?? 0, n[i * 3 + 2] ?? 0)
      transform.transformVector(vec, vec)
      this.normals.push(vec.x, vec.y, vec.z)
      this.colors.push((c[i * 4] ?? 0) / scale, (c[i * 4 + 1] ?? 0) / scale, (c[i * 4 + 2] ?? 0) / scale, tag)
    }
    for (const index of indices) this.indices.push(base + index)
  }
  build(app: AppBase, parent = this.parent) {
    const mesh = new Mesh(app.graphicsDevice)
    mesh.setPositions(this.positions)
    mesh.setNormals(this.normals)
    mesh.setColors(this.colors)
    if (this.uv.length) mesh.setUvs(0, this.uv)
    mesh.setIndices(this.indices)
    mesh.update()
    const e = new Entity(`${this.parent.name} · ${this.material.name}`)
    e.addComponent('render', {
      meshInstances: [new MeshInstance(mesh, this.material)],
      layers: [this.layer],
      castShadows: this.cast,
    })
    parent.addChild(e)
    return e
  }
}

async function assemble(
  app: AppBase,
  model: Entity,
  m: CityLight,
  detail: number,
  rear: number,
  next?: () => Promise<void>,
) {
  const mirrors = ['Mirror L', 'Mirror aisle', 'Mirror R'].map((name, i) =>
    mirror(app, i, rear, part(model, name)),
  )
  const front = part(model, 'Front suspension'),
    back = part(model, 'Rear suspension')
  const pivots: Entity[] = []
  const grip = new Panels(part(model, 'Strap 01'), m.bus, LAYERID_WORLD, false)
  const moving =
    /^(Steering wheel|Steer [LR]|Centre [LR]|Drive [LR]|(Kneel|Door) switch|(Front|Rear) door [AB]|(Speed|Rev) needle|Selector [DN])$/
  const groups: Panels[] = []
  const panels: Entity[] = []
  function pack(target: Entity, material: StandardMaterial, layer: number, cast: boolean) {
    const existing = groups.find(
      (g) => g.parent === target && g.material === material && g.layer === layer && g.cast === cast,
    )
    if (existing) return existing
    const group = new Panels(target, material, layer, cast)
    groups.push(group)
    return group
  }
  let vertices = 0
  for (const render of model.findComponents('render') as RenderComponent[]) {
    const owner = render.entity
    const name = owner.name
    if (name === 'Bellows') {
      for (const mi of render.meshInstances) mi.material = m.joint
      render.layers = [detail, rear]
      continue
    }
    if (name.startsWith('Strap ')) {
      pivots.push(owner)
      if (owner === grip.parent)
        for (const mi of render.meshInstances)
          grip.add(mi, finishes[mi.material?.name.split(' | ')[1] ?? ''] ?? 0)
      render.enabled = false
      continue
    }
    const mirrorIndex = mirrors.findIndex((v) => v.mount === owner)
    const movingPart = mirrorIndex >= 0 || moving.test(name)
    const parent = movingPart ? owner : owner.parent === back ? back : front
    const side = /coachwork|threshold|door [AB]/.test(name)
    const exterior = side || mirrorIndex >= 0 || /end panels|ventilator|Split mirrors/.test(name)
    const saloon = /low floor|rails|Seat|Tip bracket|coachwork|end panels|door [AB]/.test(name)
    for (const mi of render.meshInstances) {
      const material = mi.material?.name.split(' | ')[1]
      if (material === 'Mirror') {
        const view = mirrors[mirrorIndex]
        if (!view) throw new Error(`Missing view for ${name}`)
        pack(parent, view.material, detail, false).add(mi, 0, mirrorIndex)
      } else if (material === 'Clear laminated glass' || material === 'Petrol tint') {
        const pane = name.includes('panorama') ? 0 : name.startsWith('Rear') ? 0.5 : 1
        pack(parent, material === 'Petrol tint' ? m.panes : m.windshield, detail, false).add(mi, pane)
      } else {
        const tag =
          name === 'Door switch'
            ? 0.319
            : name === 'Kneel switch' && material === 'Prismatic lens'
              ? 0.38
              : coachFinish(name, material ?? '', finishes[material ?? ''] ?? 0)
        pack(
          parent,
          m.bus,
          saloon ? LAYERID_WORLD : detail,
          exterior || /carrier/.test(owner.parent?.name ?? ''),
        ).add(mi, tag)
      }
      if (next) {
        vertices += mi.mesh?.vertexBuffer.numVertices ?? 0
        if (vertices >= 4096) {
          vertices = 0
          await next()
        }
      }
    }
    render.enabled = false
  }
  if (next) await next()
  for (const g of groups) {
    const entity = g.build(app)
    if (g.uv.length) panels.push(entity)
  }
  const instances = grip.build(app, model).render?.meshInstances[0]
  if (!instances || pivots.length !== 12) throw new Error('Missing 317 straps')
  const handles = straps(app, instances, pivots, front, back)
  const eye = new Vec3()
  const seat = new Vec3(-0.7, 1.92 - 0.32, -9)
  function update(run: BusView, cab: boolean, waiting: number, pitch: number, aft: number) {
    handles.update(run, pitch, aft)
    const time = run.ticks ? run.ticks / hz : waiting
    const phase = time * (710 / 60) * 2 * Math.PI + 0.07 * Math.sin(time * 7.3)
    const idle = (1 - smooth((revs(run) - 710) / 420)) * (1 - smooth(Math.abs(run.body.speed) / 2.5))
    for (const v of mirrors) v.update(cab, phase, idle)
    for (const panel of panels) panel.enabled = cab
    return front.getWorldTransform().transformPoint(seat, eye)
  }
  return { update, trace: handles.trace }
}

function counterlean(mesh: Mesh, face: Entity, positions: Float32Array, normals: Float32Array) {
  const lean = new Quat().setFromEulerAngles(-3, -4, 0.8 * rollAngle * deg)
  const waist = new Vec3(0, 2.52, -0.41)
  const neck = face.getLocalPosition().clone()
  const reach = lean.transformVector(new Vec3().sub2(neck, waist)).add(waist)
  const point = new Vec3(),
    delta = new Vec3()
  const p = new Float32Array(positions.length),
    n = new Float32Array(normals.length)
  const dp = new Float32Array(p.length),
    dn = new Float32Array(n.length)
  // Fade down the sleeves to keep the hands on the rim, and leave the hips and feet planted.
  for (let i = 0; i < p.length; i += 3) {
    point.set(positions[i] ?? 0, positions[i + 1] ?? 0, positions[i + 2] ?? 0)
    const weight = smooth((point.y - 2.51) / 0.21) * smooth((point.z + 0.95) / 0.39)
    point.sub(waist)
    lean.transformVector(point, delta).sub(point).mulScalar(weight)
    dp[i] = delta.x
    dp[i + 1] = delta.y
    dp[i + 2] = delta.z
    point.set(normals[i] ?? 0, normals[i + 1] ?? 0, normals[i + 2] ?? 0)
    lean.transformVector(point, delta).sub(point).mulScalar(weight)
    dn[i] = delta.x
    dn[i + 1] = delta.y
    dn[i + 2] = delta.z
  }
  function blend(amount: number) {
    for (let i = 0; i < p.length; i++) {
      p[i] = (positions[i] ?? 0) + amount * (dp[i] ?? 0)
      n[i] = (normals[i] ?? 0) + amount * (dn[i] ?? 0)
    }
  }
  // Every intermediate position lies on the line between the two poses.
  const bounds = new BoundingBox()
  blend(1)
  bounds.compute(p)
  bounds.add(mesh.aabb)
  mesh.aabb = bounds
  let previous = 0
  return (amount: number) => {
    if (previous === amount) return
    previous = amount
    face.setLocalPosition(point.lerp(neck, reach, amount))
    blend(amount)
    mesh.setPositions(p)
    mesh.setNormals(n)
    mesh.update(undefined, false)
  }
}

function driver(app: AppBase, front: Entity, material: StandardMaterial, detail: number) {
  const original = part(app.root, 'Driver')
  const body = original.render?.meshInstances[0]?.mesh
  const head = part(original, 'Driver head').render?.meshInstances[0]?.mesh
  if (!body || !head) throw new Error('Missing harvest driver')
  const positions: number[] = [],
    normals: number[] = [],
    c: number[] = [],
    indices: number[] = []
  body.getPositions(positions)
  body.getNormals(normals)
  body.getColors(c)
  body.getIndices(indices)
  const type = body.vertexBuffer.format.elements.find((e) => e.name === SEMANTIC_COLOR)?.dataType
  const scale = type === TYPE_UINT16 ? 65535 : type === TYPE_UINT8 ? 255 : 1
  for (let j = 0; j < c.length; j++) c[j] = (c[j] ?? 0) / scale
  // Fit the same seated figure to 317's higher steering wheel, smaller rim and low pedals.
  for (let j = 0; j < positions.length; j += 3) {
    const x = positions[j] ?? 0,
      y = positions[j + 1] ?? 0,
      z = positions[j + 2] ?? 0
    const arm =
      smooth((Math.abs(x) - 0.187) / 0.064) * smooth((-z - 0.511) / 0.529) * smooth((y - 2.38) / 0.151)
    positions[j] = x * (1 - 0.103 * arm)
    positions[j + 1] = y + 0.171 * arm - 0.089 * smooth((2.467 - y) / 0.47)
    positions[j + 2] = z + 0.041 * arm
  }
  const mesh = new Mesh(app.graphicsDevice)
  const resting = new Float32Array(positions),
    directions = new Float32Array(normals)
  mesh.clear(true, false)
  mesh.setPositions(resting)
  mesh.setNormals(directions)
  mesh.setColors(c)
  mesh.setIndices(indices)
  mesh.update()
  const seated = new Entity('Driver · 317')
  const face = new Entity('Gaze · 317')
  seated.addComponent('render', {
    meshInstances: [new MeshInstance(mesh, material)],
    castShadows: false,
    layers: [detail],
  })
  face.addComponent('render', {
    meshInstances: [new MeshInstance(head, material)],
    castShadows: false,
    layers: [detail],
  })
  seated.setLocalPosition(-0.7, -1.674, -8.389)
  face.setLocalPosition(0, 3.124, -0.521)
  front.addChild(seated)
  seated.addChild(face)
  const balance = counterlean(mesh, face, resting, directions)
  return (run: BusView, cab: boolean) => {
    seated.enabled = !cab
    if (cab) return
    const brace = smooth(run.kneel)
    balance(brace)
    const kerb = brace * (1 - run.door)
    const glance = Math.sin(run.ticks * 0.0091) * 2.1 + Math.sin(run.ticks * 0.011) * 1.47
    face.setLocalEulerAngles(
      -3 - 5 * run.door - 7 * kerb,
      -run.body.steer * 26 - run.door * 33 - 15 * kerb + glance,
      brace * rollAngle * deg - run.body.roll * 25,
    )
  }
}

export async function fleet(
  app: AppBase,
  asset: ContainerResource,
  m: CityLight,
  detail: number,
  rear: number,
  next?: () => Promise<void>,
) {
  const model = asset.instantiateRenderEntity()
  model.name = 'Fleet 317'
  app.root.addChild(model)
  const node = (name: string) => part(model, name)
  const front = node('Front suspension'),
    back = node('Rear suspension'),
    tail = node('Rear axle frame')
  const joint = node('Bellows')
  const folds = joint.render?.meshInstances.map((mi) => mi.morphInstance) ?? []
  if (!folds?.length || folds.some((f) => !f)) throw new Error('Missing 317 joint morphs')
  if (next) await next()
  const fittings = await assemble(app, model, m, detail, rear, next)
  const frontSpace = new Mat4(),
    rearSpace = new Mat4()
  for (const material of [m.bus, m.passengers, m.operator]) {
    material.setParameter('frontSpace', frontSpace.data)
    material.setParameter('rearSpace', rearSpace.data)
  }
  const exhaust = vapour(app, back, detail, [[-0.86, 0.1, 7.66]], [0.12, 0.24, 1.52], [0.63, 0.58, 0.54])
  m.specks?.setParameter('frontFrame', front.getWorldTransform().data)
  m.specks?.setParameter('tailFrame', back.getWorldTransform().data)
  const gallery = new Vec3(0.039, 1.733, 4.015),
    saloonEye = new Vec3()
  const operator = driver(app, front, m.operator, detail)
  const doors = ['Front door A', 'Front door B', 'Rear door A', 'Rear door B'].map(node)
  const wheels = ['Steer L', 'Steer R', 'Centre L', 'Centre R', 'Drive L', 'Drive R'].map(node)
  const steering = node('Steering wheel'),
    rpm = node('Rev needle'),
    speed = node('Speed needle')
  const kneel = node('Kneel switch'),
    latch = node('Door switch')
  const d = node('Selector D'),
    n = node('Selector N')
  let previousBend = Infinity,
    previousRoll = Infinity
  function update(run: BusView, cab: boolean, saloon: boolean, waiting: number) {
    const b = run.body,
      bend = angle(b.h - b.tail)
    const ground = elevation(run.x, run.z)
    const pitch = Math.atan(
      (elevation(run.x + 7.5 * Math.sin(b.h), run.z - 7.5 * Math.cos(b.h)) - ground) / 7.5,
    )
    const aft = Math.atan(
      (ground - elevation(run.x - 4.65 * Math.sin(b.tail), run.z + 4.65 * Math.cos(b.tail))) / 4.65,
    )
    const roll = rollAngle * run.kneel
    model.setPosition(run.x, ground, run.z)
    model.setEulerAngles(pitch * deg, -b.h * deg, 0)
    tail.setLocalEulerAngles((aft - pitch) * deg, bend * deg, 0)
    const y = 0.32 - halfWidth * Math.sin(roll),
      x = halfWidth * (Math.cos(roll) - 1)
    front.setLocalPosition(x, y, 0)
    back.setLocalPosition(x, y, 0)
    front.setLocalEulerAngles(b.pitch * deg, 0, (b.roll - roll) * deg)
    back.setLocalEulerAngles(b.pitch * deg, 0, (b.rearRoll - roll) * deg)
    frontSpace.invert(front.getWorldTransform())
    rearSpace.invert(back.getWorldTransform())
    exhaust(run.ticks / 120, run.stop === 0 ? 0.087 * (1 - smooth(Math.abs(b.speed) / 4)) : 0)
    if (bend !== previousBend || roll !== previousRoll) {
      const a = Math.sin(bend),
        c = Math.cos(bend) - 1,
        s = Math.sin(roll) * 32,
        t = (Math.cos(roll) - 1) * 2048
      for (const f of folds)
        if (f) {
          f.setWeight(0, a)
          f.setWeight(1, c)
          f.setWeight(2, s)
          f.setWeight(3, t)
          f.setWeight(4, s * a)
          f.setWeight(5, s * c)
          f.setWeight(6, t * a)
          f.setWeight(7, t * c)
        }
      previousBend = bend
      previousRoll = roll
    }
    for (let i = 0; i < doors.length; i++) {
      const open = run.doors & (i < 2 ? 1 : 2) ? run.door : 0
      doors[i]?.setLocalEulerAngles(0, (i % 2 ? 90 : -90) * open, 0)
    }
    for (let i = 0; i < wheels.length; i++) {
      const wheel = wheels[i],
        right = i % 2
      if (!wheel) continue
      wheel.setLocalEulerAngles(((right ? -1 : 1) * run.travel * deg) / 0.49, 0, 0)
      if (i < 2) wheel.parent?.setLocalEulerAngles(0, (right ? 0 : 180) - b.steer * deg, 0)
    }
    steering.setLocalEulerAngles(0, 0, -18 * b.steer * deg)
    speed.setLocalEulerAngles(0, 0, (2.13 - (4.26 * Math.abs(b.speed) * 3.6) / 120) * deg)
    rpm.setLocalEulerAngles(0, 0, (2.13 - (4.26 * revs(run)) / 3000) * deg)
    kneel.setLocalEulerAngles(-7 * run.kneel, 0, 2.3 * run.kneel)
    latch.setLocalEulerAngles(-7 * run.door, 0, 2.3 * run.door)
    d.enabled = b.speed > 0
    n.enabled = !b.speed
    if (d.enabled) d.setLocalPosition(0, -0.32, 0)
    operator(run, cab)
    const driverEye = fittings.update(run, cab, waiting, pitch, aft)
    return saloon ? back.getWorldTransform().transformPoint(gallery, saloonEye) : driverEye
  }
  return { model, front, back, update, trace: fittings.trace }
}
