import { validCommand } from './commands.ts'
import { Harvest, hz, rules } from './harvest.ts'
import { isSeed } from './random.ts'

export type Mode = 'campaign' | 'practice'
export type Replay = {
  format: 1
  rules: number
  mode: Mode
  seed: string
  ticks: number
  targetTick: number
  cutCells: number
  commands: number[]
}
export const maxTicks = hz * 60 * 30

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

  result(run: Harvest, mode: Mode): Replay | null {
    if (run.phase !== 'finished' || run.ticks > maxTicks) return null
    return {
      format: 1,
      rules,
      mode,
      seed: run.seed,
      ticks: run.ticks,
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
  if (!record(value) || value.format !== 1 || value.rules !== rules)
    throw new Error('Unsupported replay version')
  const { mode, seed, ticks, targetTick, cutCells, commands } = value
  if (
    (mode !== 'campaign' && mode !== 'practice') ||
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
      !validCommand(data)
    )
      throw new Error('Invalid input trace')
    trace.push(tick, data)
    previous = tick
  }
  const replay: Replay = { format: 1, rules, mode, seed, ticks, targetTick, cutCells, commands: trace }
  const run = new Harvest(seed),
    player = new Playback(replay)
  for (let tick = 0; tick < ticks; tick++) {
    run.step(player.input(tick))
    if (run.ticks !== tick + 1) throw new Error('Replay diverged')
  }
  if (run.phase !== 'finished' || targetTick !== run.targetTick || cutCells !== run.cutCells)
    throw new Error('Replay result mismatch')
  return replay
}
