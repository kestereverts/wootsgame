import { BakerSteps, isBaker } from '../city/baker-steps.ts'
import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { frontDoor } from '../simulation/passengers.ts'
import { cues, type Stage } from './voices.ts'

export function bakerFootsteps(stage: Pick<Stage, 'shot'>) {
  const path = new BakerSteps()
  let previous = -1,
    phase = 0,
    event = -1
  return (time: number, bus: BusView, inside: boolean) => {
    const rider = bus.passengers.riders.find(isBaker)
    if (!rider) return
    path.update(bus, rider)
    const gap = bus.ticks - previous
    const before = phase
    const live = previous >= 0 && gap > 0 && gap <= hz * 0.18 && event === rider.event
    previous = bus.ticks
    phase = path.time
    event = rider.event
    if (!live || !path.visible || before === phase || event < 0) return
    const reverse = phase < before
    for (let i = 2; i < path.prints.length; i++) {
      const step = path.prints[i]
      if (!step) continue
      // Getting up retraces the seating shuffle. The old lift is now touchdown.
      if (reverse ? step.lift >= before || step.lift < phase : step.at <= before || step.at > phase) continue
      const contact = reverse ? path.prints[i - 2] : step
      if (!contact) return
      const shoe = cues.city
      const surface = contact.support
      const clip =
        surface === 'sill'
          ? shoe.heel
          : surface === 'road'
            ? shoe.step
            : surface === 'pavement' || path.seat > 0
              ? shoe.shuffle
              : contact.side < 0
                ? shoe.sole
                : shoe.step
      const relative = surface === 'sill' ? 1 : surface === 'floor' ? 0.63 : 0.54
      const level = (inside ? 0.288 : 0.215) * relative * (path.seat > 0 ? 0.47 : 1)
      const rate = 1.04 + 0.042 * contact.side + 0.022 * ((i * 3) % 5)
      stage.shot(time, clip, level, rate, rider.door === frontDoor ? 0.51 : 0.14)
      return
    }
  }
}
