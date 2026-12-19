import { halfWidth, rollAngle } from '../simulation/articulation.ts'
import type { BusView } from '../simulation/bus.ts'
import { elevation, type stops } from '../simulation/streets.ts'
import type { Footprint, Support } from './footprints.ts'
import { deckHeight } from './passenger-floor.ts'

type Platform = (typeof stops)[number]
type Position = { x: number; y: number; z: number }
export type FootContact = Position & { support: Support }

export function streetPoint(out: Position, mark: Footprint, stop: Platform) {
  const { x, z, support } = mark
  const c = Math.cos(stop.h),
    s = Math.sin(stop.h)
  out.x = stop.kerb.x + c * x - s * z
  out.z = stop.kerb.z + s * x + c * z
  const tile = Math.min(Math.abs(z + 9), Math.abs(z - 3)) < 1.07
  const pavement = stop.height + (tile && x < 0.68 ? 0.008 : 0)
  const road = tile && x > -0.23 ? 0.026 : 0
  out.y = elevation(out.x, out.z) + (support === 'road' ? road : pavement)
}

export function heightOf(mark: Footprint) {
  return mark.support === 'sill' ? 0.0025 : deckHeight(mark.x, mark.z)
}

// The offline mixer has no renderer. Apply the same sprung body and articulation
// transforms as fleet.update, including the two end plates of the flexible floor.
function floorPoint(out: Position, bus: BusView, x: number, y: number, z: number) {
  const b = bus.body,
    yaw = b.h,
    c = Math.cos(yaw),
    s = Math.sin(yaw)
  const rear = z > 0
  const ground = elevation(bus.x, bus.z)
  const grade = Math.atan((elevation(bus.x + 7.5 * s, bus.z - 7.5 * c) - ground) / 7.5)
  const kneel = bus.kneel * rollAngle
  const roll = (rear ? b.rearRoll : b.roll) - kneel
  const sprung = y * Math.cos(b.pitch) - z * Math.sin(b.pitch)
  let right = x * Math.cos(roll) - sprung * Math.sin(roll) + halfWidth * (Math.cos(kneel) - 1)
  let up = x * Math.sin(roll) + sprung * Math.cos(roll) + 0.32 - halfWidth * Math.sin(kneel)
  let back = z * Math.cos(b.pitch) + y * Math.sin(b.pitch)
  if (rear) {
    const aft = Math.atan(
      (ground - elevation(bus.x - 4.65 * Math.sin(b.tail), bus.z + 4.65 * Math.cos(b.tail))) / 4.65,
    )
    const bend = b.h - b.tail
    const dz = up * Math.sin(aft - grade) + back * Math.cos(aft - grade)
    up = up * Math.cos(aft - grade) - back * Math.sin(aft - grade)
    back = dz * Math.cos(bend) - right * Math.sin(bend)
    right = right * Math.cos(bend) + dz * Math.sin(bend)
  }
  const along = back * Math.cos(grade) + up * Math.sin(grade)
  out.x = bus.x + right * c - along * s
  out.y = ground + up * Math.cos(grade) - back * Math.sin(grade)
  out.z = bus.z + right * s + along * c
}

export function locate(out: FootContact, mark: Footprint, stop: Platform, bus: BusView) {
  out.support = mark.support
  if (mark.support === 'pavement' || mark.support === 'road') {
    streetPoint(out, mark, stop)
    return
  }
  const { x, z } = mark
  const y = heightOf(mark)
  if (Math.abs(z) >= 0.8) return floorPoint(out, bus, x, y, z)
  floorPoint(out, bus, x, y, -0.8)
  const px = out.x,
    py = out.y,
    pz = out.z
  const f = (z + 0.8) / 1.6
  floorPoint(out, bus, x, y, 0.8)
  out.x = px + (out.x - px) * f
  out.y = py + (out.y - py) * f
  out.z = pz + (out.z - pz) * f
}
