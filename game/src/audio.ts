import type { Settings } from './records.ts'
import { headerTime, hz, pipeTime, type View } from './simulation/harvest.ts'
import { campaignSeed, stream } from './simulation/random.ts'

function soundscape(context: AudioContext) {
  function gain(out: AudioNode) {
    const node = context.createGain()
    node.gain.value = 0
    node.connect(out)
    return node
  }
  const master = gain(context.destination)
  function tone(out: AudioNode, type: OscillatorType, frequency: number) {
    const source = context.createOscillator()
    source.type = type
    source.frequency.value = frequency
    source.connect(out)
    source.start()
    return source.frequency
  }
  const random = stream(campaignSeed, 'wind')
  const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)
  const channel = noise.getChannelData(0)
  for (let i = 0; i < channel.length; i++) channel[i] = 2 * random() - 1
  function breeze(frequency: number, q: number) {
    const src = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      level = gain(master)
    src.buffer = noise
    src.loop = true
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = q
    src.connect(filter)
    filter.connect(level)
    src.start()
    return level.gain
  }
  const wind = breeze(490, 0.67),
    grain = breeze(3200, 0.7),
    chassis = breeze(99, 1.8),
    hydraulics = breeze(720, 5),
    thud = breeze(140, 0.72)
  const motor = gain(master),
    reel = gain(master),
    score = gain(master)
  const diesel = tone(motor, 'triangle', 44),
    pump = tone(motor, 'sine', 91),
    rotor = tone(reel, 'triangle', 126)
  const harmony = [146.83, 220, 277.18, 329.63, 440]
  const pads = harmony.map((f) => {
    const level = gain(score)
    tone(level, 'sine', f)
    tone(level, 'sine', f + 0.37)
    return level.gain
  })
  const bird = gain(master),
    chirp = tone(bird, 'sine', 2350)
  const keys = gain(score),
    note = tone(keys, 'sine', 440)
  const phrase = [69, 73, 76, 0, 74, 73, 69, 0, 66, 69, 73, 0, 71, 69, 64, 0]
  let last = 0,
    beat = -1

  return (run: View, settings: Settings, menu: boolean, quiet: boolean) => {
    const t = context.currentTime
    if (t - last < 0.03 && t >= last) return
    last = t
    const working = !menu && run.phase !== 'finished' && run.phase !== 'ready' && !quiet
    const speed = Math.abs(run.speed)
    const spinning = working ? run.header / headerTime : 0
    const cutting = run.lastCut > 0 && run.ticks - run.lastCut < hz * 0.22
    const frequency = 40 + speed * 3.1 + spinning * 9 + Math.sin(t * 7) * 0.5
    master.gain.setTargetAtTime(settings.sound && !document.hidden ? 0.5 : 0, t, 0.05)
    score.gain.setTargetAtTime(settings.music ? (menu ? 0.069 : 0.021) : 0, t, 0.45)
    wind.setTargetAtTime(0.072 + 0.025 * Math.sin(t * 0.61), t, 0.3)
    const moving = (run.header > 0 && run.header < headerTime) || (run.pipe > 0 && run.pipe < pipeTime)
    hydraulics.setTargetAtTime(working && moving ? 0.14 : 0, t, 0.054)
    thud.setTargetAtTime(working && run.impact && run.ticks - run.impact < 12 ? 0.56 : 0, t, 0.032)
    const call = t % 14.5,
      syllable = call % 0.29
    bird.gain.setTargetAtTime(call < 0.85 && syllable < 0.13 ? 0.009 : 0, t, 0.021)
    chirp.setTargetAtTime(1940 + 530 * Math.sin(syllable * 22) + 190 * call, t, 0.018)
    const next = Math.floor(t / 1.82)
    if (next !== beat) {
      beat = next
      const pitch = phrase[next % phrase.length]
      if (pitch) {
        note.setValueAtTime(440 * 2 ** ((pitch - 69) / 12), t)
        keys.gain.cancelScheduledValues(t)
        keys.gain.setTargetAtTime(0.31, t, 0.012)
        keys.gain.setTargetAtTime(0, t + 0.061, 0.374)
      }
    }
    diesel.setTargetAtTime(frequency, t, 0.083)
    pump.setTargetAtTime(2.019 * frequency, t, 0.125)
    rotor.setTargetAtTime(89 + speed * 10, t, 0.1)
    motor.gain.setTargetAtTime(working ? 0.105 : 0, t, 0.15)
    reel.gain.setTargetAtTime(0.026 * spinning, t, 0.09)
    grain.setTargetAtTime(!working ? 0 : run.phase === 'unloading' ? 0.15 : cutting ? 0.063 : 0, t, 0.125)
    chassis.setTargetAtTime(working ? 0.18 + speed * 0.04 : 0, t, 0.1)
    for (let i = 0; i < pads.length; i++)
      pads[i]?.setTargetAtTime((0.5 + 0.45 * Math.sin(t * (0.27 + 0.067 * i) + i * 2.9)) / (i + 1), t, 0.38)
  }
}

export function audio() {
  let context: AudioContext | undefined, mix: ReturnType<typeof soundscape> | undefined
  function unlock() {
    if (!window.AudioContext) return
    if (!context) {
      context = new AudioContext()
      mix = soundscape(context)
    }
    if (context.state === 'suspended') void context.resume()
  }
  function suspend() {
    if (context?.state === 'running') void context.suspend()
  }
  function destroy() {
    if (context) void context.close()
    context = undefined
    mix = undefined
  }
  return {
    unlock,
    destroy,
    suspend,
    update: (run: View, settings: Settings, menu: boolean, paused: boolean) =>
      mix?.(run, settings, menu, paused),
  }
}
