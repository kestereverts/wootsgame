import type { Vehicle } from '../simulation/avenue.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { armLength, gateAngle, tipOffset, warningPhase } from './crossing.ts'
import * as sign from './sign-light.generated.ts'
import * as pane from './train-pane.generated.ts'
import * as vehicle from './vehicle-light.generated.ts'

export const coachLength = 20
export const windowsPerCoach = 13
export const windowStart = 1.24
export const pitch = 1.46
export const glassZ = 1.428
export const windowY = 2.49
export const windows = pane.count
export const isDoor = (index: number) => index === 1 || index === 6 || index === 11
export const paneWidth = (index: number) => (isDoor(index) ? 0.97 : 1.162)

export type ShopLight = { x: number; y: number; z: number; width: number; height: number; color: number }

// The record layouts come from gpu/emitters.ts. One pair of 32-bit masks per family.
// Slots are local to the current frame. The vehicle id, frontage index and
// carriage/window numbers survive compaction.
export const capacity = vehicle.count
export const signBase = sign.start
export const windowBase = pane.start
export const vectors = vehicle.bufferVectors
const carriagePower = [1, 0.74, 0.94, 1.08]

const taxi = [
  0xff3285, 0x098543, 0x198c56, 0xff427e, 0x10ac64, 0xec3376, 0xff7d32, 0xdd368f, 0x239df1, 0x16803a,
  0xffd323, 0xff438e,
]
const fleet = [
  0x304264, 0xd3c2a8, 0x9aa9bd, 0xeeeef1, 0x801d27, 0x488597, 0x33394d, 0x424447, 0xbcc5cc, 0x768099,
  0xcd3631, 0xe6e1d3,
]
const coats = [
  0xee5732, 0xce3184, 0x1c9d72, 0x396afa, 0x19955b, 0x118672, 0x483a73, 0xefd86c, 0x233349, 0x474552,
  0x704024, 0xfc7f28,
]

export function vehiclePaint(car: Readonly<Vehicle>) {
  return (car.shape === 'taxi' ? taxi : car.shape === 'scooter' ? coats : fleet)[car.paint] ?? 0x3e4567
}

export class Emitters {
  readonly shops: ShopLight[] = []
  readonly data = new Float32Array(vectors * 4)
  readonly grid = new Float32Array(4)
  readonly curve = new Float32Array(2)
  readonly railway = new Float32Array([3000, 0, 1, 0])
  private readonly ranges = new Float32Array(capacity)

  constructor() {
    for (let i = 0; i < windows; i++) {
      const column = i % windowsPerCoach
      const car = Math.floor(i / windowsPerCoach)
      const door = isDoor(column)
      const power = carriagePower[car] ?? 1
      const warm = door || (car + Math.floor(column / 3)) % 3 === 0
      const level = power * (door ? 1.32 : column % 4 === 3 ? 0.47 : 1)
      const offset = 4 * pane.start + pane.floats * i
      this.data[offset + pane.paneRadianceXIndex] = level * (warm ? 1 : 0.39)
      this.data[offset + pane.paneRadianceYIndex] = level * (warm ? 0.53 : 0.81)
      this.data[offset + pane.paneRadianceZIndex] = level * (warm ? 0.19 : 1)
      this.data[offset + pane.paneHalfWidthIndex] = paneWidth(column) / 2
    }
  }

  update(run: RideView) {
    const { data, railway, grid, curve } = this
    grid[0] = -4 * Math.floor(run.s / 4)
    railway[0] = 3000
    railway[3] = grid[3] = curve[0] = curve[1] = 0
    for (const crossing of run.crossings) {
      if (Math.abs(crossing.s - run.s) > 396) continue
      railway[0] = -crossing.s
      railway[1] = crossing.nose
      railway[2] = crossing.direction
      railway[3] = crossing.lights ? warningPhase(run.ticks) : 0
      grid[3] = (gateAngle(crossing.phaseTicks) * Math.PI) / 180
      const k = tipOffset(crossing.phaseTicks) / (2 * armLength ** 3)
      curve[0] = 3 * armLength * k
      curve[1] = -k
    }
    let count = 0
    for (const v of run.traffic) {
      const range = Math.abs(v.s - run.s - 12)
      if (range >= 96) continue
      let slot = count
      if (count === capacity) {
        // A queue can outgrow the recorded one. Keep the nearest traffic
        // independently of the order in which the simulation visits lanes.
        slot = 0
        for (let i = 1; i < capacity; i++) if ((this.ranges[i] ?? 0) > (this.ranges[slot] ?? 0)) slot = i
        if (range >= (this.ranges[slot] ?? 0)) continue
      } else count++
      this.ranges[slot] = range
      const j = 4 * vehicle.start + vehicle.floats * slot
      const small = v.shape === 'scooter'
      data[j + vehicle.placeXIndex] = v.x
      data[j + vehicle.placeZIndex] = -v.s
      data[j + vehicle.placeHeadingXIndex] = Math.sin(v.h) * v.direction
      data[j + vehicle.placeHeadingSIndex] = Math.cos(v.h) * v.direction
      data[j + vehicle.lampsHalfLengthIndex] = v.half
      data[j + vehicle.lampsOffsetIndex] = small ? 0 : v.width * 0.71
      data[j + vehicle.lampsBrakeIndex] = v.brake ? 1 : 0.24
      data[j + vehicle.lampsPowerIndex] = Math.min(1, (96 - range) / 14)
      data[j + vehicle.bodyWidthIndex] = v.width
      data[j + vehicle.bodyHeightIndex] =
        v.shape === 'van' ? 2.35 : v.shape === 'pickup' ? 1.83 : small ? 1.39 : 1.47
      data[j + vehicle.bodyIdIndex] = v.id
      data[j + vehicle.bodyPaintIndex] = vehiclePaint(v)
    }
    grid[1] = count
    count = 0
    for (let i = 0; i < this.shops.length; i++) {
      const light = this.shops[i]
      if (!light || Math.abs(light.z + run.s + 12) >= 88) continue
      const fade = Math.min(1, (88 - Math.abs(light.z + run.s + 12)) / 14)
      const j = 4 * sign.start + sign.floats * count++
      data[j + sign.panelPositionXIndex] = light.x
      data[j + sign.panelPositionYIndex] = light.y
      data[j + sign.panelPositionZIndex] = light.z
      data[j + sign.panelHalfWidthIndex] = light.width / 2
      data[j + sign.glowRadianceXIndex] = ((light.color >> 16) / 255) ** 2 * fade
      data[j + sign.glowRadianceYIndex] = (((light.color >> 8) & 255) / 255) ** 2 * fade
      data[j + sign.glowRadianceZIndex] = ((light.color & 255) / 255) ** 2 * fade
      data[j + sign.glowHalfHeightIndex] = light.height / 2
      data[j + sign.sourceFrontageIndex] = i
      if (count === sign.count) break
    }
    grid[2] = count
  }
}
