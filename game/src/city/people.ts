import {
  type AppBase,
  BoundingBox,
  calculateNormals,
  Mesh,
  SEMANTIC_NORMAL,
  SEMANTIC_POSITION,
  Vec3,
} from 'playcanvas'
import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { elevation, smooth } from '../simulation/streets.ts'
import { face, readHead, ring } from '../world/faces.ts'
import { Batch, draw, shade } from '../world/mesh.ts'
import type { Contacts } from './contact.ts'
import type { fleet } from './fleet.ts'
import { isBaker } from './footprints.ts'
import { passengerModel } from './passenger-model.ts'
import { RiderRig } from './rider-rig.ts'
import type { CityLight } from './sun.ts'

type Rig = Awaited<ReturnType<typeof fleet>>
const colours = [0x3f695f, 0x762e35, 0xf0d4ae, 0xae6d35, 0x203545, 0x69667b, 0x415871, 0x6a4839]
const skins = [0xe8a97a, 0x9c5e40, 0xc28357, 0xffccb0, 0x83533c, 0xe89c70]
const hair = [0x382824, 0x74513d, 0xc8b48f, 0x2d2726, 0x38241e, 0x302722, 0xb68449]
function figure(b: Batch, id: number, head: ReturnType<typeof readHead>) {
  const skin = skins[id % skins.length] ?? 0xcc986e
  const coat = colours[id % 8] ?? 0xa36533
  const top = hair[id % hair.length] ?? 0x422a21
  const jeans = id % 3 === 0 ? 0x403333 : 0x253342
  const sections: number[] = []
  const end = () => sections.push(b.p.length)
  const start = b.p.length
  const shoulder = id % 2 === 1 ? 0.167 : 0.184
  ring(b, coat, [
    [0, 0.809, 0, 0.165, 0.131],
    [0, 0.952, 0, 0.157, 0.117],
    [0, 1.08, -0.013, 0.152, 0.11],
    [0, 1.29, -0.018, shoulder, 0.132],
    [0, 1.38, 0, shoulder + 0.013, 0.105],
    [0, 1.441, 0, 0.087, 0.081],
  ])
  ring(
    b,
    skin,
    [
      [0, 1.39, 0, 0.063, 0.061],
      [0, 1.516, -0.011, 0.066, 0.071],
    ],
    7,
  )
  face(b, id, skin, top, head)
  b.box(shade(coat, 0.6), 0, 1.136, -0.134, 0.024, 0.559, 0.019)
  for (let j = 0; j < 4; j++) b.box(0xc7ab85, 0.01, 1.04 + j * 0.083, -0.146, 0.014, 0.014, 0.007)
  ring(
    b,
    shade(coat, 0.7),
    [
      [0, 0.864, 0, 0.166, 0.134],
      [0, 0.895, 0, 0.166, 0.134],
    ],
    9,
  )
  for (const s of [-1, 1])
    b.pole(shade(coat, 0.784), [0.055 * s, 1.366, -0.118], [0.083 * s, 1.413, -0.034], 0.036, 0.025, 4)
  if (id % 2 === 0) {
    ring(b, shade(coat, 0.722), [
      [0, 1.681, -0.021, 0.133, 0.154],
      [0, 1.728, 0, 0.119, 0.13],
      [0, 1.776, 0.046, 0.067, 0.088],
    ])
    b.box(0x4a3830, 0.135, 0.927, 0.058, 0.189, 0.246, 0.239, 0.046)
    b.pole(0x4a352a, [-0.139, 1.41, -0.09], [0.151, 1.045, -0.146], 0.019, 0.024, 5)
  } else if (id % 3 === 2) {
    b.box(0x633f31, 0, 1.157, 0.159, 0.265, 0.368, 0.155, 0, 0.9)
    b.box(0x7e5439, 0, 1.236, 0.248, 0.273, 0.126, 0.041, 0, 0.881)
    b.box(0xe1b875, 0, 1.169, 0.271, 0.039, 0.037, 0.013)
    for (const s of [-1, 1])
      b.pole(0x493128, [s * 0.115, 1.385, -0.082], [s * 0.105, 1.053, -0.122], 0.018, 0.021, 5)
  } else if (id % 4 === 0) {
    b.pole(top, [0, 1.609, 0.077], [0, 1.336, 0.125], 0.076, 0.042, 7)
  } else {
    b.box(0xe9ae54, 0, 1.36, -0.108, 0.068, 0.123, 0.048, 0, 1.9)
  }
  end()
  for (const s of [-1, 1]) {
    const x = s * (shoulder + 0.019)
    ring(
      b,
      coat,
      [
        [x, 1.036, -0.006, 0.057, 0.063],
        [x, 1.299, 0, 0.073, 0.079],
        [x, 1.37, 0, 0.036, 0.046],
      ],
      7,
    )
    end()
    ring(
      b,
      shade(coat, 0.948),
      [
        [x, 0.837, -0.01, 0.047, 0.05],
        [x, 1.053, 0, 0.06, 0.062],
      ],
      7,
    )
    b.box(shade(coat, 0.715), x, 0.861, -0.012, 0.094, 0.035, 0.114)
    b.pole(skin, [x, 0.865, -0.012], [x, 0.763, -0.02], 0.041, 0.033, 6)
    end()
    ring(
      b,
      jeans,
      [
        [s * 0.092, 0.479, 0, 0.067, 0.076],
        [s * 0.092, 0.697, 0, 0.077, 0.091],
        [s * 0.092, 0.907, 0, 0.086, 0.092],
      ],
      7,
    )
    end()
    ring(
      b,
      jeans,
      [
        [s * 0.092, 0.084, 0, 0.058, 0.072],
        [s * 0.092, 0.307, 0, 0.068, 0.074],
        [s * 0.092, 0.493, 0, 0.066, 0.076],
      ],
      7,
    )
    end()
    ring(
      b,
      0x322622,
      [
        [s * 0.092, 0.022, -0.042, 0.073, 0.131],
        [s * 0.092, 0.071, -0.042, 0.074, 0.127],
        [s * 0.092, 0.133, -0.006, 0.058, 0.074],
      ],
      8,
    )
    ring(
      b,
      0x151519,
      [
        [s * 0.092, 0.001, -0.043, 0.073, 0.134],
        [s * 0.092, 0.03, -0.043, 0.074, 0.133],
      ],
      8,
    )
    end()
  }
  return { id, start, sections, lastIndex: b.indices.length }
}

type Figure = ReturnType<typeof figure>
type Pose = {
  x: number
  y: number
  z: number
  h: number
  walk: number
  sit: number
  lean: number
  stride: number
  turn: number
  sway: number
}
function stance(): Pose {
  return { x: 0, y: 0, z: 0, h: 0, walk: 0, sit: 0, lean: 0, stride: 0, turn: 0, sway: 0 }
}
function meshCrowd(
  app: AppBase,
  m: CityLight,
  figures: (Figure | ReturnType<typeof passengerModel>)[],
  b: Batch,
) {
  const normals = calculateNormals(b.p, b.indices)
  const coords = new Float32Array(b.p)
  const indices = new Uint32Array(b.indices)
  const active = new Uint32Array(indices.length)
  const visible = figures.map(() => false)
  const model = new Mesh(app.graphicsDevice)
  model.clear(true, true)
  model.setPositions(coords)
  model.setNormals(normals)
  model.setColors32(b.colors)
  model.setIndices(b.indices)
  model.update()
  // Mesh.update uploads the whole vertex buffer. Keep its non-interleaved
  // storage and send only contiguous runs of visible poses via ranged unlock.
  const buffer = model.vertexBuffer
  const memory = buffer.lock()
  const array = ArrayBuffer.isView(memory) ? memory.buffer : memory
  const base = ArrayBuffer.isView(memory) ? memory.byteOffset : 0
  const stream = (name: string) => {
    const element = buffer.format.elements.find((e) => e.name === name)
    if (element?.stride !== 12) throw new Error('Invalid crowd vertex layout')
    return new Float32Array(array, base + element.offset, coords.length)
  }
  const vertices = stream(SEMANTIC_POSITION),
    ns = stream(SEMANTIC_NORMAL)
  function upload(start: number, end: number) {
    const offset = start * Float32Array.BYTES_PER_ELEMENT
    const bytes = (end - start) * Float32Array.BYTES_PER_ELEMENT
    buffer.unlock(vertices.byteOffset - base + offset, bytes)
    buffer.unlock(ns.byteOffset - base + offset, bytes)
  }
  const entity = draw(app, 'Early shift', model, m.passengers, true)
  const mi = entity.render?.meshInstances[0]
  if (!mi) throw new Error('Empty passenger mesh')
  const bounds = new BoundingBox(new Vec3(), new Vec3(98, 7, 98))
  let count = 0
  function rig(person: Figure, pose: Pose) {
    const { sit, h, lean, stride, walk } = pose
    const c = Math.cos(h),
      s = Math.sin(h)
    const headCos = Math.cos(h + pose.turn),
      headSin = Math.sin(h + pose.turn)
    const scale = 1 + (((person.id * 7) % 11) - 5) * 0.016
    const lift = 0.894 - 0.418 * sit - walk * (0.049 - 0.015 * Math.cos(stride * 2))
    let begin = person.start
    let thigh = 0,
      shin = 0,
      foot = 0,
      arm = 0
    for (let i = 0; i < 11; i++) {
      const limit = person.sections[i] ?? begin
      const part = (i - 1) % 5,
        side = i > 5 ? 1 : -1
      const upper = part === 0,
        lower = part === 1,
        leg = part === 2,
        knee = part === 3,
        shoe = part === 4
      if (upper) {
        const cycle = (stride / (2 * Math.PI) + (side === 1 ? 0.5 : 0)) % 1
        const stretch = cycle < 0.5 ? 0 : Math.sin(Math.PI * (cycle - 0.5) * 2)
        const forward = walk * 0.286 * (cycle < 0.5 ? 1 - cycle * 4 : -Math.cos(2 * Math.PI * (cycle - 0.5)))
        const height = lift - 0.09 + 0.418 * sit - walk * stretch * 0.101
        const length = Math.hypot(height, forward)
        thigh =
          Math.atan2(forward, height) +
          Math.acos(Math.min(1, (length * length + 0.414 ** 2 - 0.39 ** 2) / (0.828 * length)))
        shin = Math.atan2(forward - 0.414 * Math.sin(thigh), height - 0.414 * Math.cos(thigh))
        thigh = thigh * (1 - sit) + 1.474 * sit
        shin = shin * (1 - sit) - 0.123 * sit
        foot = walk * stretch * 0.164 * Math.cos(cycle * 6.283)
        arm = 0.36 * sit - forward * 1.12 + 0.043 * side
      }
      const elbow = arm + 0.214 + 0.636 * sit
      const tilt = leg ? thigh : knee ? shin : shoe ? foot : upper ? arm : lower ? elbow : lean
      const sin = Math.sin(tilt),
        cos = Math.cos(tilt)
      const pivot = upper ? 1.32 : lower ? 1.045 : knee ? 0.48 : shoe ? 0.09 : 0.894
      const dy =
        lift +
        (upper || lower ? 0.426 * Math.cos(lean) : 0) -
        (knee || shoe ? 0.414 * Math.cos(thigh) : 0) -
        (shoe ? 0.39 * Math.cos(shin) : 0) -
        (lower ? 0.275 * Math.cos(arm) : 0)
      const dz =
        (upper || lower ? 0.426 * Math.sin(lean) : 0) -
        (knee || shoe ? 0.414 * Math.sin(thigh) : 0) -
        (shoe ? 0.39 * Math.sin(shin) : 0) -
        (lower ? 0.275 * Math.sin(arm) : 0)
      for (let j = begin; j < limit; j += 3) {
        const x = coords[j] ?? 0,
          y = (coords[j + 1] ?? 0) - pivot,
          z = coords[j + 2] ?? 0
        const px = x * scale,
          py = (dy + cos * y - sin * z) * scale,
          pz = (dz + sin * y + cos * z) * scale
        const glance = i === 0 && y > 0.585
        const gazeX = glance ? headCos : c,
          gazeZ = glance ? headSin : s
        const sway = pose.sway * Math.max(0, py - lift)
        vertices[j] = pose.x + px * gazeX - pz * gazeZ + sway * c
        vertices[j + 1] = pose.y + py
        vertices[j + 2] = pose.z + px * gazeZ + pz * gazeX + sway * s
        const a = normals[j] ?? 0,
          u = normals[j + 1] ?? 0,
          v = normals[j + 2] ?? 0
        const depth = sin * u + cos * v
        ns[j] = a * gazeX - depth * gazeZ
        ns[j + 1] = cos * u - sin * v
        ns[j + 2] = a * gazeZ + depth * gazeX
      }
      begin = limit
    }
  }
  function update(poses: Pose[], run: BusView) {
    let changed = false
    let first = -1
    for (let i = 0; i < figures.length; i++) {
      const p = figures[i],
        pose = poses[i]
      if (!p || !pose) continue
      const on = pose.y > -80 && Math.hypot(pose.x - run.x, pose.z - run.z) < 87
      if (on) {
        if (first < 0) first = p.start
        if ('animate' in p) p.animate(coords, normals, vertices, ns)
        else rig(p, pose)
      } else if (first >= 0) {
        upload(first, p.start)
        first = -1
      }
      if (visible[i] !== on) {
        changed = true
        visible[i] = on
      }
    }
    if (first >= 0) upload(first, coords.length)
    if (changed) {
      count = 0
      let start = 0
      for (let i = 0; i < figures.length; i++) {
        const end = figures[i]?.lastIndex ?? start
        if (visible[i]) for (let j = start; j < end; j++) active[count++] = indices[j] ?? 0
        start = end
      }
      model.setIndices(active, count)
      model.update(undefined, false)
      const primitive = model.primitive[0]
      if (primitive) primitive.count = count
    }
    bounds.center.set(run.x, elevation(run.x, run.z), run.z)
    mi?.setCustomAabb(bounds)
  }
  return { entity, update }
}

type Footpath = readonly [number, number, number, number, number?]
const walks: Footpath[] = [
  [-8.41, 105, -8.41, 145],
  [-8.212, 44, -8.212, 86],
  [-8.82, 76, -8.82, 31],
  [-56.43, -177, -56.43, -131],
  [-55.96, -128, -55.96, -159],
  [-56.17, -273, -56.17, -206],
  [-39.49, -249, -39.49, -304],
  [-21.74, -212.71, -4.76, -212.71],
  [98, -260.93, 202, -260.93],
  [289, -247.18, 205, -247.18],
  [315, -260.93, 251, -260.93],
  [377, -262.34, 459, -262.34],
  [441, -245.41, 383, -245.41],
  [543.41, -139, 543.41, -181],
  [516.83, -83, 516.83, -116, -0.143],
  [543.38, -23, 543.38, -124],
  [543.02, -39, 543.02, 6],
  [646.42, 162, 646.42, 211],
  [663.34, 198, 663.34, 164],
  [547, 264.5, 592, 264.5],
  [489.716, 317, 489.716, 368],
  [506.225, 354, 506.225, 306],
  [545, 402.61, 635, 402.61, 0.14],
  [578, 400, 611, 400, 0.14],
  [659, 403.52, 577, 403.52, 0.14],
  [600, 427.968, 569, 427.968, 0.15],
  [561, 434.264, 646, 434.264, 0.15],
  [665, 432.24, 574, 432.24, 0.15],
  [592, 394.27, 624, 394.27, 0.14],
  [613.92, 402.18, 666.53, 402.18, 0.14],
]
function streetLife(people: Pose[], bus: BusView, shadows: Contacts) {
  for (const p of people) p.y = -500
  const t = bus.ticks / hz
  for (let i = 0; i < walks.length; i++) {
    const path = walks[i]
    if (!path) continue
    const [a, b, c, d, base = 0.16] = path
    const distance = Math.hypot(c - a, d - b)
    const speed = 0.901 + 0.12 * (i % 5)
    const time = (i * 0.373 + (t * speed) / distance) % 2
    const fraction = time > 1 ? 2 - time : time
    const x = a + (c - a) * fraction,
      z = b + (d - b) * fraction
    if (Math.abs(x - bus.x) > 91 || Math.abs(z - bus.z) > 91) continue
    const who = people[i % people.length]
    if (!who) break
    who.x = x
    who.z = z
    who.y = elevation(x, z) + base
    who.stride = t * speed * 4.596 + i
    who.h =
      Math.atan2(c - a, b - d) +
      Math.PI *
        (smooth((time - 0.964) * 13.89) -
          0.5 * (1 - smooth(time * 27.78)) +
          0.5 * smooth((time - 1.964) * 27.78))
    who.walk = 0.787 + speed * 0.103
    who.lean = -0.045
    shadows.place(x, who.y + 0.012, z, who.h, 0.318, 0.483, 0.654)
  }
}

export async function crowd(
  app: AppBase,
  m: CityLight,
  rig: Rig,
  run: BusView,
  occlusion: Contacts,
  bytes: ArrayBuffer,
  next?: () => Promise<void>,
) {
  const b = new Batch()
  const head = readHead(bytes)
  function makeRider(r: BusView['passengers']['riders'][number]) {
    const chair = rig.model.findByName(`Seat ${String(r.seat).padStart(2, '0')}`)
    if (!chair) throw new Error('Unassigned seat')
    const seat = chair.getLocalPosition().clone()
    if (r.seat === 17 || r.seat === 18) seat.x += 0.207
    const body = new RiderRig(r)
    return {
      r,
      seat,
      pose: stance(),
      body,
      figure: passengerModel(b, head, body),
    }
  }
  const riders: ReturnType<typeof makeRider>[] = []
  for (const r of run.passengers.riders) {
    riders.push(makeRider(r))
    if (next && riders.length % 4 === 0) await next()
  }
  const baker = riders.find((item) => isBaker(item.r))?.body
  if (!baker) throw new Error('Missing early shift worker')
  const pavement = Array.from({ length: 11 }, stance)
  const cluster = meshCrowd(
    app,
    m,
    [...riders.map((x) => x.figure), ...pavement.map((_, i) => figure(b, 31 + i, head))],
    b,
  )
  const poses = [...riders.map((x) => x.pose), ...pavement]
  return () => {
    for (const item of riders) {
      const { r, pose, body } = item
      body.update(run, r, rig, item.seat, occlusion)
      const p = body.pelvis.origin
      pose.x = p.x
      pose.y = body.path.visible ? p.y : -500
      pose.z = p.z
    }
    streetLife(pavement, run, occlusion)
    cluster.update(poses, run)
    return baker
  }
}
