import { railX, railZ } from '../city/timetable.ts'
import { halfWidth } from '../simulation/articulation.ts'
import type { BusView } from '../simulation/bus.ts'
import { doorZ, frontDoor, rearDoor } from '../simulation/passengers.ts'
import { bridgeEnd, bridgeStart, bridgeZ, elevation, smooth } from '../simulation/streets.ts'
import type { Ears } from './spatial.ts'

type Building = {
  face: { x: number; z: number }
  h: number
  ground: number
  width: number
  depth: number
  floors: number
  bakery: boolean
}

type Wall = {
  x: number
  z: number
  c: number
  s: number
  half: number
  depth: number
  top: number
}

const district = new WeakMap<BusView, Wall[]>()

export function recordWalls(service: BusView) {
  const walls: Wall[] = []
  district.set(service, walls)
  return ({ face, h, ground, width, depth, floors, bakery }: Building) => {
    const c = Math.cos(h),
      s = Math.sin(h)
    const inset = bakery ? 3.78 : 0
    walls.push({
      x: face.x + s * inset,
      z: face.z - c * inset,
      c,
      s,
      half: width / 2,
      depth: depth - inset,
      top: ground + floors,
    })
  }
}

// Clip the source-to-ear segment against the same oriented footprints as the street bake.
function blocked(w: Wall, ear: Ears, x: number, y: number, z: number) {
  const a = (ear.x - w.x) * w.c + (ear.z - w.z) * w.s
  const b = (ear.x - w.x) * w.s - (ear.z - w.z) * w.c
  const da = (x - ear.x) * w.c + (z - ear.z) * w.s
  const db = (x - ear.x) * w.s - (z - ear.z) * w.c
  let enter = 0,
    exit = 1
  if (Math.abs(da) < 0.0001) {
    if (Math.abs(a) > w.half) return false
  } else {
    enter = Math.max(enter, ((da > 0 ? -w.half : w.half) - a) / da)
    exit = Math.min(exit, ((da > 0 ? w.half : -w.half) - a) / da)
  }
  if (Math.abs(db) < 0.0001) {
    if (b < 0 || b > w.depth) return false
  } else {
    enter = Math.max(enter, ((db > 0 ? 0 : w.depth) - b) / db)
    exit = Math.min(exit, ((db > 0 ? w.depth : 0) - b) / db)
  }
  return exit > enter && ear.y + (y - ear.y) * (y < ear.y ? exit : enter) < w.top
}

function aperture(run: BusView, ear: Ears, door: number, x: number, y: number, z: number) {
  if (!(run.doors & door) || !run.door) return 0
  const h = door === frontDoor ? run.body.h : run.body.tail
  const c = Math.cos(h),
    s = Math.sin(h)
  const side = (ear.x - run.x) * c + (ear.z - run.z) * s
  const beyond = (x - ear.x) * c + (z - ear.z) * s
  if (beyond < halfWidth - side || beyond <= 0) return 0
  const u = (halfWidth - side) / beyond
  const height = ear.y + (y - ear.y) * u - elevation(run.x, run.z)
  if (height < 0.32 - 0.16 * run.kneel || height > 2.48) return 0
  const along = (ear.x - run.x + u * (x - ear.x)) * s - (ear.z - run.z + u * (z - ear.z)) * c
  return run.door * smooth((1.1 - Math.abs(along - doorZ(door))) / 0.64)
}

export function streetSound(ear: Ears) {
  const near: Wall[] = []
  let service: BusView | null = null
  let glass = false
  const street = { left: 0, right: 0, bridge: 0, rail: 0, opening: 0, update, obstruction }

  function update(run: BusView, inside: boolean) {
    service = run
    glass = inside
    const { x, y, z } = ear
    const bridge =
      smooth((x - bridgeStart) / 22) *
      smooth((bridgeEnd - x) / 22) *
      smooth((34 - Math.abs(z - bridgeZ)) / 18)
    const rail = smooth((18 - Math.abs(z - railZ)) / 13) * smooth((30 - Math.abs(x - railX)) / 15)
    street.bridge = bridge
    street.rail = rail
    let opening = 0
    for (let door = frontDoor; door <= rearDoor; door++) {
      if (!(run.doors & door)) continue
      const h = door === frontDoor ? run.body.h : run.body.tail
      const d = doorZ(door)
      const gap = Math.hypot(run.x + d * Math.sin(h) - x, run.z - d * Math.cos(h) - z)
      opening = Math.max(opening, run.door / (1 + 0.042 * gap * gap))
    }
    street.opening = opening
    const walls = district.get(run)
    near.length = 0
    let left = 0,
      right = 0
    if (walls) {
      for (const w of walls) {
        const dx = w.x - x,
          dz = w.z - z
        if (Math.abs(dx) > 85 || Math.abs(dz) > 85 || w.top <= y) continue
        near.push(w)
        if (dx * dx + dz * dz > 34 * 34) continue
        const across = Math.max(0, Math.abs(w.c * dx + w.s * dz) - w.half)
        const depth = w.s * dx - w.c * dz
        if (depth < 0) continue
        const strength = smooth((26 - Math.hypot(depth, across)) / 20) * smooth((w.top - y) / 6)
        if (dx * ear.right.x + dz * ear.right.z < 0) left = Math.max(left, strength)
        else right = Math.max(right, strength)
      }
    } else {
      const open = x < 45 && z < 79 && z > -122
      left = 0.86
      right = open ? 0.12 : 0.82
    }
    street.left = left * (1 - bridge)
    street.right = right * (1 - bridge)
  }

  function obstruction(x: number, y: number, z: number) {
    const run = service
    if (!run) return 0
    for (const wall of near) if (blocked(wall, ear, x, y, z)) return 0.98
    if (!glass) return 0
    const clear = Math.max(aperture(run, ear, frontDoor, x, y, z), aperture(run, ear, rearDoor, x, y, z))
    const roof = y > elevation(run.x, run.z) + 3.32
    return (roof ? 0.72 : 0.64) * (1 - 0.28 * street.opening) * (1 - clear)
  }
  return street
}
