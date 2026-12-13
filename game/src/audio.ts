import type { Settings } from './records.ts'
import { angle } from './simulation/articulation.ts'
import type { RideView } from './simulation/bangkok.ts'
import { type BusView, revs } from './simulation/bus.ts'
import { headerTime, hz, pipeTime, type View } from './simulation/harvest.ts'
import { speedrunSeed, stream } from './simulation/random.ts'
import { covered, filmDepth } from './simulation/water.ts'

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
  const random = stream(speedrunSeed, 'wind')
  const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)
  const channel = noise.getChannelData(0)
  for (let i = 0; i < channel.length; i++) channel[i] = 2 * random() - 1
  function breeze(frequency: number, q: number, out: AudioNode = master) {
    const src = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      level = gain(out)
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
  const blower = breeze(238, 0.99),
    suspension = breeze(2600, 1.1),
    compressor = breeze(1540, 4)
  const sidewall = breeze(111, 4),
    piston = breeze(856, 3.55),
    latch = breeze(630, 1.7)
  const rumble = gain(master),
    warning = gain(master),
    bell = gain(master),
    friend = gain(master),
    reply = gain(master)
  const firing = tone(rumble, 'triangle', 108),
    alternator = tone(rumble, 'sine', 223)
  tone(warning, 'sine', 876)
  tone(bell, 'sine', 980)
  tone(bell, 'sine', 1467)
  tone(friend, 'triangle', 333)
  tone(friend, 'triangle', 417)
  tone(reply, 'triangle', 308)
  tone(reply, 'triangle', 391)
  let lastService = '',
    lastSpeed = 0,
    lastStop = -1,
    previousTick = 0
  let seal = 0,
    brake = 0,
    ding = 0
  function street(bus: BusView | null, t: number, cab: boolean) {
    const b = bus?.body
    const velocity = Math.abs(b?.speed ?? 0)
    const speed = velocity / 16
    const service = bus?.service ?? ''
    if (!bus || bus.ticks < previousTick) {
      lastStop = bus?.stop ?? -1
      lastSpeed = seal = brake = ding = 0
      lastService = ''
    }
    if (bus) {
      if (service !== lastService) {
        if (lastService === 'closing' || lastService === 'opening') seal = t
        if (service === 'closing') ding = t
      }
      if (lastStop >= 0 && lastStop !== bus.stop) ding = t
      if (!velocity && lastSpeed > 0) brake = t
    }
    const shift = bus ? revs(bus) : 710
    const idle = shift * 0.05 * (1 + 0.013 * Math.sin(t * 9.304) + 0.009 * Math.sin(t * 21.43))
    const load = b?.throttle ? 1 : 0.52
    const fader = bus ? (cab ? 0.68 : 1) : 0
    firing.setTargetAtTime(idle * 3, t, 0.056)
    alternator.setTargetAtTime(idle * 4.02, t, 0.1)
    rumble.gain.setTargetAtTime(fader * (0.019 + 0.019 * load), t, 0.08)
    blower.setTargetAtTime(fader * (0.077 + 0.123 * load + 0.06 * speed), t, load === 1 ? 0.26 : 1.04)
    sidewall.setTargetAtTime(
      fader *
        Math.min(
          0.39,
          (b?.scrub ?? 0) * 0.47 + Math.max(0, Math.abs(angle((b?.h ?? 0) - (b?.tail ?? 0))) - 0.43) * 0.23,
        ) *
        speed,
      t,
      0.103,
    )
    const lowering = service === 'lowering'
    const hiss = lowering ? 0.133 * (1.1 - (bus?.kneel ?? 0) * 0.82) : t - brake < 0.241 && brake ? 0.079 : 0
    suspension.setTargetAtTime(fader * hiss, t, 0.038)
    compressor.setTargetAtTime(service === 'rising' ? 0.066 * (0.4 + (bus?.kneel ?? 0)) : 0, t, 0.092)
    piston.setTargetAtTime(service === 'opening' || service === 'closing' ? 0.096 : 0, t, 0.046)
    latch.setTargetAtTime(seal && t - seal < 0.078 ? 0.285 : 0, t, 0.017)
    warning.gain.setTargetAtTime(b && b.speed < -0.1 && (bus?.ticks ?? 0) % 97 < 37 ? 0.052 : 0, t, 0.03)
    bell.gain.setTargetAtTime(
      ding && t - ding < 0.083 ? 0.026 : 0,
      t,
      ding && t - ding < 0.083 ? 0.009 : 0.176,
    )
    const signal = bus?.horn ? (bus.ticks - bus.horn) / hz : 10
    const answer = bus?.reply ? (bus.ticks - bus.reply) / hz : 10
    friend.gain.setTargetAtTime(
      fader * (signal < 0.161 || (signal > 0.252 && signal < 0.496) ? 0.054 : 0),
      t,
      0.034,
    )
    reply.gain.setTargetAtTime(fader * (answer < 0.31 ? 0.087 : 0), t, 0.021)
    lastStop = bus?.stop ?? -1
    lastService = service
    previousTick = bus?.ticks ?? 0
    lastSpeed = velocity
    return idle
  }
  const bike = gain(master),
    pipes = gain(bike),
    crossing = gain(bike),
    bikeHorn = gain(bike)
  const twin = context.createOscillator()
  const real = new Float32Array(23),
    imag = new Float32Array(23)
  for (let i = 1; i < real.length; i++) {
    const phase = i * Math.PI * 0.75
    const resonance = Math.exp(-0.185 * i) * (i < 3 ? 0.91 : 1)
    real[i] = (1 + Math.cos(phase)) * resonance
    imag[i] = Math.sin(phase) * resonance
  }
  twin.setPeriodicWave(context.createPeriodicWave(real, imag))
  const silencer = context.createBiquadFilter()
  silencer.type = 'lowpass'
  silencer.Q.value = 0.55
  twin.connect(silencer)
  silencer.connect(pipes)
  const intake = gain(bike),
    rumbling = tone(intake, 'triangle', 60)
  twin.start()
  const rain = breeze(3950, 0.64, bike),
    spray = breeze(1300, 0.79, bike),
    rail = breeze(155, 0.9, bike)
  const panner = context.createStereoPanner()
  panner.connect(bike)
  const passing = breeze(677, 1.3, panner)
  const passingMotor = gain(panner),
    passingNote = tone(passingMotor, 'triangle', 149)
  const bearings = breeze(1960, 2.1, bike),
    expansion = breeze(85, 1.56, bike)
  tone(crossing, 'sine', 841)
  tone(crossing, 'sine', 1261)
  tone(bikeHorn, 'triangle', 511)
  tone(bikeHorn, 'triangle', 638)
  const pulse = gain(bike),
    bass = tone(pulse, 'triangle', 73)
  const bassLine = [38, 38, 45, 41, 34, 41, 36, 43]
  function avenue(run: RideView | null, t: number, inside: boolean, music: boolean) {
    bike.gain.setTargetAtTime(run ? 1 : 0, t, 0.068)
    if (!run) return
    const b = run.bike,
      speed = b.speed / 47
    const bank = Math.abs(b.lean),
      load = Math.max(0, Math.min(1, b.acceleration / 4))
    const roof = covered(run.s)
    const limit = Math.max(0, (b.rpm - 9310) / 900)
    const cut = limit * (0.49 + 0.32 * Math.sin(t * 35) + 0.17 * Math.sin(t * 61.4))
    const frequency = (b.rpm / 120) * (1 + 0.004 * Math.sin(27.5 * t) - 0.021 * cut)
    twin.frequency.setTargetAtTime(frequency, t, 0.014)
    silencer.frequency.setTargetAtTime(
      399 + 1450 * load + 718 * bank + (roof ? 321 : 0) + 185 * (1 - cut),
      t,
      0.08,
    )
    pipes.gain.setTargetAtTime(
      (b.shift ? 0.035 : 0.108 + 0.081 * load + 0.038 * bank - 0.038 * cut) * (inside ? 0.78 : 1),
      t,
      0.028,
    )
    rumbling.setTargetAtTime(frequency * 1.993, t, 0.043)
    intake.gain.setTargetAtTime((0.029 + 0.034 * load + 0.019 * bank) * (1 - 0.59 * cut), t, 0.032)
    rain.setTargetAtTime(roof ? 0.012 : 0.067 + 0.018 * Math.sin(2.6 * t), t, 0.32)
    const water = Math.min(1.38, Math.sqrt(filmDepth(run.x, run.s) * 1360))
    spray.setTargetAtTime(
      speed * (inside ? 0.113 : 0.156) * (0.33 + 0.84 * water) * (1 + 0.37 * bank),
      t,
      0.084,
    )
    expansion.setTargetAtTime(roof ? 0.28 * speed : 0.038 * speed, t, 0.25)
    let rush = 0,
      pan = 0,
      doppler = 0
    for (const car of run.traffic) {
      const along = car.s - run.s
      if (Math.abs(along) > 15) continue
      const side = car.x - run.x
      const intensity =
        Math.abs(car.speed * car.direction - b.speed) / (31 + 5 * (side * side + along * along))
      if (intensity > rush) {
        rush = intensity
        pan = Math.sign(side) * 0.82
        doppler = (car.shape === 'scooter' ? 196 : 118) * (1 + (0.21 * along) / Math.sqrt(4 + along * along))
      }
    }
    panner.pan.setTargetAtTime(pan, t, 0.039)
    passing.setTargetAtTime(Math.min(0.47, rush * 0.44), t, 0.064)
    passingMotor.gain.setTargetAtTime(Math.min(0.115, rush * 0.115), t, 0.071)
    if (doppler) passingNote.setTargetAtTime(doppler, t, 0.043)
    const train = run.nextCrossing
    const warning = train?.lights ? Math.max(0, 1 - (train.s - run.s) / 315) : 0
    const atTrack = train?.blocked ? Math.max(0, 1 - (train.s - run.s) / 114) : 0
    const seconds = run.ticks / hz
    crossing.gain.setTargetAtTime(warning * 0.065 * Math.exp(-10 * (seconds % 0.53)), t, 0.022)
    const joint = Math.sin(seconds * 14) ** 8
    rail.setTargetAtTime(atTrack * (0.49 + 0.44 * joint), t, 0.042)
    bearings.setTargetAtTime(atTrack * (0.029 + 0.17 * joint), t, 0.017)
    bikeHorn.gain.setTargetAtTime(run.horn && run.ticks - run.horn < 26 ? 0.095 : 0, t, 0.019)
    const bar = seconds * 1.9
    bass.setTargetAtTime(440 * 2 ** (((bassLine[Math.floor(bar / 2) % 8] ?? 38) - 69) / 12), t, 0.05)
    pulse.gain.setTargetAtTime(music ? 0.076 * Math.exp(-4.2 * (bar % 1)) : 0, t, 0.026)
  }
  let last = 0,
    beat = -1

  return (
    run: View,
    settings: Settings,
    menu: boolean,
    quiet: boolean,
    city: BusView | null,
    cab: boolean,
    ride: RideView | null,
  ) => {
    const t = context.currentTime
    if (t - last < 0.03 && t >= last) return
    last = t
    const bus = quiet ? null : city
    const idle = street(bus, t, cab)
    avenue(quiet ? null : ride, t, cab, settings.music)
    const working = !menu && !city && !ride && run.phase !== 'finished' && run.phase !== 'ready' && !quiet
    const speed = Math.abs(bus?.body.speed ?? run.speed)
    const spinning = working ? run.header / headerTime : 0
    const cutting = run.lastCut > 0 && run.ticks - run.lastCut < hz * 0.22
    const frequency = bus ? idle : 40 + speed * 3.1 + spinning * 9 + Math.sin(t * 7) * 0.5
    master.gain.setTargetAtTime(settings.sound && !document.hidden ? 0.5 : 0, t, 0.05)
    score.gain.setTargetAtTime(settings.music ? (menu ? 0.069 : 0.021) : 0, t, 0.45)
    wind.setTargetAtTime(
      bus?.body.speed ? (cab ? 0.04 : 0.076) + speed * 0.009 : 0.072 + 0.025 * Math.sin(t * 0.61),
      t,
      0.3,
    )
    const moving = (run.header > 0 && run.header < headerTime) || (run.pipe > 0 && run.pipe < pipeTime)
    hydraulics.setTargetAtTime(working && moving ? 0.14 : 0, t, 0.054)
    const impact = ride
      ? !quiet && ride.impact && ride.ticks - ride.impact < 15
      : bus
        ? bus.impact && bus.ticks - bus.impact < 12
        : working && run.impact && run.ticks - run.impact < 12
    thud.setTargetAtTime(impact ? 0.56 : 0, t, 0.032)
    const call = t % 14.5,
      syllable = call % 0.29
    bird.gain.setTargetAtTime(
      !ride && (!city || bus?.stop === 2) && call < 0.85 && syllable < 0.13 ? 0.009 : 0,
      t,
      0.021,
    )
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
    motor.gain.setTargetAtTime(
      bus ? (cab ? 0.065 : 0.105) + (bus.body.throttle ? 0.054 : 0) : working ? 0.105 : 0,
      t,
      0.15,
    )
    reel.gain.setTargetAtTime(0.026 * spinning, t, 0.09)
    grain.setTargetAtTime(!working ? 0 : run.phase === 'unloading' ? 0.15 : cutting ? 0.063 : 0, t, 0.125)
    chassis.setTargetAtTime(
      bus?.body.speed ? 0.085 + speed * 0.014 : working ? 0.18 + speed * 0.04 : 0,
      t,
      0.1,
    )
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
    update: (
      run: View,
      settings: Settings,
      menu: boolean,
      paused: boolean,
      bus: BusView | null,
      cab: boolean,
      ride: RideView | null,
    ) => mix?.(run, settings, menu, paused, bus, cab, ride),
  }
}
