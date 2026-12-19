import type { BusView } from '../simulation/bus.ts'
import { stops } from '../simulation/streets.ts'

export type Rider = BusView['passengers']['riders'][number]
export const isBaker = (r: Rider) => r.board === 0 && r.seat === 1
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

// Sole centres in metres. Street coordinates are relative to the stop's kerb,
// bus coordinates to the sprung floor at the hinge. Negative Z is forward in both.
export abstract class Footprints {
  readonly prints: Footprint[] = []
  time = 0
  seat = 0
  sitting = 0
  yielding = 0
  standing = 0
  approaching = 0
  passedBend = 0
  leaving = false
  visible = true
  stop: (typeof stops)[number] = stops[0]
  private event = -2
  private start = 0
  private end = 0
  private gap = 0
  private landing = 0
  private door = 0

  protected add(at: number, side: number, support: Support, x: number, z: number, h: number, swing = 36) {
    const last = this.prints.at(-1)
    const lift = Math.max(at - swing, (last?.at ?? -Infinity) + 4)
    this.prints.push({ at, lift, side, support, x, z, h })
  }

  protected abstract plan(r: Rider, roads: number, bus: BusView): void
  protected abstract sample(bus: BusView, r: Rider): void

  update(bus: BusView, r: Rider) {
    const t = bus.ticks
    this.visible = bus.stop >= r.board && (bus.stop <= r.leave || t - r.end <= 760)
    if (this.visible && r.event < 0) {
      const kerb = stops[r.board]?.kerb
      if (kerb && Math.hypot(kerb.x - bus.x, kerb.z - bus.z) > 105) this.visible = false
    }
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
      this.stop = stops[this.leaving ? r.leave : r.board] ?? stops[0]
      this.standing = this.leaving ? r.start - r.walk : r.end + r.walk
      const roads = r.gap > 0.56 ? Math.max(1, Math.round((r.gap - 0.12) / 0.51)) : 0
      this.prints.length = 0
      this.plan(r, roads, bus)
    }
    this.time = t
    this.seat = 0
    this.sitting = 0
    this.yielding = 0
    this.approaching = this.leaving ? 1 : 0
    this.passedBend = 0
    this.sample(bus, r)
  }
}
