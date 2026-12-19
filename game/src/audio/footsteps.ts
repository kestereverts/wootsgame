import { type FootContact, locate } from '../city/foot-contact.ts'
import { type Footprint, isBaker, type Rider } from '../city/footprints.ts'
import { routeFor } from '../city/rider-steps.ts'
import type { BusView } from '../simulation/bus.ts'
import { hz } from '../simulation/harvest.ts'
import { frontDoor } from '../simulation/passengers.ts'
import { type Clip, cues } from './voices.ts'

type Footstage = {
  shot(t: number, clip: Clip, level: number, rate: number, pan: number, contact?: FootContact): void
}

function voice(r: Rider) {
  const path = routeFor(r)
  const contact: FootContact = { support: 'floor', x: 0, y: 0, z: 0 }
  let phase = 0,
    event = -2
  function touchdown(bus: BusView, live: boolean): Footprint | undefined {
    const before = phase
    const known = event === r.event
    event = r.event
    path.update(bus, r)
    phase = path.time
    if (!live || !known || !path.visible || before === phase || event < 0) return
    const reverse = phase < before
    for (let i = 2; i < path.prints.length; i++) {
      const mark = path.prints[i]
      if (!mark) continue
      // The baker gets up by retracing his shuffle. The old lift is now touchdown.
      if (reverse ? mark.lift < before && mark.lift >= phase : mark.at > before && mark.at <= phase)
        return reverse ? path.prints[i - 2] : mark
    }
  }
  return { r, path, contact, touchdown, mark: undefined as Footprint | undefined }
}

export function footsteps(stage: Footstage) {
  let cast: ReturnType<typeof voice>[] = []
  let source: BusView | undefined
  let previous = -1,
    recent = 0
  return (time: number, bus: BusView, inside: boolean) => {
    if (source !== bus) {
      source = bus
      cast = bus.passengers.riders.map(voice)
      previous = -1
    }
    const dt = bus.ticks - previous
    if (!dt) return
    const live = previous >= 0 && dt > 0 && dt <= hz * 0.18
    previous = bus.ticks
    recent = live ? recent * Math.exp(-dt / (hz * 0.185)) : 0
    let count = 0
    for (const v of cast) {
      v.mark = v.touchdown(bus, live)
      if (v.mark) count++
    }
    if (!count) return
    const density = 1 / Math.sqrt(1 + 0.71 * (count - 1) + 0.53 * recent)
    recent += count
    for (const { r, mark, path, contact } of cast) {
      if (!mark) continue
      locate(contact, mark, path.stop, bus)
      const shoe = cues.city
      const floor = mark.support === 'floor',
        sill = mark.support === 'sill'
      const clip = sill
        ? shoe.heel
        : mark.support === 'road'
          ? shoe.step
          : !floor || path.seat > 0
            ? shoe.shuffle
            : mark.side < 0
              ? shoe.sole
              : shoe.step
      const age = path.leaving ? Math.max(0, bus.ticks - r.end) : Math.max(0, r.start - bus.ticks)
      const weight = sill ? 1 : floor ? 0.57 : mark.support === 'road' ? 0.68 : 0.43 / (1 + age / 84)
      const rate = 0.914 + ((r.seat * 13 + r.rank * 5 + mark.at) % 9) * 0.024 + mark.side * 0.032
      const emphasis = isBaker(r) ? 1.15 : 0.8 + (r.rank % 4) * 0.043
      const level = (inside ? 0.246 : 0.183) * weight * density * emphasis * (path.seat > 0 ? 0.45 : 1)
      const pan = floor ? Math.tanh(mark.x * 0.86) : r.door === frontDoor ? 0.51 : 0.14
      stage.shot(time, clip, level, rate, pan, contact)
    }
  }
}
