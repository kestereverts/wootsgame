import { approachRules } from '../src/simulation/approaches.ts'
import { angle, brakeRate } from '../src/simulation/articulation.ts'
import { Bus, signalState, signalZ } from '../src/simulation/bus.ts'
import { Brake, command, Header, Pipe } from '../src/simulation/commands.ts'
import { harvestRules, hz, rules, taperedRules } from '../src/simulation/harvest.ts'
import { speedrunSeed } from '../src/simulation/random.ts'
import { type Replay, routeRules, speedrunRules } from '../src/simulation/replay.ts'
import { pointAt, roadLength, route, smooth, stops } from '../src/simulation/streets.ts'
import { fieldRun } from './route.ts'

export const bakeryDrive = {
  ticks: 1032,
  commands: [
    0,
    command(1, 0),
    216,
    command(1, 1),
    263,
    command(1, 0),
    527,
    command(1, -1),
    559,
    command(1, 0),
    750,
    Brake,
  ],
}

export function busDrive(long = false, digital = true, cadence = 0, version = routeRules) {
  const run = new Bus()
  if (version !== routeRules) run.reset(version)
  if (run.revisedStops && digital && !cadence) cadence = 15
  const path = route(long)
  const distances = stops.map(
    (stop) =>
      path.reduce(
        (best, p) =>
          Math.hypot(p.x - stop.x, p.z - stop.z) < Math.hypot(best.x - stop.x, best.z - stop.z) ? p : best,
        path[0] ?? stop,
      ).s,
  )
  const commands: number[] = []
  let last = -1
  let index = 0
  const b = run.body
  const look = { x: 0, z: 0, s: 0, h: 0 }
  const entryLanes = [3.48, 1.32, 2.18, 1.52]
  const trace = (msg: string) => [
    msg,
    run.stop,
    run.ticks,
    (run.ticks / hz).toFixed(2),
    run.x.toFixed(2),
    run.z.toFixed(2),
    b.h.toFixed(3),
    b.tail.toFixed(3),
    b.speed.toFixed(2),
    run.side.toFixed(2),
    run.along.toFixed(2),
    run.aligned,
  ]
  function drive(data: number) {
    if (data !== last) {
      commands.push(run.ticks, data)
      last = data
    }
    run.step(data)
    if (run.ticks > hz * 280 || run.impact)
      throw new Error(
        JSON.stringify([trace(run.obstruction ?? 'timeout'), run.traffic.map((c) => [c.x, c.z])]),
      )
  }
  while (!run.finished) {
    if ((!b.speed && Math.abs(run.along) < 3 && Math.abs(run.side) < 4) || run.service !== 'driving') {
      if (run.service === 'driving') {
        if (import.meta.main) console.log(trace('stopped'))
        if (!run.aligned) throw new Error(JSON.stringify(trace('missed')))
        drive((run.eligible ? 0 : Pipe) | Header)
      } else if (run.service === 'boarding' && !run.closeQueued) drive(Header)
      else drive(0)
      continue
    }
    const front = 7.5
    const x = run.x + front * Math.sin(b.h),
      z = run.z - front * Math.cos(b.h)
    let near = Infinity,
      progress = 0
    for (let i = index; i < Math.min(index + 18, path.length); i++) {
      const p = path[i]
      if (!p) break
      const gap = Math.hypot(x - p.x, z - p.z)
      if (gap < near) {
        index = i
        near = gap
        progress = p.s + (x - p.x) * Math.sin(p.h) - (z - p.z) * Math.cos(p.h)
      } else if (gap > near + 6) break
    }
    const remain = (distances[run.stop] ?? 0) - progress + front
    const s = Math.min(roadLength(path), progress + 6 + b.speed * 0.64)
    const lane =
      run.stop === 3 && remain < 100
        ? 1.365
        : 2.58 - Math.min(1, Math.max(0, angle(pointAt(path, s + 5).h - pointAt(path, s - 7).h) * 3)) * 1.45
    let offset =
      lane +
      (run.target.edge -
        (run.stop === 3 ? 1.409 : run.stop === 2 ? (cadence ? 1.45 : 1.302) : 1.507) -
        lane) *
        Math.min(1, Math.max(0, ((run.stop === 3 ? 37.26 : 60) - remain) / (run.stop === 3 ? 18 : 30)))
    if (run.revisedStops && remain < 82) {
      const start = entryLanes[run.stop] ?? lane
      const along = s - (run.stop < 2 ? run.target.s : (distances[run.stop] ?? 0))
      offset =
        start +
        (run.target.edge - 1.74 - start) * smooth((along + (run.stop ? 31 : 26)) / (run.stop ? 22 : 18))
    }
    pointAt(path, s, offset, look)
    const aim = Math.atan2(look.x - x, z - look.z)
    const turn = angle(aim - b.h)
    const desired = Math.max(-1, Math.min(1, turn * 2.7))
    const steer = digital
      ? Math.abs(turn) > (cadence ? 0.024 : 0.006) &&
        Math.abs(b.steer) < Math.max(0.049, Math.abs(desired) * 0.77)
        ? Math.sign(turn)
        : 0
      : desired
    let limit = cadence ? 12.5 : 13.7
    if (run.revisedStops) {
      limit = Math.min(limit, Math.sqrt(8.5 ** 2 + Math.max(0, remain - 60) * 4.7))
      // Let the oncoming coach clear the boulevard junction before joining the bridge.
      if (long && run.stop === 2 && run.x < 74) limit = 8.5
    }
    for (let i = 0; i < 40; i += 4) {
      const h = pointAt(path, progress + i, 0, look).h
      const d = Math.abs(angle(pointAt(path, progress + i + 7, 0, look).h - h))
      if (d > 0.03) limit = Math.min(limit, Math.sqrt((7 * 1.65) / d + Math.max(0, i - 5) * 4.7))
    }
    let gap = remain
    if (remain < 29 && Math.abs(run.side) < 8) gap = -run.along
    const stopLine = signalZ - run.z - 10.45
    if (
      Math.abs(run.x - 535) < 10 &&
      stopLine > 0 &&
      stopLine < 50 &&
      (signalState(run.ticks) === 'red' ||
        (signalState(run.ticks) === 'amber' && stopLine > (b.speed * b.speed) / (2 * brakeRate) + 1))
    )
      gap = Math.min(gap, stopLine - 0.8)
    const stop = gap <= (b.speed * b.speed) / (2 * brakeRate) + 0.27
    if (import.meta.main && run.ticks % 120 < 3)
      console.log(trace('go'), progress.toFixed(0), limit.toFixed(1), turn.toFixed(2))
    const dt = cadence || (digital ? 5 : 3)
    const data = command(
      !stop && b.speed < limit - 0.17 ? 1 : 0,
      steer,
      stop || b.speed > limit + 0.3 ? Brake : 0,
    )
    for (let i = 0; i < dt; i++) drive(data)
  }
  return { ticks: run.ticks, splits: run.splitTicks, commands }
}
export function busReplay(
  long = false,
  cadence = 0,
  version: typeof routeRules | typeof approachRules = routeRules,
): Replay {
  const r = busDrive(long, true, cadence, version)
  return {
    format: 1,
    rules: version,
    mode: 'bus',
    seed: speedrunSeed,
    ticks: r.ticks,
    fieldTicks: 0,
    targetTick: 0,
    cutCells: 0,
    commands: r.commands,
    stops: r.splits,
  }
}
export function speedrunReplay(version = rules): Replay {
  const current = version === speedrunRules
  const field = fieldRun(true, current ? harvestRules : version)
  const bus = busReplay(false, 0, current ? approachRules : routeRules)
  const commands = [...field.commands]
  for (let i = 0; i < bus.commands.length; i += 2) {
    commands.push(field.ticks + (bus.commands[i] ?? 0), bus.commands[i + 1] ?? 0)
  }
  return {
    ...field,
    mode: 'speedrun',
    rules: version >= taperedRules ? version : routeRules,
    fieldTicks: field.ticks,
    ticks: field.ticks + bus.ticks,
    stops: bus.stops ?? [],
    commands,
  }
}
if (import.meta.main) {
  const r = busDrive(process.argv.includes('long'), !process.argv.includes('pad'))
  console.log(r.ticks / hz, r.splits, r.commands.length / 2)
}
