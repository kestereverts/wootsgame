import type { GraphNode } from 'playcanvas'
import { density, halfHeader } from '../simulation/field.ts'
import { hz, workingSpeed } from '../simulation/harvest.ts'

export const unit = (value: number) => Math.min(1, Math.max(0, value))
export const mix = (a: number, b: number, blend: number) => a + (b - a) * blend

export function follow(value: number, target: number, dt: number, response: number) {
  return mix(value, target, 1 - Math.exp(-dt / response))
}

export function cropFlow() {
  const capacity = 2 * halfHeader * density ** 2 * workingSpeed
  let harvested = 0,
    rate = 0
  return (cells: number, dt: number, prime = false) => {
    if (prime) {
      harvested = cells
      rate = 0
    } else if (dt > 0) {
      // The knife collects whole rows in bursts. Smooth before limiting so frame grouping cannot discard grain.
      rate = follow(rate, (cells - harvested) / (dt * capacity), dt, 0.18)
      harvested = cells
    }
    return unit(rate)
  }
}

export function transmission(bike: boolean) {
  const state = {
    rpm: bike ? 1450 : 710,
    load: 0,
    pressure: 0,
    overrun: 0,
    change: 0,
    lift: false,
  }
  let previous = 0,
    gear = 1,
    direction = 0,
    shiftTick = -hz
  let throttle = 0,
    lastLift = -hz
  function update(
    tick: number,
    target: number,
    demand: number,
    next: number,
    shifting = false,
    prime = false,
  ) {
    if (prime) {
      gear = next
      state.rpm = target
      state.load = throttle = demand
    }
    const dt = Math.min(0.15, (tick - previous) / hz)
    previous = tick
    state.change = 0
    state.lift = false
    if (gear !== next && (bike || tick - shiftTick > 0.52 * hz)) {
      if (gear > 0 && next > 0 && tick > 0) {
        direction = Math.sign(next - gear)
        state.change = direction
        shiftTick = tick
      }
      gear = next
    }
    const age = (tick - shiftTick) / hz
    const down = direction < 0
    const cut = bike ? (down ? 0.049 : 0.078) : 0.135
    const open = shifting ? 0 : unit((age - cut) / (bike ? 0.058 : 0.21))
    const blip = down ? Math.sin(Math.PI * unit(age / (bike ? 0.119 : 0.34))) : 0
    const redline = bike ? unit((target - 9650) / 455) : 0
    const limit = redline * (0.52 + 0.28 * Math.sin(0.49 * tick) + 0.18 * Math.sin(0.87 * tick))
    if (throttle > 0.53 && demand < 0.14 && state.rpm > 4550 && age > 0.15 && tick - lastLift > 0.36 * hz) {
      state.lift = true
      lastLift = tick
    }
    throttle = demand
    const revs = target * (1 - 0.016 * limit + blip * (bike ? 0.078 : 0.034))
    const response = bike ? (age < 0.14 ? 0.021 : 0.033) : age < 0.33 ? 0.108 : 0.164
    state.rpm = follow(state.rpm, revs, dt, response)
    state.load = follow(state.load, demand, dt, bike ? 0.047 : 0.135)
    state.pressure = unit((state.load * open + blip * 0.72) * (1 - limit))
    state.overrun = unit(1 - state.load * 2.4) * unit((state.rpm - (bike ? 2200 : 850)) / (bike ? 4500 : 820))
    return state
  }
  return update
}

export function contact() {
  let previous = -Infinity,
    speed = 0
  return (ticks: number, impact: number, velocity: number, prime = false) => {
    const fresh = impact > 0 && ticks - impact < 0.16 * hz
    const hit = !prime && fresh && impact - previous > 0.66 * hz
    if (fresh) previous = impact
    const lost = Math.max(0, speed - Math.abs(velocity))
    speed = Math.abs(velocity)
    return hit ? 0.19 + 0.81 * unit(lost / 9) : 0
  }
}

export type Listener = Pick<GraphNode, 'getPosition' | 'right' | 'forward' | 'up'>

export function bearing(
  listener: { readonly right: { readonly x: number; readonly z: number } } | undefined,
  heading: number,
  x: number,
  z: number,
  radius: number,
) {
  const right = listener?.right
  const side = right ? right.x * x + right.z * z : Math.cos(heading) * x + Math.sin(heading) * z
  return side / Math.hypot(radius, x, z)
}
