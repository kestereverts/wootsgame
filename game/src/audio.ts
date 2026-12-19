import type { Listener } from './audio/drive.ts'
import { type Library, mixer, type PlaybackState } from './audio/mix.ts'
import { type Bank, gain, type Place, type Sounds, smooth } from './audio/voices.ts'
import type { BusCamera } from './city/cameras.ts'
import type { Settings } from './records.ts'
import type { RideView } from './simulation/bangkok.ts'
import type { BusView } from './simulation/bus.ts'
import type { View } from './simulation/harvest.ts'

async function fetchBank(filename: string, signal: AbortSignal) {
  try {
    const response = await fetch(`./audio/${filename}`, { signal })
    if (!response.ok) throw new Error(`Missing audio: ${filename}`)
    return await response.arrayBuffer()
  } catch (error: unknown) {
    if (!signal.aborted) console.warn('Audio layer unavailable', filename, error)
    return null
  }
}

function contextError(error: unknown) {
  // A page can leave the document between blur and completion of the suspend request.
  if (!document.hidden) console.warn('Audio context unavailable', error)
}

function library(context: AudioContext, signal: AbortSignal, initial?: ReturnType<typeof fetchBank>) {
  const start: Bank = { buffer: null }
  const shared: Bank = { buffer: null }
  const sounds = (): Sounds => ({ start, shared, local: { buffer: null }, air: { buffer: null } })
  const banks: Library = { field: sounds(), city: sounds(), bangkok: sounds() }
  const pending = new Map<Bank, Promise<void>>()
  async function decode(bank: Bank, filename: string, request?: ReturnType<typeof fetchBank>) {
    for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
      const data = await (attempt === 0 && request ? request : fetchBank(filename, signal))
      if (!data || signal.aborted) continue
      try {
        const buffer = await context.decodeAudioData(data)
        if (!signal.aborted) bank.buffer = buffer
        break
      } catch (error: unknown) {
        if (!signal.aborted) console.warn('Invalid audio layer', filename, error)
      }
    }
  }
  function load(bank: Bank, filename: string, request?: ReturnType<typeof fetchBank>) {
    if (bank.buffer) return
    const loading = pending.get(bank)
    if (loading) return loading
    const work = decode(bank, filename, request).finally(() => pending.delete(bank))
    pending.set(bank, work)
    return work
  }
  if (initial) void load(start, 'start.flac', initial)
  async function prepare(place: Place) {
    await Promise.all([
      load(start, 'start.flac'),
      load(shared, 'shared.flac'),
      load(banks[place].local, `${place}.flac`),
      load(banks[place].air, `${place}-air.mp3`),
    ])
    return !!(start.buffer && shared.buffer && banks[place].local.buffer && banks[place].air.buffer)
  }
  return { banks, prepare }
}

type Track = Place | 'title' | 'finish'

function soundtrack(context: AudioContext, output: AudioNode) {
  function deck() {
    const media = new Audio()
    const level = gain(output)
    media.loop = true
    context.createMediaElementSource(media).connect(level)
    function play() {
      if (media.paused && media.hasAttribute('src')) {
        if (media.error) media.load()
        void media.play().catch((error: unknown) => {
          if (!(error instanceof DOMException && error.name === 'AbortError'))
            console.warn('Music unavailable', error)
        })
      }
    }
    function clear() {
      media.pause()
      media.removeAttribute('src')
      media.load()
    }
    return { media, level, play, clear }
  }
  let active = deck(),
    retiring = deck()
  let song: Track | null = null,
    audible = false
  let retireAt = Infinity,
    pauseAt = Infinity
  function update(t: number, track: Track, enabled: boolean) {
    if (t >= retireAt) {
      retiring.clear()
      retireAt = Infinity
    }
    if (t >= pauseAt) {
      active.media.pause()
      pauseAt = Infinity
    }
    if (track === song && audible === enabled) return
    if (track !== song) {
      const next = retiring
      retiring = active
      active = next
      smooth(retiring.level.gain, 0, t, 0.115)
      retireAt = t + 0.9
      active.clear()
      active.level.gain.cancelScheduledValues(t)
      active.level.gain.setValueAtTime(0, t)
      song = track
    }
    audible = enabled
    if (!enabled) {
      smooth(active.level.gain, 0, t, 0.031)
      pauseAt = t + 0.23
      return
    }
    pauseAt = Infinity
    if (!active.media.hasAttribute('src')) active.media.src = `./audio/${track}.mp3`
    active.play()
    smooth(active.level.gain, 1, t, 0.132)
  }
  return {
    update,
    resume: () => {
      if (audible) active.play()
    },
    pause: () => {
      active.media.pause()
      retiring.media.pause()
    },
    destroy: () => {
      active.clear()
      retiring.clear()
    },
  }
}

function session(
  context: AudioContext,
  listener: Listener,
  signal: AbortSignal,
  initial?: ReturnType<typeof fetchBank>,
) {
  const sounds = library(context, signal, initial)
  const headphones = new URLSearchParams(location.search).get('audio') === 'hrtf'
  const mix = mixer(context, sounds.banks, listener, headphones ? 'hrtf' : 'stereo')
  const score = soundtrack(context, mix.music)
  let place: Place | undefined
  function destroy() {
    score.destroy()
    mix.reset()
    void context.close().catch(contextError)
  }
  return {
    context,
    destroy,
    score,
    mix,
    prepare: sounds.prepare,
    select(next: Place | undefined) {
      if (place === next) return
      place = next
      if (place) sounds.prepare(place)
    },
  }
}

export function audio(enabled: boolean) {
  const events = new AbortController()
  const initial = enabled && window.AudioContext ? fetchBank('start.flac', events.signal) : undefined
  let prepared: AudioContext | undefined
  // Opening the output device can block the first pointer event for over 100 ms.
  // Keep the graph and playback behind the user gesture.
  if (initial) {
    try {
      prepared = new AudioContext()
      void prepared.suspend().catch(contextError)
    } catch {
      // Some browsers only allow construction during the gesture itself.
    }
  }
  let player: ReturnType<typeof session> | undefined
  let inactive = !!prepared
  function unlock(listener: Listener) {
    if (!window.AudioContext || document.hidden || events.signal.aborted) return
    if (!player) {
      let context: AudioContext | undefined
      try {
        context = prepared && prepared.state !== 'closed' ? prepared : new AudioContext()
        prepared = undefined
        player = session(context, listener, events.signal, initial)
      } catch (error: unknown) {
        if (context) void context.close().catch(contextError)
        console.warn('Audio output unavailable', error)
        return
      }
    }
    if (inactive || player.context.state === 'suspended') void player.context.resume().catch(contextError)
    inactive = false
    player.score.resume()
  }
  function suspend() {
    if (!player || inactive) return
    inactive = true
    player.score.pause()
    if (player.context.state === 'running') void player.context.suspend().catch(contextError)
  }
  function destroy() {
    events.abort()
    if (prepared) void prepared.close().catch(contextError)
    prepared = undefined
    player?.destroy()
    player = undefined
  }
  function update(
    run: View,
    settings: Settings,
    state: PlaybackState,
    bus: BusView | null,
    camera: BusCamera,
    ride: RideView | null,
    input: number,
  ) {
    if (!player || inactive || document.hidden) return
    const t = player.context.currentTime
    if (!player.mix.due(t)) return
    const place = ride ? 'bangkok' : bus ? 'city' : 'field'
    const track = state === 'menu' ? 'title' : state === 'results' ? 'finish' : place
    player.select(settings.sound ? place : undefined)
    player.score.update(t, track, settings.sound && settings.music && settings.musicLevel > 0)
    player.mix.update(t, run, settings, state, bus, camera, ride, input)
  }
  return {
    unlock,
    suspend,
    destroy,
    update,
    start: () => player?.mix.reset(),
    seek: () => player?.mix.reset(true),
    preview: () => player?.mix.preview(),
    press: (back: boolean) => player?.mix.press(back),
    prepare: (place: Place) => player?.prepare(place),
  }
}
