import { firstNightRules, forwardOnlyRules, NightRide, nightRules, reverseRules } from './bangkok.ts'
import { Bus, originalRouteRules, routeRules } from './bus.ts'
import { Horn, Pipe, validCommand } from './commands.ts'
import {
  burstRules,
  curvedRules,
  Harvest,
  harvestRules,
  hz,
  parkedRules,
  rules,
  shortBoostRules,
  taperedRules,
} from './harvest.ts'
import { isSeed } from './random.ts'

export type Mode = 'speedrun' | 'practice' | 'bus' | 'bangkok'
// Format 1 and personal-best keys must stay readable by earlier builds.
const storedSpeedrun = 'campaign'
export function storedMode(mode: Mode) {
  return mode === 'speedrun' ? storedSpeedrun : mode
}
export function currentRules(mode: Mode) {
  return mode === 'bus' ? routeRules : mode === 'bangkok' ? nightRules : harvestRules
}
export { routeRules }
export type Replay = {
  format: 1
  rules: number
  mode: Mode
  seed: string
  ticks: number
  targetTick: number
  cutCells: number
  commands: number[]
  fieldTicks?: number
  stops?: number[]
  districts?: number[]
  strikes?: number
  passes?: number
  wheelieMm?: number
}
export const maxTicks = hz * 60 * 30

export class Journey {
  readonly field = new Harvest()
  readonly bus = new Bus()
  private mode: Mode = 'practice'
  readonly ride = new NightRide()
  private version = rules
  get leg() {
    if (this.mode === 'bangkok') return 'bangkok'
    if (this.mode === 'bus') return 'city'
    if (this.mode === 'practice' || this.version === rules || this.field.phase !== 'finished') return 'field'
    return this.version >= firstNightRules && this.bus.finished ? 'bangkok' : 'city'
  }
  get inCity() {
    return this.leg === 'city'
  }
  get finished() {
    return this.leg === 'bangkok'
      ? this.ride.finished
      : this.inCity
        ? this.bus.finished
        : this.field.phase === 'finished'
  }
  get ticks() {
    return this.field.ticks + this.bus.ticks + this.ride.ticks
  }
  reset(mode: Mode, seed: string, version = currentRules(mode)) {
    this.mode = mode
    this.version = version
    this.ride.reset(seed, version)
    this.field.reset(seed, version >= taperedRules ? version : rules)
    this.bus.reset(version === originalRouteRules ? originalRouteRules : routeRules)
  }
  step(data: number) {
    if (this.leg === 'bangkok') this.ride.step(data, this.mode === 'speedrun')
    else if (this.inCity) this.bus.step(data, this.mode === 'speedrun')
    else this.field.step(data)
  }
}

export class Recorder {
  private readonly changes = new Uint32Array(2 * maxTicks)
  private count = 0
  private previous = 0

  reset() {
    this.count = this.previous = 0
  }

  record(tick: number, data: number) {
    if (data === this.previous || tick >= maxTicks) return
    this.changes[this.count++] = tick
    this.changes[this.count++] = data
    this.previous = data
  }

  result(run: Harvest, mode: Mode, bus?: Bus, ride?: NightRide): Replay | null {
    const ticks = run.ticks + (bus?.ticks ?? 0) + (ride?.ticks ?? 0)
    if ((ride ? !ride.finished : bus ? !bus.finished : run.phase !== 'finished') || ticks > maxTicks)
      return null
    return {
      format: 1,
      rules:
        (mode === 'practice' || mode === 'speedrun') && run.version >= taperedRules
          ? run.version
          : (ride?.version ?? bus?.version ?? rules),
      ...(ride
        ? {
            districts: [...ride.splitTicks],
            strikes: ride.strikes,
            passes: ride.passes,
            wheelieMm: Math.round(1000 * ride.bestLift),
          }
        : {}),
      ...(bus ? { fieldTicks: run.ticks, stops: [...bus.splitTicks] } : {}),
      mode,
      seed: run.seed,
      ticks,
      targetTick: run.targetTick,
      cutCells: run.cutCells,
      commands: Array.from(this.changes.subarray(0, this.count)),
    }
  }
}

export class Playback {
  private next = 0
  private current = 0
  readonly replay: Replay
  constructor(replay: Replay) {
    this.replay = replay
  }
  input(tick: number) {
    if (this.replay.commands[this.next] === tick) {
      this.current = this.replay.commands[this.next + 1] ?? 0
      this.next += 2
    }
    return this.current
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

export function readReplay(value: unknown): Replay {
  if (
    !record(value) ||
    value.format !== 1 ||
    (value.rules !== rules &&
      value.rules !== originalRouteRules &&
      value.rules !== routeRules &&
      value.rules !== firstNightRules &&
      value.rules !== forwardOnlyRules &&
      value.rules !== reverseRules &&
      value.rules !== nightRules &&
      value.rules !== taperedRules &&
      value.rules !== curvedRules &&
      value.rules !== parkedRules &&
      value.rules !== burstRules &&
      value.rules !== shortBoostRules &&
      value.rules !== harvestRules)
  )
    throw new Error('Unsupported replay version')
  const { seed, ticks, targetTick, cutCells, commands } = value
  const mode = value.mode === storedSpeedrun ? 'speedrun' : value.mode
  if (
    (mode !== 'speedrun' && mode !== 'practice' && mode !== 'bus' && mode !== 'bangkok') ||
    (mode === 'practice' &&
      value.rules !== rules &&
      value.rules !== taperedRules &&
      value.rules !== curvedRules &&
      value.rules !== parkedRules &&
      value.rules !== burstRules &&
      value.rules !== shortBoostRules &&
      value.rules !== harvestRules) ||
    (mode === 'bus' && value.rules !== routeRules && value.rules !== originalRouteRules) ||
    (mode === 'bangkok' &&
      (value.rules > nightRules ||
        value.rules < firstNightRules ||
        value.stops !== undefined ||
        value.fieldTicks !== undefined)) ||
    ((value.rules < firstNightRules || mode === 'practice') &&
      (value.districts !== undefined ||
        value.strikes !== undefined ||
        value.wheelieMm !== undefined ||
        value.passes !== undefined)) ||
    !isSeed(seed) ||
    typeof ticks !== 'number' ||
    !Number.isInteger(ticks) ||
    ticks < 1 ||
    ticks > maxTicks ||
    typeof targetTick !== 'number' ||
    typeof cutCells !== 'number' ||
    !Array.isArray(commands) ||
    commands.length < 2 ||
    commands.length % 2 ||
    commands.length > ticks * 2 ||
    commands[0] !== 0
  )
    throw new Error('Invalid run')
  let previous = -1
  const trace: number[] = []
  for (let i = 0; i < commands.length; i += 2) {
    const tick: unknown = commands[i],
      data: unknown = commands[i + 1]
    if (
      typeof tick !== 'number' ||
      !Number.isInteger(tick) ||
      tick <= previous ||
      tick >= ticks ||
      typeof data !== 'number' ||
      !validCommand(data, value.rules !== rules)
    )
      throw new Error('Invalid input trace')
    trace.push(tick, data)
    previous = tick
  }
  const replay: Replay = {
    format: 1,
    rules: value.rules,
    mode,
    seed,
    ticks,
    targetTick,
    cutCells,
    commands: trace,
  }
  const run = new Journey(),
    player = new Playback(replay)
  run.reset(mode, seed, value.rules)
  for (let tick = 0; tick < ticks; tick++) {
    const data = player.input(tick)
    if (run.leg === 'field' && value.rules < burstRules && data & Horn)
      throw new Error('Invalid field command')
    if (run.leg === 'bangkok' && data & Pipe) throw new Error('Invalid bike command')
    run.step(data)
    if (run.ticks !== tick + 1) throw new Error('Replay diverged')
  }
  if (value.rules >= firstNightRules && mode !== 'practice') {
    const stages: unknown = value.districts
    const ride = run.ride
    if (
      !Array.isArray(stages) ||
      stages.length !== ride.splitTicks.length ||
      ride.splitTicks.some((tick, i) => tick !== stages[i]) ||
      value.strikes !== ride.strikes ||
      value.passes !== ride.passes ||
      value.wheelieMm !== Math.round(1000 * ride.bestLift)
    )
      throw new Error('Bangkok result mismatch')
    replay.districts = [...ride.splitTicks]
    replay.strikes = ride.strikes
    replay.passes = ride.passes
    replay.wheelieMm = Math.round(1000 * ride.bestLift)
  }
  if (mode === 'practice' && (value.fieldTicks !== undefined || value.stops !== undefined))
    throw new Error('Invalid practice splits')
  if (value.rules !== rules && mode !== 'bangkok' && mode !== 'practice') {
    const splits: unknown = value.stops
    if (
      value.fieldTicks !== run.field.ticks ||
      !Array.isArray(splits) ||
      splits.length !== 4 ||
      run.bus.splitTicks.some((tick, i) => tick !== splits[i])
    )
      throw new Error('Replay split mismatch')
    replay.fieldTicks = run.field.ticks
    replay.stops = [...run.bus.splitTicks]
  }
  if (!run.finished || targetTick !== run.field.targetTick || cutCells !== run.field.cutCells)
    throw new Error('Replay result mismatch')
  return replay
}
