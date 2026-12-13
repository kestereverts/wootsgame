import { type Application, BoundingBox, Mesh, Vec3 } from 'playcanvas'
import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { doorZ, homeDoor } from '../simulation/passengers.ts'
import { elevation, smooth, stops } from '../simulation/streets.ts'
import { Batch, draw, shade } from '../world/mesh.ts'
import type { Contacts } from './contact.ts'
import type { fleet } from './fleet.ts'
import type { CityLight } from './sun.ts'

type Rig = ReturnType<typeof fleet>
type Rider = BusView['passengers']['riders'][number]
const colours = [0x3f695f, 0x762e35, 0xf0d4ae, 0xae6d35, 0x203545, 0x69667b, 0x415871, 0x6a4839]
const skins = [0xe8a97a, 0x9c5e40, 0xc28357, 0xffccb0, 0x83533c, 0xe89c70]
const hair = [0x382824, 0x74513d, 0xc8b48f, 0x2d2726, 0x38241e, 0x302722, 0xb68449]
function ring(b: Batch, c: number, sections: number[][], steps = 9) {
  let prev = -1
  for (const [x = 0, y = 0, z = 0, w = 0, d = 0] of sections) {
    const first = b.p.length / 3
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      b.point([x + w * Math.cos(a), y, z + d * Math.sin(a)], shade(c, 0.94 + 0.06 * Math.cos(a * 2)))
    }
    if (prev >= 0)
      for (let i = 0; i < steps; i++) {
        const j = (i + 1) % steps
        b.indices.push(prev + i, first + i, prev + j, first + i, first + j, prev + j)
      }
    else for (let j = 2; j < steps; j++) b.indices.push(first, first + j - 1, first + j)
    prev = first
  }
  for (let j = 2; j < steps; j++) b.indices.push(prev, prev + j, prev + j - 1)
}

function readHead(bytes: ArrayBuffer) {
  const data = new DataView(bytes)
  const vertices = data.getUint16(4, true),
    triangles = data.getUint16(6, true)
  if (data.getUint32(0) !== 0x46414345 || bytes.byteLength !== 8 + (vertices + triangles) * 6)
    throw new Error('Missing passenger geometry')
  return { v: new Int16Array(bytes, 8, vertices * 3), indices: new Uint16Array(bytes, 8 + vertices * 6) }
}

function face(b: Batch, id: number, skin: number, hair: number, mesh: ReturnType<typeof readHead>) {
  const w = 0.936 + (id % 4) * 0.036,
    h = 1.006 + ((id % 5) - 2) * 0.027
  const base = b.p.length / 3,
    beard = id % 5 === 0
  for (let j = 0; j < mesh.v.length; j += 3) {
    const x = (mesh.v[j] ?? 0) * 0.0001,
      y = (mesh.v[j + 1] ?? 0) * 0.0001,
      z = (mesh.v[j + 2] ?? 0) * 0.0001
    const side = Math.abs(x)
    const lip = y < -0.062 && y > -0.088 && side < 0.036 && z < -0.114
    const chin = beard && y < -0.084 + 0.39 * side && z < -0.059
    const brow = y > 0.014 && y < 0.031 && side < 0.062 && side > 0.017 && z < -0.09
    const cheek = side > 0.032 && z < -0.067 && y < -0.018 && y > -0.055
    const scalp = y > 0.075 - 0.41 * Math.max(0, z + 0.073) - 0.164 * side + 0.006 * Math.sin(58 * x + id)
    const tone = lip ? shade(skin, 0.729) : chin || brow || scalp ? hair : cheek ? shade(skin, 1.083) : skin
    b.point([x * w, 1.608 + y * h, z - 0.009], tone)
  }
  for (const i of mesh.indices) b.indices.push(base + i)
  for (const s of [-1, 1]) {
    const x = s * 0.034 * w
    b.pole(0xe6ccaa, [x - 0.012, 1.608, -0.116], [x + 0.012, 1.608, -0.116], 0.007, 0.008, 6)
    b.box(0x302320, x, 1.608, -0.125, 0.009, 0.011, 0.007)
    b.box(hair, x, 1.631, -0.116, 0.038, 0.007, 0.008)
    if (id % 7 === 1) {
      b.box(0x493932, x, 1.609, -0.132, 0.055, 0.029, 0.006)
      b.pole(0x493932, [x + s * 0.024, 1.617, -0.131], [s * 0.082, 1.618, -0.003], 0.003, 0.003, 4)
    }
  }
  if (id % 7 === 1) b.box(0x604829, 0, 1.617, -0.137, 0.023, 0.005, 0.009)
  if (beard) {
    ring(
      b,
      hair,
      [
        [0, 1.44, -0.074, 0.039, 0.037],
        [0, 1.496, -0.066, 0.072, 0.062],
        [0, 1.527, -0.06, 0.076, 0.067],
      ],
      9,
    )
    b.box(hair, 0, 1.552, -0.136, 0.056, 0.014, 0.013)
  }
  const style = id % 4
  ring(
    b,
    hair,
    [
      [0, 1.646, 0.006, 0.087 * w, 0.104],
      [0, 1.708, -0.004, 0.095 * w, 0.107],
      [0.008 * style, 1.752 + style * 0.005, 0.016, 0.063 * w, 0.071],
    ],
    11,
  )
  if (style === 0) {
    ring(
      b,
      hair,
      [
        [0, 1.571, 0.109, 0.041, 0.046],
        [0, 1.646, 0.126, 0.069, 0.076],
        [0, 1.713, 0.11, 0.052, 0.041],
      ],
      8,
    )
  } else if (id % 3 === 0) {
    ring(
      b,
      hair,
      [
        [0, 1.412, 0.077, 0.102 * w, 0.063],
        [0, 1.596, 0.058, 0.103 * w, 0.076],
        [0, 1.701, 0.041, 0.093 * w, 0.089],
      ],
      10,
    )
  } else if (style === 1) {
    for (const s of [-1, 1])
      b.pole(hair, [s * 0.071, 1.628, -0.018], [s * 0.055, 1.737, -0.013], 0.027, 0.047, 7)
  }
}

function figure(b: Batch, id: number, head: ReturnType<typeof readHead>) {
  const baker = id <= 8
  const apron = baker && (id === 1 || id === 4 || id === 7),
    late = id > 8 && id <= 24
  const bakerCloth = [0xe9dac7, 0xf5ebca, 0x546371, 0x8c534c, 0x45736e, 0x354858, 0xffddb4, 0x7d583d]
  const skin = skins[id % skins.length] ?? 0xcc986e
  const coat = baker ? (bakerCloth[id - 1] ?? 0x566976) : (colours[id % 8] ?? 0xa36533)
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
  if (apron) {
    ring(
      b,
      0xf5e2ce,
      [
        [0, 1.673, 0, 0.113, 0.132],
        [0, 1.711, 0, 0.117, 0.136],
      ],
      9,
    )
    ring(
      b,
      0xf6e9d8,
      [
        [0, 1.681, 0, 0.115, 0.137],
        [0, 1.777, 0, 0.139, 0.161],
        [0, 1.828, 0, 0.118, 0.123],
      ],
      10,
    )
    b.box(0xe4d6c6, 0, 1.014, -0.141, 0.267, 0.37, 0.017, 0, 0.74)
    b.box(0xc5ac91, 0, 0.963, -0.155, 0.187, 0.076, 0.008)
    b.box(0x98603f, 0, 1.126, -0.152, 0.089, 0.059, 0.01)
  } else if (late && id % 3 === 1) {
    const scarf = id % 2 ? 0xf9bd53 : 0xb43436
    ring(
      b,
      scarf,
      [
        [0, 1.383, -0.01, 0.12, 0.125],
        [0, 1.44, 0.001, 0.137, 0.129],
        [0, 1.478, 0, 0.101, 0.09],
      ],
      10,
    )
    b.box(scarf, 0.071, 1.264, -0.141, 0.079, 0.335, 0.043, 0.041, 0.72)
    ring(
      b,
      shade(scarf, 0.83),
      [
        [0, 1.666, 0, 0.114, 0.139],
        [0, 1.711, 0, 0.139, 0.133],
        [0, 1.797, 0.012, 0.063, 0.096],
      ],
      9,
    )
  } else if (id >= 31 && id % 2 === 0) {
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
    if (s < 0 && id === 1) {
      for (let j = 0; j < 3; j++)
        b.box(
          j === 1 ? 0xb9c3be : 0xf9eedf,
          x - 0.037,
          0.909,
          -0.138 - j * 0.023,
          0.183,
          0.163,
          0.052,
          0.04,
          0.9,
        )
    }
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
function meshCrowd(app: Application, m: CityLight, figures: Figure[], b: Batch) {
  const source = b.mesh(app)
  const normals: number[] = []
  source.getNormals(normals)
  source.destroy()
  const vertices = new Float32Array(b.p.length)
  const ns = new Float32Array(normals.length)
  const coords = new Float32Array(b.p)
  const indices = new Uint32Array(b.indices)
  const active = new Uint32Array(indices.length)
  const visible = figures.map(() => false)
  const model = new Mesh(app.graphicsDevice)
  model.clear(true, false)
  model.setPositions(vertices)
  model.setNormals(ns)
  model.setColors32(b.colors)
  model.setIndices(b.indices)
  model.update()
  const entity = draw(app, 'Early shift', model, m.solid, true)
  const mi = entity.render?.meshInstances[0]
  if (!mi) throw new Error('Empty passenger mesh')
  const bounds = new BoundingBox(new Vec3(), new Vec3(98, 7, 98))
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
      const carrying = person.id === 1 && side === -1
      const elbow = arm + 0.214 + 0.636 * sit + (carrying ? 1.218 * (1 - sit) : 0)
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
    for (let i = 0; i < figures.length; i++) {
      const p = figures[i],
        pose = poses[i]
      if (!p || !pose) continue
      const on = pose.y > -80 && Math.hypot(pose.x - run.x, pose.z - run.z) < 87
      if (on) rig(p, pose)
      if (visible[i] !== on) {
        changed = true
        visible[i] = on
      }
    }
    if (changed) {
      let count = 0,
        start = 0
      for (let i = 0; i < figures.length; i++) {
        const end = figures[i]?.lastIndex ?? start
        if (visible[i]) for (let j = start; j < end; j++) active[count++] = indices[j] ?? 0
        start = end
      }
      model.setIndices(active)
      model.update(undefined, false)
      const primitive = model.primitive[0]
      if (primitive) primitive.count = count
    }
    bounds.center.set(run.x, elevation(run.x, run.z), run.z)
    mi?.setCustomAabb(bounds)
    model.setPositions(vertices)
    model.setNormals(ns)
    model.update(undefined, false)
  }
  return { entity, update }
}

const local = new Vec3()
function aboard(pose: Pose, fleet: Rig, run: BusView, x: number, z: number, yaw: number, raised = 0) {
  const section = z <= 0 ? fleet.front : fleet.back
  local.set(x, raised, z)
  section.getWorldTransform().transformPoint(local, local)
  pose.x = local.x
  pose.y = local.y
  pose.z = local.z
  pose.h = (z <= 0 ? run.body.h : run.body.tail) + yaw
}

function passenger(pose: Pose, seat: Vec3, r: Rider, bus: BusView, rig: Rig) {
  const t = bus.ticks
  pose.stride = t * 0.0561 + r.seat * 1.214
  pose.lean = -bus.body.pitch * 2 - 0.037 + 0.009 * Math.sin(pose.stride * 0.198)
  pose.sit = pose.walk = pose.sway = 0
  pose.turn = 0.061 * Math.cos(pose.stride * 0.089)
  const exiting = r.event === r.leave
  if (bus.stop < r.board || (bus.stop > r.leave && (!exiting || t - r.end > 760))) {
    pose.y = -500
    return
  }
  const stop = stops[r.event < 0 ? r.board : r.event]
  if (!stop) {
    pose.y = -500
    return
  }
  const door = r.door || homeDoor(r.seat)
  const forward = doorZ(door)
  const near = r.start > 0 ? t - r.start : -9999
  const end = t - r.end
  const seatYaw = r.seat >= 17 && r.seat <= 24 ? Math.PI / 2 : 0
  const localTime = exiting ? -near : end
  if (r.start && localTime >= r.walk) {
    pose.sit = 1
    const since = t - Math.max(bus.horn, bus.reply) - r.rank * 2
    const look = bus.horn || bus.reply ? smooth(since / 38) * (1 - smooth((since - 187) / 104)) : 0
    pose.turn += look * (seatYaw ? -1.27 : -0.826)
    pose.sway = (seat.z > 0 ? bus.body.rearG : bus.body.sideG) * (r.seat === 1 ? 0.593 : -0.177)
    aboard(pose, rig, bus, seat.x, seat.z, seatYaw, seat.y - 0.38)
    return
  }
  const c = Math.cos(stop.h),
    s = Math.sin(stop.h)
  if ((!exiting && near < 0) || (exiting && end >= 0)) {
    const approach = r.approach ? Math.max(0, 1 + near / r.approach) : 0
    const onward = bus.stop === 3 ? smooth((end - 115) / 308) * (0.73 + 0.777 * (r.seat % 4)) : 0
    const side = exiting
      ? 0.36 + smooth(end / 111) * (0.47 + 0.247 * (r.rank % 3)) + onward
      : r.pavement + (0.36 - r.pavement) * approach
    const sign = door === 1 ? 1 : -1
    const along = exiting
      ? r.landing + sign * end * (0.01086 + 0.00112 * (r.seat % 4))
      : r.waiting + (r.landing - r.waiting) * approach
    pose.x = stop.kerb.x + side * c + along * s
    pose.z = stop.kerb.z + side * s - along * c
    pose.y = elevation(pose.x, pose.z) + (along > 18 || along < -18 ? 0.155 : stop.height)
    const direction = exiting
      ? sign === 1
        ? 0
        : Math.PI
      : Math.atan2(0.36 - r.pavement, r.landing - r.waiting)
    const turn = exiting ? smooth(end / 36) : smooth(approach * 6) * smooth((1 - approach) * 6)
    const initial = exiting
      ? Math.PI * 0.5
      : -Math.PI * 0.5 +
        (0.267 * Math.cos(r.rank * 2.731) + 0.128 * Math.sin(pose.stride * 0.091)) * (1 - approach)
    pose.h = stop.h + initial + (direction - initial) * turn
    pose.walk = exiting ? 1 : smooth(approach * 7)
    return
  }
  if (near >= 0 && end < 0) {
    const fraction = near / (r.end - r.start)
    const amount = exiting ? 1 - fraction : fraction
    aboard(pose, rig, bus, 0.385, -forward, exiting ? Math.PI / 2 : -Math.PI / 2)
    pose.x += (stop.kerb.x + 0.36 * c + r.landing * s - pose.x) * (1 - amount)
    pose.z += (stop.kerb.z + 0.36 * s - r.landing * c - pose.z) * (1 - amount)
    const ground = elevation(stop.kerb.x, stop.kerb.z)
    if (r.gap > 0.56) {
      // Step down off the pavement before stepping up into a bus parked wide.
      const travelled = amount * (0.36 + r.gap + 0.89)
      const pavement = 1 - smooth((travelled - 0.16) / 0.4)
      const floor = smooth((travelled - 0.36 - r.gap + 0.3) / 0.6)
      pose.y = ground + stop.height * pavement + (pose.y - ground) * floor
    } else {
      pose.y += (ground + stop.height - pose.y) * (1 - smooth(amount * 2.1 - 0.158))
    }
    pose.walk = 1
    pose.lean = -0.069 * Math.sin(Math.PI * amount)
    return
  }
  const arc = Math.max(0, localTime / r.walk) * (1.11 + Math.abs(seat.z + forward))
  const easeIn = smooth(arc / 0.414),
    easeOut = smooth((r.walk - localTime) / 67)
  const step = Math.max(0, Math.min(1, (arc - 0.392) / Math.abs(seat.z + forward)))
  const intoSeat = 1 - easeOut
  const tx = 0.385 * (1 - easeIn) + seat.x * intoSeat
  const tz = -forward + (seat.z + forward) * step
  const yaw = seat.z + forward < 0 ? 0 : Math.PI
  pose.sit = smooth((intoSeat - 0.362) / 0.638)
  pose.walk = easeOut
  pose.lean -= 0.124 * Math.sin(intoSeat * Math.PI)
  const turn =
    (exiting ? Math.PI / 2 : -Math.PI / 2) * (1 - easeIn) + (exiting ? yaw - Math.PI : yaw) * easeIn
  aboard(
    pose,
    rig,
    bus,
    tx,
    tz,
    turn * easeOut + seatYaw * intoSeat,
    smooth((tz - 5.24) / 0.78) * 0.729 + 0.03 * intoSeat,
  )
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

export function crowd(
  app: Application,
  m: CityLight,
  rig: Rig,
  run: BusView,
  occlusion: Contacts,
  bytes: ArrayBuffer,
) {
  const b = new Batch()
  const head = readHead(bytes)
  const riders = run.passengers.riders.map((r, i) => {
    const chair = rig.model.findByName(`Seat ${String(r.seat).padStart(2, '0')}`)
    if (!chair) throw new Error('Unassigned seat')
    const seat = chair.getLocalPosition().clone()
    if (r.seat === 17 || r.seat === 18) seat.x += 0.22
    return { r, seat, pose: stance(), figure: figure(b, i + 1, head) }
  })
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
      const { r, pose } = item
      passenger(pose, item.seat, r, run, rig)
      if (
        pose.y > -80 &&
        !pose.sit &&
        Math.hypot(run.x - pose.x, run.z - pose.z) < 45 &&
        (r.event < 0 ||
          (r.event === r.board && run.ticks < r.start) ||
          (r.event === r.leave && run.ticks >= r.end))
      ) {
        occlusion.place(pose.x, pose.y + 0.013, pose.z, pose.h, 0.361, 0.442, 0.687)
      }
    }
    streetLife(pavement, run, occlusion)
    cluster.update(poses, run)
  }
}
