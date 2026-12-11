import type { Run } from './drive.ts'

// Synthesise a diesel pulse train, gearbox whine, tyre scrub and brake exhaust.
// Create the graph once on a user gesture, then smooth parameter changes.
function createMix(ctx: AudioContext) {
  const output = ctx.createGain()
  output.gain.value = 0
  output.connect(ctx.destination)
  function channel() {
    const level = ctx.createGain()
    level.gain.value = 0
    level.connect(output)
    return level
  }
  const engine = channel(),
    gearbox = channel(),
    scrub = channel(),
    air = channel()
  const motor = ctx.createOscillator()
  motor.setPeriodicWave(
    ctx.createPeriodicWave(
      new Float32Array(10),
      new Float32Array([0, 1, 0.43, 0.32, 0.18, 0.09, 0.13, 0.06, 0.025, 0.02]),
    ),
  )
  motor.connect(engine)
  motor.start()
  const whine = ctx.createOscillator()
  whine.connect(gearbox)
  whine.start()

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  function band(hz: number, q: number, destination: GainNode) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    source.connect(filter).connect(destination)
    return filter.frequency
  }
  const squeal = band(960, 10, scrub)
  band(1850, 5, scrub)
  band(3600, 0.8, air)
  source.start()
  let gear = 0,
    pressure = 0
  const shifts = [4.3, 7.6, 11.8, 17]
  return (bus: Run, active: boolean) => {
    const now = ctx.currentTime
    const speed = Math.abs(bus.speed)
    output.gain.setTargetAtTime(active ? 0.48 : 0, now, 0.025)
    if (!active) {
      pressure = 0
      air.gain.cancelScheduledValues(now)
      air.gain.setTargetAtTime(0, now, 0.015)
      return
    }
    while (gear < shifts.length - 1 && speed > shifts[gear]) gear++
    while (gear > 0 && speed < shifts[gear - 1] - 0.65) gear--
    const rpm = Math.max(650, (speed / shifts[gear]) * 1880) + (bus.throttle ? 180 : 0)
    motor.frequency.setTargetAtTime(rpm / 20, now, 0.095)
    engine.gain.setTargetAtTime(bus.throttle ? 0.31 : 0.155, now, 0.08)
    whine.frequency.setTargetAtTime(105 + speed * 23, now, 0.055)
    gearbox.gain.setTargetAtTime(Math.min(1, speed / 4) * (bus.throttle ? 0.024 : 0.009), now, 0.05)
    squeal.setTargetAtTime(830 + speed * 19 + bus.scrub * 130, now, 0.045)
    scrub.gain.setTargetAtTime(bus.scrub * 0.54, now, 0.05)
    if (bus.braking) pressure = Math.max(pressure, Math.min(1, speed / 7))
    if (pressure > 0 && (!bus.braking || !speed)) {
      air.gain.cancelScheduledValues(now)
      air.gain.setTargetAtTime(pressure * 0.38, now, 0.012)
      air.gain.setTargetAtTime(0, now + 0.04, 0.105)
      pressure = 0
    }
  }
}

export function busAudio() {
  let context: AudioContext | undefined
  let mix: ReturnType<typeof createMix> | undefined
  let audible = false
  return {
    unlock() {
      if (!window.AudioContext) return
      if (!context) {
        context = new AudioContext()
        mix = createMix(context)
      }
      if (context.state === 'suspended') void context.resume()
    },
    update(bus: Run, enabled: boolean) {
      if (!mix || (!enabled && !audible)) return
      audible = enabled
      mix(bus, enabled)
    },
    destroy() {
      void context?.close()
    },
  }
}
