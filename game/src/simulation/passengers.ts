import { boardingEdge } from './articulation.ts'
import { hz } from './harvest.ts'

export const frontDoor = 1
export const rearDoor = 2
export const doorZ = (door: number) => (door === frontDoor ? 9 : -3)
export const homeDoor = (seat: number) => (seat <= 12 ? frontDoor : rearDoor)

// Signed distance aft of the turntable in the Blender seating plan.
export function seatStation(seat: number) {
  if (seat <= 16) return -6.16 + Math.floor((seat - 1) / 4) * 0.814
  if (seat < 19) return seat === 17 ? -3.15 : -2.7
  return seat <= 24 ? 1.15 + (seat - 19) * 0.498 : 6.32
}

function passenger(board: number, leave: number, seat: number, rank: number) {
  const group = Math.floor(rank / 2)
  const waiting = doorZ(homeDoor(seat)) + 0.062 - 0.727 * group + 0.123 * Math.sin(seat * 2.7)
  const pavement = 0.63 + (group % 2) * 0.658 + 0.174 * Math.cos(seat * 1.52)
  return {
    board,
    leave,
    seat,
    rank,
    waiting,
    pavement,
    landing: 0,
    gap: 0,
    event: -1,
    door: 0,
    start: 0,
    end: 0,
    walk: 0,
    approach: 0,
  }
}
type Rider = ReturnType<typeof passenger>
function manifest() {
  const riders: Rider[] = []
  function add(board: number, seats: number[], leave: number[]) {
    for (const [rank, seat] of seats.entries()) riders.push(passenger(board, leave[rank] ?? 3, seat, rank))
  }
  add(0, [1, 19, 4, 22, 6, 24, 8, 26], [1, 1, 2, 2])
  add(1, [2, 20, 3, 21, 5, 23, 7, 25, 9, 27, 10, 28, 12, 16, 14, 18], [2, 2, 2, 2, 2, 2])
  add(2, [1, 19, 4, 22, 13, 17], [])
  return riders
}
export class Passengers {
  readonly riders = manifest()
  private front = 0
  private rear = 0
  aboard = 0
  remaining = 0
  reset() {
    this.front = this.rear = this.aboard = this.remaining = 0
    for (const r of this.riders) {
      r.start = r.end = r.door = r.approach = r.walk = 0
      r.event = -1
      r.gap = r.landing = 0
    }
  }
  queue(
    stop: number,
    doors: number,
    tick: number,
    opening: number,
    crossing: number,
    along: number,
    frontAngle: number,
    tailAngle: number,
    kneel = 0,
    frontGap = 0,
    rearGap = 0,
  ) {
    this.front = this.rear = tick + opening
    this.remaining = 0
    for (const r of this.riders) {
      if (r.board !== stop && r.leave !== stop) continue
      const preferred = homeDoor(r.seat)
      r.event = stop
      r.door = preferred & doors ? preferred : doors
      r.gap = r.door === frontDoor ? frontGap : rearGap
      const rotation = r.door === frontDoor ? frontAngle : tailAngle
      r.landing = along + doorZ(r.door) * Math.cos(rotation) - boardingEdge(kneel) * Math.sin(rotation)
      r.walk = Math.ceil(((1.11 + Math.abs(seatStation(r.seat) + doorZ(r.door))) * hz) / 1.61)
      r.approach = Math.ceil((Math.hypot(r.waiting - r.landing, r.pavement - 0.36) * hz) / 1.61)
      r.start = r.end = 0
      this.remaining++
    }
    // Let riders follow one another across a wider gap, but clear it before reversing the flow.
    const frontWalk = doors & frontDoor ? Math.ceil((Math.max(0, frontGap - 0.56) * hz) / 1.61) : 0
    const rearWalk = doors & rearDoor ? Math.ceil((Math.max(0, rearGap - 0.56) * hz) / 1.61) : 0
    // Serve each aisle in walking order. Equal arrival times keep manifest order.
    for (let direction = 0; direction < 2; direction++) {
      for (;;) {
        let next: Rider | undefined
        let arrival = Infinity
        for (const r of this.riders) {
          if (r.start || (direction ? r.board : r.leave) !== stop) continue
          const ready = tick + (direction ? r.approach : r.walk)
          if (ready < arrival) {
            next = r
            arrival = ready
          }
        }
        if (!next) break
        next.start = Math.max(arrival, next.door === frontDoor ? this.front : this.rear)
        const clear = next.start + crossing
        next.end = clear + (next.door === frontDoor ? frontWalk : rearWalk)
        if (next.door === frontDoor) this.front = clear
        else this.rear = clear
      }
      if (direction === 0) {
        if (this.front > tick + opening) this.front += frontWalk
        if (this.rear > tick + opening) this.rear += rearWalk
      }
    }
  }
  cross(stop: number, tick: number) {
    for (const r of this.riders) {
      if (r.event !== stop || tick !== r.end) continue
      this.aboard += r.board === stop ? 1 : -1
      this.remaining--
    }
  }
}
