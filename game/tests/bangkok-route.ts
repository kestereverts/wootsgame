import nightTrace from '../src/bangkok/night-v5.json'
import { safeRecoveryRules } from '../src/simulation/bangkok.ts'
import { harvestRules, taperedRules } from '../src/simulation/harvest.ts'
import { type Replay, readReplay, speedrunRules } from '../src/simulation/replay.ts'
import { speedrunReplay } from './bus-route.ts'
import recovery from './fixtures/bangkok-recovery-v6.json'
import currentTrace from './fixtures/bangkok-v14.json'

export const night = readReplay({ ...nightTrace, rules: safeRecoveryRules })
export const currentNight = readReplay(currentTrace)
export const safeLanding: Replay = {
  ...recovery,
  format: 1,
  mode: 'bangkok',
  rules: safeRecoveryRules,
  ticks: 51668,
  districts: [10701, 23336, 30112, 36879, 44899, 51668],
  passes: 66,
  strikes: 181,
}
export function fullSpeedrun(line = speedrunReplay(harvestRules), ride = night): Replay {
  const commands = [...line.commands]
  for (let i = 0; i < ride.commands.length; i += 2) {
    commands.push(line.ticks + (ride.commands[i] ?? 0), ride.commands[i + 1] ?? 0)
  }
  return {
    ...ride,
    rules: line.rules >= taperedRules ? line.rules : ride.rules,
    mode: 'speedrun',
    ticks: line.ticks + ride.ticks,
    targetTick: line.targetTick,
    cutCells: line.cutCells,
    fieldTicks: line.fieldTicks ?? 0,
    stops: line.stops ?? [],
    districts: [...(ride.districts ?? [])],
    commands,
  }
}

export function currentSpeedrun(): Replay {
  return fullSpeedrun(speedrunReplay(speedrunRules), currentNight)
}
