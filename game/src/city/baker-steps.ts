import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { doorZ, frontDoor, seatStation } from '../simulation/passengers.ts'
import { smooth, stops } from '../simulation/streets.ts'

export type Rider = BusView['passengers']['riders'][number]
export const isBaker = (r: Rider) => r.board === 0 && r.seat === 1
export const row = seatStation(1)
export type Support = 'pavement' | 'road' | 'sill' | 'floor'
export type Footprint = {
  at: number
  lift: number
  side: number
  support: Support
  x: number
  z: number
  h: number
}

const across = Math.PI / 2
const seatTime = 192
const maxAge = 760

// Sole centres in metres. Street coordinates are relative to the stop's kerb,
// bus coordinates to the sprung floor at the hinge. Negative Z is forward in both.
export class BakerSteps {
  readonly prints: Footprint[] = []
  time = 0
  seat = 0
  standing = 0
  approaching = 0
  passedBend = 0
  leaving = false
  visible = true
  private event = -2
  private start = 0
  private end = 0
  private gap = 0
  private landing = 0
  private door = 0

  private add(at: number, side: number, support: Support, x: number, z: number, h: number, swing = 36) {
    const last = this.prints.at(-1)
    const lift = Math.max(at - swing, (last?.at ?? -Infinity) + 4)
    this.prints.push({ at, lift, side, support, x, z, h })
  }

  private stance(right: number, left: number) {
    this.add(right, 1, 'floor', -0.588, row - 0.385, -0.11)
    this.add(left, -1, 'floor', -0.842, row - 0.295, -0.14)
  }

  private board(r: Rider, door: number, roads: number) {
    for (let side = -1; side <= 1; side += 2)
      this.add(-Infinity, side, 'pavement', r.pavement - side * 0.029, -r.waiting - side * 0.104, -1.42)
    if (r.event < 0) return
    const count = Math.max(1, Math.round(r.approach / 41))
    const dx = 0.213 - r.pavement,
      dz = r.waiting - r.landing
    const heading = Math.atan2(dx, -dz)
    for (let i = 1; i <= count; i++) {
      const t = i / count,
        side = (roads + count - i) % 2 ? 1 : -1
      const h = heading + (-across - heading) * smooth(t * 3 - 2)
      this.add(
        r.start - 20 - Math.round((1 - t) * r.approach),
        side,
        'pavement',
        r.pavement + dx * t + side * 0.083 * Math.cos(h),
        -r.waiting + dz * t + side * 0.083 * Math.sin(h),
        h,
      )
    }
    const from = r.start - 20,
      to = r.end - 9
    for (let i = 1; i <= roads; i++) {
      const side = (roads - i) % 2 ? 1 : -1
      this.add(
        from + Math.round(((to - from) * i) / (roads + 2)),
        side,
        'road',
        (-r.gap * i) / (roads + 1),
        -r.landing - side * 0.084,
        -across,
      )
    }
    this.add(to - Math.round((to - from) / (roads + 2)), 1, 'sill', 1.109, door - 0.081, -across)
    this.add(to, -1, 'floor', 0.591, door + 0.075, -across)
    const at = (turn: number) => r.end + Math.round(turn * r.walk)
    if (r.door === frontDoor) {
      this.add(at(0.089), 1, 'floor', 0.073, door - 0.023, -2.31)
      this.add(at(0.215), -1, 'floor', 0.086, -8.516, -2.95)
      this.add(at(0.36), 1, 'floor', -0.086, -7.942, -3.1)
      this.add(at(0.505), -1, 'floor', 0.072, -7.345, -3.13)
      this.add(at(0.65), 1, 'floor', -0.136, -6.822, -2.65)
      this.add(at(0.77), -1, 'floor', -0.278, -6.464, -1.65)
    } else {
      this.add(at(0.043), 1, 'floor', 0.174, door - 0.186, -0.56)
      for (let i = 1; i <= 16; i++) {
        const side = i % 2 ? -1 : 1
        this.add(
          at(0.043 + (0.843 * i) / 16),
          side,
          'floor',
          side * 0.084,
          door - 0.186 - (9.168 * i) / 16,
          0,
        )
      }
      this.add(at(0.92), -1, 'floor', -0.254, row - 0.34, -0.48)
    }
    const turn = r.door === frontDoor ? 0.884 : 0.959
    this.stance(at(turn), this.standing)
    this.add(this.standing + 41, 1, 'floor', -0.666, row - 0.397, 0.087)
    this.add(this.standing + 78, -1, 'floor', -1.035, row - 0.421, -0.168)
    this.add(this.standing + 114, 1, 'floor', -0.842, row - 0.391, 0.09)
  }

  private alight(r: Rider, door: number, roads: number) {
    this.stance(-Infinity, -Infinity)
    const sign = r.door === frontDoor ? 1 : -1
    const at = (turn: number) => this.standing + Math.round(turn * r.walk)
    if (r.door === frontDoor) {
      this.add(at(0.131), 1, 'floor', -0.186, row - 0.37, 1.076)
      this.add(at(0.256), -1, 'floor', -0.079, -6.961, 0.305)
      this.add(at(0.405), 1, 'floor', 0.088, -7.561, 0.059)
      this.add(at(0.554), -1, 'floor', -0.081, -8.162, -0.038)
      this.add(at(0.696), 1, 'floor', 0.097, -8.727, 0.373)
      this.add(at(0.825), -1, 'floor', 0.337, door - 0.186, 1.25)
    } else {
      this.add(at(0.051), 1, 'floor', -0.252, row - 0.409, 1.43)
      for (let i = 0; i < 16; i++) {
        const side = i % 2 ? 1 : -1
        this.add(at(0.097 + 0.051 * i), side, 'floor', -side * 0.082, -6.149 + i * 0.563, i ? Math.PI : 2.273)
      }
      this.add(at(0.911), -1, 'floor', 0.237, door - 0.126, 1.985)
    }
    const from = r.start - 15,
      to = r.end
    // Walk out on the nose side of the opening. The next rider starts
    // crossing in the opposite direction on the same tick we reach the kerb.
    this.add(from, 1, 'floor', 0.69, door + 0.083 - sign * 0.133, across - sign * 0.136)
    this.add(
      from + Math.round((to - from) / (roads + 2)),
      -1,
      'sill',
      1.111,
      door - 0.083 - sign * 0.22,
      across - sign * 0.234,
    )
    for (let i = 1; i <= roads; i++) {
      const side = i % 2 ? 1 : -1
      this.add(
        from + Math.round(((to - from) * (i + 1)) / (roads + 2)),
        side,
        'road',
        -r.gap + (r.gap * i) / (roads + 1),
        -r.landing - sign * (0.25 + (0.32 * i) / (roads + 1)) + side * 0.084,
        across - sign * 0.29,
      )
    }
    for (let i = 0; i <= 18; i++) {
      const side = (roads + i) % 2 ? -1 : 1
      const h = across - sign * across * smooth((i + 1) / 3)
      this.add(
        to + i * 42,
        side,
        'pavement',
        0.213 + 0.737 * smooth(i / 3) + side * 0.084 * Math.cos(h),
        -r.landing - sign * (0.538 + i * 0.507) + side * 0.084 * Math.sin(h),
        h,
      )
    }
  }

  update(bus: BusView, r: Rider) {
    const t = bus.ticks
    this.visible = bus.stop <= r.leave || t - r.end <= maxAge
    if (!this.visible) return
    if (
      this.event !== r.event ||
      this.start !== r.start ||
      this.end !== r.end ||
      this.door !== r.door ||
      this.gap !== r.gap ||
      this.landing !== r.landing
    ) {
      this.event = r.event
      this.start = r.start
      this.end = r.end
      this.door = r.door
      this.gap = r.gap
      this.landing = r.landing
      this.leaving = r.event === r.leave
      this.standing = this.leaving ? r.start - r.walk : r.end + r.walk
      const roads = r.gap > 0.56 ? Math.max(1, Math.round((r.gap - 0.12) / 0.51)) : 0
      this.prints.length = 0
      if (this.leaving) this.alight(r, -doorZ(r.door), roads)
      else this.board(r, -doorZ(r.door), roads)
    }
    this.time = t
    this.seat = 0
    this.approaching = this.leaving ? 1 : 0
    this.passedBend = 0
    if (this.leaving || r.event < 0 || t < this.standing) return
    // Fold the apron while standing beside the empty aisle seat. On approach,
    // undo the sidestep as a function of distance, even after a replay seek.
    const departed = bus.splitTicks[0] ?? 0
    const next = stops[1]
    const distance = Math.hypot(bus.x - next.x, bus.z - next.z)
    this.approaching = smooth((80 - distance) / 42)
    this.passedBend = Math.max(0, Math.hypot(bus.x - stops[0].x, bus.z - stops[0].z) - 108)
    const settle = departed ? Math.max(0, t - departed - 8 * hz) : 0
    this.seat = Math.min(seatTime, settle, this.passedBend * 8, Math.max(0, (distance - 38) * 10))
    this.time = this.standing + this.seat
  }
}
