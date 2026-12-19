import { Brake, command, Header, Pipe } from '../src/simulation/commands.ts'
import { length, trailerZ, width } from '../src/simulation/field.ts'
import { approachAngle, Harvest, harvestRules, hz, rules, taperedRules } from '../src/simulation/harvest.ts'
import { Recorder } from '../src/simulation/replay.ts'

export function fieldRun(digital = false, version = rules) {
  const run = new Harvest(undefined, version)
  const recorder = new Recorder()
  function input(data: number) {
    recorder.record(run.ticks, data)
    run.step(data)
    if (run.ticks > hz * 240 || run.impact)
      throw new Error(`Blocked at ${run.x}, ${run.z} after ${run.ticks} ticks`)
  }
  input(Header)
  for (let row = 0; row < 5; row++) {
    const sign = row % 2 === 0 ? 1 : -1
    const heading = sign === 1 ? 0 : Math.PI
    const x = width * (0.4 - row * 0.2)
    if (version >= taperedRules && row === 4) input(Pipe)
    while (-sign * run.z < length / 2 + 0.5) {
      const error = approachAngle(heading - run.heading)
      const aim = error + (x - run.x) * 0.18 * sign
      input(command(1, digital ? 0 : aim * 2.7))
    }
    if (import.meta.main)
      console.log({
        row,
        x: run.x,
        z: run.z,
        heading: run.heading,
        seconds: run.ticks / hz,
        coverage: run.cutCells / run.area,
        truck: run.truckZ,
        unloaded: run.unloaded,
      })
    if (row === 4) break
    while (Math.abs(approachAngle(run.heading - heading)) < Math.PI - 0.1075) input(command(1, -sign))
    while (run.steer !== 0) input(command(1, 0))
  }
  if (!run.pipeOut) input(Pipe)
  while (run.z > trailerZ + 1.5) input(command(1, 0))
  while (run.phase !== 'finished') input(Brake)
  const result = recorder.result(run, version >= taperedRules ? 'practice' : 'speedrun')
  if (!result) throw new Error('Missing recording')
  return result
}
if (import.meta.main) {
  const replay = fieldRun(true, harvestRules)
  console.log(replay.ticks / hz, replay.targetTick / hz, replay.commands.length / 2)
}
