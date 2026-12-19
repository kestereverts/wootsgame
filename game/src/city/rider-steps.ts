import { angle } from '../simulation/articulation.ts'
import type { BusView } from '../simulation/bus.ts'
import { doorZ, frontDoor, seatStation } from '../simulation/passengers.ts'
import { smooth, stops } from '../simulation/streets.ts'
import { BakerSteps } from './baker-steps.ts'
import { Footprints, isBaker, type Rider } from './footprints.ts'

export const across = Math.PI / 2

export function seatX(seat: number) {
  if (seat <= 16) return [-0.961, -0.549, 0.549, 0.961][(seat - 1) % 4] ?? 0
  if (seat <= 18) return -0.817
  if (seat <= 24) return -0.879
  return [-0.644, -0.214, 0.214, 0.644][seat - 25] ?? 0
}

export const facing = (seat: number) => (seat >= 17 && seat <= 24 ? across : 0)
export const byPost = (seat: number) => (seat >= 5 && seat <= 8) || (seat >= 13 && seat <= 16)

// One short-hop rider at a time takes the side of the lobby opposite the
// side-facing row. The traveller with the satchel rides beside the fold-ups.
export function standingPost(r: Rider) {
  if (r.seat === (r.board === 1 ? 20 : 19)) return 2.132
  return r.board === 1 && r.seat === 14 ? -2.458 : 0
}

type Landing = { x: number; z: number; h: number; width: number }

function aisle(r: Rider) {
  const door = -doorZ(r.door),
    post = standingPost(r)
  const station = seatStation(r.seat)
  const sideRow = facing(r.seat) !== 0
  const raised = r.seat > 24
  const poleRow = byPost(r.seat)
  const inner = poleRow && Math.abs(seatX(r.seat)) < 0.65
  const targetZ = post ? post - 0.244 : sideRow ? station : station - (raised ? 0.428 : 0.404)
  const targetX = post ? 0.827 : seatX(r.seat) * (inner ? 0.938 : 1) + (sideRow ? 0.411 : 0)
  const sign = targetZ > door ? 1 : -1
  const yaw = sign > 0 ? Math.PI : 0
  const route: Landing[] = []
  function point(x: number, z: number, h: number, width = 0.083) {
    route.push({ x, z, h, width })
  }
  point(0.136, door + 0.086 * sign, sign > 0 ? -2.35 : -0.72)
  const end = raised ? 5.103 : targetZ - sign * 0.263
  const start = door + 0.086 * sign
  const steps = Math.max(0, Math.round(Math.abs(end - start) / 0.564))
  for (let i = 1; i <= steps; i++) {
    const z = start + ((end - start) * i) / steps
    // Keep the rear doorway sightline clear of the saloon eye at z = 4.015.
    const lane = -0.161 * smooth((z - 3.1) / 0.638) * smooth((5.22 - z) / 0.71)
    point(lane, z, yaw)
  }
  if (raised) {
    point(0, 5.412, Math.PI, 0.091)
    point(0, 5.648, Math.PI, 0.091)
    point(Math.sign(targetX) * 0.103, 5.878, Math.sign(targetX) * 2.19, 0.069)
    point(targetX * 0.8, 5.89, Math.sign(targetX) * 0.986, 0.052)
  } else if (post) {
    point(0.255, targetZ - 0.095, sign > 0 ? 2.21 : 1.104)
    point(0.566, targetZ - 0.098, 2.426, 0.062)
  } else if (!sideRow) {
    const turn = Math.sign(targetX)
    const around = targetZ + (poleRow ? 0.158 : 0)
    point(turn * 0.282, around, turn * (sign > 0 ? 2.03 : 0.99), 0.053)
    if (Math.abs(targetX) > 0.8) point(turn * 0.665, around, turn * 1.306, 0.036)
    if (r.event !== r.leave) point(targetX - turn * 0.077, inner ? around : targetZ, turn * 0.47, 0.066)
  }
  const h = post ? -2.53 + 0.106 * r.board : facing(r.seat)
  const width = post ? 0.137 : inner ? 0.141 : 0.101
  point(targetX, targetZ, h, width)
  point(targetX, targetZ, h, width)
  return { route, steps }
}

class RiderSteps extends Footprints {
  private duration = 0
  private post = 0
  private makeRoom: number | undefined

  protected plan(r: Rider, roads: number, bus: BusView) {
    this.post = standingPost(r)
    this.makeRoom = undefined
    const beat = 36 + ((r.seat * 7 + r.board * 5) % 8)
    const width = 0.085 + 0.004 * (r.seat % 4)
    const door = -doorZ(r.door)
    const front = r.door === frontDoor
    const sign = front ? 1 : -1
    const duration = r.end - r.start
    const { route: path, steps } = r.event < 0 ? { route: [], steps: 0 } : aisle(r)
    const pause = Math.min(60 + ((r.seat * 11) % 23), Math.round(r.walk * 0.29))
    this.duration = this.post ? 0 : pause
    const step = (at: number, side: number, target: Landing, h: number) => {
      const along = (((r.seat * 17) % 7) - 3) * 0.006 * side
      const x = target.x + Math.cos(h) * side * target.width + Math.sin(h) * along
      const z = target.z + Math.sin(h) * side * target.width - Math.cos(h) * along
      this.add(at, side, 'floor', x, z, h + 0.065 * side, beat - 4)
    }
    if (!this.leaving) {
      const facing = -across + 0.176 * Math.sin(r.seat * 3.47 + r.rank)
      // The fold-up seats and their neighbours share a queue rank pair at the same entrance.
      const waitX = r.pavement + (r.seat % 3) * 0.071 + (r.seat === 17 || r.seat === 18 ? 0.61 : 0)
      const waitZ = -r.waiting + (r.seat % 4) * 0.034
      for (const side of [-1, 1])
        this.add(
          -Infinity,
          side,
          'pavement',
          waitX + Math.cos(facing) * side * 0.105,
          waitZ + Math.sin(facing) * side * 0.105,
          facing + side * 0.1,
        )
      if (r.event < 0) return
      const dx = 0.217 - waitX,
        dz = -r.landing - waitZ
      const count = Math.max(1, Math.round(Math.hypot(dx, dz) / (0.516 + (r.seat % 4) * 0.021)))
      const from = r.start - 14 - (r.seat % 6),
        to = r.end - 7
      const approach = Math.atan2(dx, -dz)
      for (let i = 1; i <= count; i++) {
        const f = i / count,
          side = (roads + count - i) % 2 ? 1 : -1
        const h = approach + angle(-across - approach) * smooth(f * 3 - 2)
        this.add(
          from - Math.round((1 - f) * r.approach),
          side,
          'pavement',
          waitX + dx * f + side * width * Math.cos(h),
          waitZ + dz * f + side * width * Math.sin(h),
          h,
          beat - 3,
        )
      }
      for (let i = 1; i <= roads; i++) {
        const side = (roads - i) % 2 ? 1 : -1
        this.add(
          from + Math.round(((to - from) * i) / (roads + 2)),
          side,
          'road',
          (-r.gap * i) / (roads + 1),
          -r.landing - side * width,
          -across,
        )
      }
      this.add(to - Math.round((to - from) / (roads + 2)), 1, 'sill', 1.11, door - width, -across)
      this.add(to, -1, 'floor', 0.577, door + width, -across)
      let h = -across
      for (const [i, p] of path.entries()) {
        const side = i % 2 ? -1 : 1
        h += Math.max(-1.41, Math.min(1.41, angle(p.h - h)))
        const progress = (i + 1) / path.length
        const wait = r.board === 0 && r.seat === 4 ? 19 * Math.sin(Math.PI * progress) ** 2 : 0
        step(to + Math.round((r.walk + 7) * progress + wait), side, p, h)
      }
      return
    }

    // Work back from the reserved crossing. Once in the common aisle, riders
    // cover the same distance in the same time, regardless of their seat.
    const last = path.length - 1
    const end = path[last],
      entry = path[steps]
    if (!end || !entry) throw new Error('Empty passenger route')
    const finish = r.start - 10
    const sideSteps = last - 1 - steps
    const transit = Math.round(29 + Math.abs(entry.z - door) * 52)
    if (this.post) this.standing = Math.max(this.standing, finish - transit - sideSteps * 34)
    const windowSeat = r.seat % 4 === 2 ? r.seat - 1 : r.seat % 4 === 3 ? r.seat + 1 : 0
    if (!this.post && r.seat <= 16 && windowSeat) {
      const neighbor = bus.passengers.riders.find(
        (other) =>
          other.seat === windowSeat &&
          other.leave === r.leave &&
          other.door === r.door &&
          other.start < r.start,
      )
      if (neighbor) {
        this.makeRoom = neighbor.start - neighbor.walk
        const acrossRow = neighbor.start - 10 - transit
        this.standing = Math.max(this.standing, acrossRow - 12)
        this.duration = Math.min(this.duration, 51)
      }
    } else if (!this.post && r.seat <= 16) this.duration = Math.min(this.duration, 53)
    for (const side of [-1, 1]) step(-Infinity, side, end, end.h)
    const begin = this.standing + this.duration
    const join = Math.max(begin + sideSteps * 17, finish - transit)
    const corner = finish - 29
    let h = end.h
    const first = last % 2 ? 1 : -1
    for (let i = last - 2; i >= 0; i--) {
      const p = path[i]
      if (!p) continue
      const side = i % 2 ? first : -first
      const desired =
        i === 0
          ? r.seat <= 16 && front
            ? 0.84
            : 1.94
          : i === last - 2 && !this.post && !facing(r.seat)
            ? -Math.sign(p.x) * 1.02
            : p.h + Math.PI
      h += Math.max(-1.41, Math.min(1.41, angle(desired - h)))
      const time =
        i >= steps
          ? begin + ((join - begin) * (last - 1 - i)) / sideSteps
          : corner - ((corner - join) * i) / steps
      step(Math.round(time), side, p, h)
    }
    this.add(finish, first, 'floor', 0.676, door + first * width - sign * 0.117, across - sign * 0.156)
    const tick = (i: number) => finish + Math.round(((duration + 10) * i) / (roads + 2))
    this.add(tick(1), -first, 'sill', 1.107, door - first * width - sign * 0.194, across - sign * 0.181)
    for (let i = 1; i <= roads; i++) {
      const side = i % 2 ? first : -first
      this.add(
        tick(i + 1),
        side,
        'road',
        -r.gap + (r.gap * i) / (roads + 1),
        -r.landing - sign * (0.208 + (0.341 * i) / (roads + 1)) + side * width,
        across - sign * 0.26,
      )
    }
    const lane = 0.784 + 0.357 * (r.rank % 4)
    for (let i = 0; i < 19; i++) {
      const side = (i + roads) % 2 ? -first : first
      const turn = smooth((i + 1) / 3)
      const h = across - sign * across * turn
      this.add(
        r.end + i * beat,
        side,
        'pavement',
        0.207 + (lane - 0.207) * smooth(i / 4) + side * width * Math.cos(h),
        -r.landing - sign * (0.535 + i * 0.514) + side * width * Math.sin(h),
        h,
        beat - 5,
      )
    }
  }

  protected sample(bus: BusView, r: Rider) {
    if (r.event < 0) return
    if (this.post) {
      const target = stops[r.leave]
      if (target) this.approaching = smooth((42 - Math.hypot(bus.x - target.x, bus.z - target.z)) / 30)
      return
    }
    const rise = (bus.ticks - this.standing) / this.duration
    this.sitting = this.leaving ? 1 - smooth(rise) : smooth(rise)
    if (this.makeRoom !== undefined)
      this.yielding = smooth((bus.ticks - this.makeRoom) / 58) * smooth((this.standing + 4 - bus.ticks) / 21)
  }
}

const routes = new WeakMap<Rider, Footprints>()
export function routeFor(r: Rider) {
  let track = routes.get(r)
  if (!track) {
    track = isBaker(r) ? new BakerSteps() : new RiderSteps()
    routes.set(r, track)
  }
  return track
}
