import { hz } from './harvest.ts'
import { stream } from './random.ts'

export const districts = ['Nana', 'Asok', 'Makkasan', 'Pratunam', 'Yaowarat', 'Talat Noi'] as const
export const sectorLength = 1200
export const finishLine = sectorLength * districts.length
export const halfMedian = 1.65,
  laneWidth = 3.5,
  kerb = halfMedian + 3 * laneWidth
export const startX = -(halfMedian + 1.5 * laneWidth)
export const block = 300,
  junctionHalf = 31
export const bridgeStart = 6180,
  bridgeEnd = 6660
export const crossingSetback = 6.2
export const trainSpeed = 18,
  trainLength = 80
const cycle = 34 * hz
const warning = 7 * hz
const closeTime = 2 * hz
export const crossingTime = 6 * hz
const openTime = hz
const runOut = 450
const roadLoop = finishLine + 2 * runOut

export function junctionOffset(s: number) {
  return s - block * (Math.floor(s / block) + 0.5)
}

export function divided(s: number) {
  return (s >= bridgeStart && s <= bridgeEnd) || Math.abs(junctionOffset(s)) >= junctionHalf
}

export function surfaceGrip(x: number, s: number) {
  const offset = Math.abs(junctionOffset(s))
  if (offset > 18 && offset < 24 && !divided(s)) return 0.78
  const pool = (s + 87) % 197
  if (pool < 19 && (Math.abs(x) > kerb - 1.6 || Math.abs(x) < halfMedian + 1.45)) return 0.75
  return 0.94
}

export class Crossing {
  readonly s: number
  readonly direction: number
  private readonly offset: number
  nose = 0
  phaseTicks = 0
  boom = 0
  lights = false
  blocked = false
  seconds = 0
  constructor(s: number, arrival: number, direction: number) {
    this.s = s
    this.offset = arrival * hz
    this.direction = direction
    this.setTime(0)
  }
  setTime(ticks: number) {
    const t = ((((ticks - this.offset + warning + cycle) % cycle) + cycle) % cycle) - warning
    this.phaseTicks = t
    this.lights = t < crossingTime + openTime
    this.boom = Math.min(1, Math.max(0, 1 + t / closeTime), Math.max(0, 1 - (t - crossingTime) / openTime))
    this.blocked = this.boom > 0.8
    this.nose = this.direction * ((t / hz - 0.18) * trainSpeed - kerb)
    this.seconds = (t < 0 ? -t : Math.max(0, crossingTime + openTime - t)) / hz
  }
  spans(x: number) {
    const d = this.direction * (this.nose - x)
    return d >= -0.44 && d <= trainLength + 0.44
  }
}

export function railways() {
  return [new Crossing(1350, 32, 1), new Crossing(3450, 86, -1), new Crossing(5550, 138, 1)]
}

export type BodyStyle = 'taxi' | 'compact' | 'pickup' | 'van' | 'scooter'
export type Vehicle = {
  id: number
  shape: BodyStyle
  paint: number
  lane: number
  travel: number
  direction: number
  cruise: number
  width: number
  half: number
  speed: number
  brake: boolean
  s: number
  x: number
  h: number
  phase: number
  next: number
  desired: number
}

// Scooters released together from lights arrive in groups. Stagger the two queues
// so the gaps move with traffic, without reacting to the player's line or speed.
function platoon(track: number, i: number, count: number, jitter: number) {
  const groups = 12
  const wave = Math.floor((i * groups) / count)
  const slot = i - Math.ceil((wave * count) / groups)
  return ((wave + (track === 3 ? 0.5 : 0)) * roadLoop) / groups + 19 * slot + 10 * jitter
}

export function traffic(seed: string, groupOncoming = false) {
  const random = stream(seed, 'Bangkok traffic')
  const rows: Vehicle[] = []
  for (const direction of [1, -1]) {
    const firstPositions = direction === 1 ? [18.4, 11.3, 52.8, 28.5, 14.7] : [30.7, 15.2, 38.2, 22.7, 8.9]
    for (let track = 0; track < 5; track++) {
      const filtering = track % 2 === 1
      const lane = -(halfMedian + 0.5 * (track + 1) * laneWidth) * direction
      const speed = filtering ? 19 + track : 17 - 1.9 * track
      const count = (filtering ? 62 : 121) + (direction < 0 ? 12 : 0)
      const spacing = roadLoop / count
      const first = rows.length
      for (let i = 0; i < count; i++) {
        const jitter = i === 0 ? 0 : random() - 0.5
        const start =
          groupOncoming && direction === 1 && track === 0 && i === 0 ? 34 : (firstPositions[track] ?? 30)
        const station =
          groupOncoming && direction < 0 && filtering
            ? start + platoon(track, i, count, jitter)
            : start + i * spacing + jitter * 0.64 * spacing
        const roll = random()
        const shape =
          filtering || roll < 0.17
            ? 'scooter'
            : roll < 0.5
              ? 'taxi'
              : roll < 0.73
                ? 'compact'
                : roll < 0.9
                  ? 'pickup'
                  : 'van'
        const cruise = speed * (0.9 + random() * 0.2)
        const lead = first + ((i + direction + count) % count)
        const s = station > finishLine + runOut ? Math.min(-12, station - roadLoop) : station
        rows.push({
          id: rows.length,
          shape,
          paint: Math.floor(random() * 12),
          lane,
          travel: 0,
          direction,
          cruise,
          width: shape === 'scooter' ? 0.336 : shape === 'compact' ? 0.846 : 0.923,
          half: shape === 'scooter' ? 0.964 : shape === 'compact' ? 1.91 : shape === 'taxi' ? 2.19 : 2.49,
          speed: cruise,
          brake: false,
          s,
          x: lane,
          h: 0,
          phase: random() * Math.PI * 2,
          next: lead,
          desired: cruise,
        })
      }
    }
  }
  const tracks = railways()
  for (const entry of rows) {
    // At tick zero a train may already be crossing. Seat each approach behind its boom.
    for (const track of tracks) {
      if (!track.lights) continue
      const distance = (track.s - entry.s) * entry.direction
      if (distance < 0) {
        if (distance > -entry.half - 1.8) entry.s = track.s + entry.direction * (entry.half + 1.81)
        continue
      }
      const room = distance - crossingSetback - entry.half - 1.8
      if (room < 0) entry.s += entry.direction * room
      entry.speed = Math.min(entry.speed, Math.sqrt(7.7 * Math.max(0, room)))
      entry.desired = entry.speed
    }
    position(entry)
  }
  return rows
}

function position(vehicle: Vehicle) {
  const bike = vehicle.shape === 'scooter'
  const frequency = bike ? 0.094 : 0.041
  const a = vehicle.s * frequency + vehicle.phase
  const amplitude = bike ? 0.204 : 0.167
  vehicle.x = vehicle.lane + amplitude * Math.sin(a)
  vehicle.h = amplitude * frequency * Math.cos(a)
}

function plan(vehicle: Vehicle, rows: Vehicle[], tracks: Crossing[], x: number, s: number, speed: number) {
  const dir = vehicle.direction
  let limit = vehicle.cruise
  const leader = rows[vehicle.next]
  if (leader) {
    let gap = (leader.s - vehicle.s) * dir
    if (gap < -roadLoop / 2) gap += roadLoop
    const free = gap - leader.half - vehicle.half - 1.95
    if (free < 90)
      limit = Math.min(limit, Math.sqrt(Math.max(0, leader.speed ** 2 + 8.8 * (free - 0.59 * vehicle.speed))))
  }
  const toPlayer = s - vehicle.s - vehicle.half
  if (dir === 1 && toPlayer > 0 && toPlayer < 70 && Math.abs(vehicle.x - x) < vehicle.width + 0.5) {
    limit = Math.min(
      limit,
      Math.sqrt(Math.max(0, speed * speed + 15 * (toPlayer - 2.6 - 0.48 * vehicle.speed))),
    )
  }
  for (const track of tracks) {
    if (!track.lights) continue
    const toGate = (track.s - vehicle.s) * dir - crossingSetback - vehicle.half
    if (toGate > 89 || toGate < 0) continue
    if (toGate < (vehicle.speed * vehicle.speed) / 9.6 && track.seconds > 3.1 && track.boom === 0) continue
    limit = Math.min(limit, Math.sqrt(Math.max(0, 9.6 * (toGate - 1.6 - vehicle.speed * 0.28))))
  }
  vehicle.desired = limit
}

export function moveTraffic(
  rows: Vehicle[],
  tracks: Crossing[],
  ticks: number,
  x: number,
  s: number,
  v: number,
) {
  for (const vehicle of rows) {
    if ((ticks + vehicle.id) % 12 === 0) plan(vehicle, rows, tracks, x, s, v)
    const delta = vehicle.desired - vehicle.speed
    vehicle.brake = delta < -0.21
    vehicle.speed += Math.min(3.1 / hz, Math.max(-6.3 / hz, delta))
    const lead = rows[vehicle.next]
    if (lead) {
      const room = (lead.s - vehicle.s) * vehicle.direction - vehicle.half - lead.half - 0.38
      if (room < 1 && room > -roadLoop / 2) vehicle.speed = Math.min(vehicle.speed, Math.max(0, room * hz))
    }
    const distance = vehicle.speed / hz
    vehicle.s += vehicle.direction * distance
    vehicle.travel += distance
    if (vehicle.s > finishLine + runOut) vehicle.s -= roadLoop
    if (vehicle.s < -runOut) vehicle.s += roadLoop
    if (Math.abs(vehicle.s - s) > 450) continue
    position(vehicle)
  }
}
