import { filmDepth } from '../simulation/water.ts'
import { unit } from './drive.ts'
import { cues, type Stage } from './voices.ts'

type Kind = 'car' | 'van' | 'coach' | 'scooter'
type Candidate = {
  id: number
  kind: Kind
  weight: number
  level: number
  x: number
  y: number
  z: number
  speed: number
  relative: number
}

function channel(stage: Stage, city: boolean, phase: number) {
  const spot = stage.spot()
  const wash = spot.loop(city ? cues.shared.tyre : cues.shared.pass, phase)
  const motor = spot.loop(cues.shared.passing, phase)
  const special = spot.loop(city ? cues.city.drive : cues.bangkok.scooter, phase)
  const voice = { id: -1, available: -Infinity, move, fade }

  function move(t: number, car: Candidate, loss: number) {
    if (car.id !== voice.id) spot.reset()
    voice.id = car.id
    const pitch = spot.locate(t, car.x, car.y, car.z, loss)
    const scooter = car.kind === 'scooter'
    const coach = car.kind === 'coach'
    const character = 0.935 + ((car.id * 17) % 13) * 0.011
    const rpm = (0.57 + 0.53 * unit(car.speed / (coach ? 12 : 23))) * character
    const speed = unit(car.speed / 18)
    const passing = unit(car.relative / 24)
    const wet = city ? 0 : unit(Math.sqrt(1000 * filmDepth(car.x, -car.z)))
    const hiss = (0.058 * speed + 0.129 * passing) * (0.65 + 0.74 * wet)
    wash(t, car.level * hiss * (scooter ? 0.74 : 1), pitch * (0.72 + speed * 0.36), 0.022)
    const power = car.level * (0.44 + 0.56 * speed)
    motor(t, scooter || coach ? 0 : power * 0.151, pitch * rpm * (car.kind === 'van' ? 0.87 : 1.16), 0.026)
    special(t, scooter || coach ? power * (coach ? 0.284 : 0.364) : 0, pitch * rpm, 0.023)
  }

  function fade(t: number) {
    if (voice.id !== -1) {
      voice.id = -1
      voice.available = t + 0.074
    }
    wash(t, 0, 1, 0.016)
    motor(t, 0, 1, 0.016)
    special(t, 0, 1, 0.016)
  }
  return voice
}

export function traffic(stage: Stage, obstruction?: (x: number, y: number, z: number) => number) {
  const count = obstruction ? 2 : 3
  const voices = Array.from({ length: count + 1 }, (_, i) => channel(stage, !!obstruction, (i * 0.383) % 1))
  const closest: Candidate[] = Array.from({ length: count }, () => ({
    id: -1,
    weight: 0,
    level: 0,
    kind: 'car',
    x: 0,
    y: 0,
    z: 0,
    speed: 0,
    relative: 0,
  }))

  function consider(
    id: number,
    kind: Kind,
    x: number,
    y: number,
    z: number,
    speed: number,
    relative: number,
  ) {
    const d = stage.ear.distance(x, y, z)
    const scooter = kind === 'scooter'
    const reach = scooter ? 40 : 34
    if (d >= reach) return
    const radius = scooter ? 4.7 : kind === 'coach' ? 8.6 : 5.2
    const level = unit((reach - d) / 11) / Math.sqrt(1 + (d / radius) ** 2)
    let weight = level * (0.37 + 0.63 * unit((speed + relative) / 18)) * (scooter ? 1.36 : 1)
    for (const voice of voices) if (voice.id === id) weight *= 1.31
    let pick = closest[0]
    for (const item of closest) if (pick && item.weight < pick.weight) pick = item
    if (!pick || weight <= pick.weight) return
    pick.id = id
    pick.kind = kind
    pick.x = x
    pick.y = y
    pick.z = z
    pick.speed = speed
    pick.relative = relative
    pick.level = level
    pick.weight = weight
  }

  function update(t: number) {
    // A surviving ID keeps its filter, loop phases and range history even when it changes sides.
    for (const voice of voices) {
      let match: Candidate | undefined
      for (const item of closest) if (item.weight && item.id === voice.id) match = item
      if (match) {
        voice.move(t, match, obstruction?.(match.x, match.y, match.z) ?? 0)
        match.weight = 0
      } else voice.fade(t)
    }
    for (const voice of voices) {
      if (voice.id !== -1 || t < voice.available) continue
      let best: Candidate | undefined
      for (const item of closest) if (item.weight > (best?.weight ?? 0)) best = item
      if (!best) break
      voice.move(t, best, obstruction?.(best.x, best.y, best.z) ?? 0)
      best.weight = 0
    }
    for (const item of closest) item.weight = 0
  }
  return { consider, update }
}
