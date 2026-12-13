import nightTrace from '../src/bangkok/night-v5.json'
import { nightRules } from '../src/simulation/bangkok.ts'
import { type Replay, readReplay } from '../src/simulation/replay.ts'
import { speedrunReplay } from './bus-route.ts'

export const night = readReplay({ ...nightTrace, rules: nightRules })
export function fullSpeedrun(line = speedrunReplay(), ride = night): Replay {
  const commands = [...line.commands]
  for (let i = 0; i < ride.commands.length; i += 2) {
    commands.push(line.ticks + (ride.commands[i] ?? 0), ride.commands[i + 1] ?? 0)
  }
  return {
    ...ride,
    mode: 'speedrun',
    ticks: line.ticks + ride.ticks,
    targetTick: line.targetTick,
    cutCells: line.cutCells,
    fieldTicks: line.fieldTicks ?? 0,
    stops: line.stops ?? [],
    commands,
  }
}
