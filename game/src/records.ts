import { type CheckedRecord, decodeRecord } from './check-record.ts'
import { hz } from './simulation/harvest.ts'
import { speedrunSeed } from './simulation/random.ts'
import { currentRules, type Mode, type Replay, storedMode } from './simulation/replay.ts'
import type { Quality } from './world/light.ts'

export type Language = 'en' | 'lb'
export const channels = ['vehicles', 'ambience', 'music'] as const
export type Channel = (typeof channels)[number]
export const mixLevels = { vehiclesLevel: 80, ambienceLevel: 70, musicLevel: 70 }
export const defaultLevels = { ...mixLevels, musicLevel: 50 }
export type Settings = {
  language: Language
  quality: Quality
  sound: boolean
} & Record<Channel, boolean> &
  typeof defaultLevels
const prefix = 'woot.settings.1'
export const recordPrefix = 'woot.best.1.'
export function recordKey(mode: Mode, seed: string, version = currentRules(mode)) {
  return `${recordPrefix}${version}.${storedMode(mode)}.${seed}`
}

function read(key: string, fallback: string | null = null) {
  try {
    return localStorage.getItem(key)
  } catch {
    return fallback
  }
}

function save(key: string, data: string) {
  try {
    localStorage.setItem(key, data)
    return true
  } catch {
    return false
  }
}

export function preferences(): Settings {
  const settings: Settings = {
    language: 'en',
    quality: matchMedia('(pointer:coarse)').matches ? 'medium' : 'high',
    sound: true,
    vehicles: true,
    ambience: true,
    music: true,
    ...defaultLevels,
  }
  let data: unknown
  try {
    data = JSON.parse(read(prefix) ?? 'null')
  } catch {
    return settings
  }
  if (!data || typeof data !== 'object') return settings
  if ('language' in data && data.language === 'lb') settings.language = 'lb'
  if ('quality' in data && (data.quality === 'high' || data.quality === 'medium' || data.quality === 'low'))
    settings.quality = data.quality
  if ('sound' in data && typeof data.sound === 'boolean') settings.sound = data.sound
  for (const channel of channels) {
    const enabled: unknown = Reflect.get(data, channel)
    if (typeof enabled === 'boolean') settings[channel] = enabled
    const key = `${channel}Level` as const
    const level: unknown = Reflect.get(data, key)
    if (typeof level === 'number' && Number.isFinite(level) && level >= 0 && level <= 100)
      settings[key] = Math.round(level / 5) * 5
  }
  return settings
}

export function savePreferences(settings: Settings) {
  return save(prefix, JSON.stringify(settings))
}

function matching(key: string, replay: Replay | null) {
  return replay && key === recordKey(replay.mode, replay.seed, replay.rules) ? replay : null
}

export function personalBests(signal: AbortSignal, refresh: () => void) {
  const cache = new Map<string, { data: string; replay: Replay | null }>()
  const unsaved = new Map<string, Replay>()
  const pending = new Map<string, string>()
  let worker: Worker | undefined
  let unavailable = false

  function stop() {
    worker?.terminate()
    worker = undefined
    pending.clear()
  }
  signal.addEventListener('abort', stop, { once: true })

  function check(key: string, data: string) {
    if (!worker) {
      try {
        worker = new Worker(new URL('./record-worker.ts', import.meta.url), { type: 'module' })
      } catch {
        unavailable = true
        return false
      }
      worker.onerror = (error) => {
        error.preventDefault()
        unavailable = true
        stop()
        refresh()
      }
      worker.onmessage = ({ data: result }: MessageEvent<CheckedRecord>) => {
        if (pending.get(result.key) !== result.data) return
        pending.delete(result.key)
        cache.set(result.key, { data: result.data, replay: matching(result.key, result.replay) })
        if (!pending.size) stop()
        refresh()
      }
    }
    if (pending.get(key) !== data) {
      pending.set(key, data)
      worker.postMessage({ key, data })
    }
    return true
  }

  function lookup(mode: Mode, version: number, seed: string, background: boolean) {
    const key = recordKey(mode, seed, version)
    let entry = cache.get(key)
    const data = read(key, entry?.data)
    if (data === null) {
      cache.delete(key)
      entry = undefined
    } else if (data !== entry?.data) {
      if (background && !unavailable && check(key, data)) return undefined
      entry = { data, replay: matching(key, decodeRecord(data)) }
      cache.set(key, entry)
    }
    pending.delete(key)
    if (worker && !pending.size) stop()
    const local = unsaved.get(key)
    if (local && (!entry?.replay || local.ticks < entry.replay.ticks)) return local
    return entry?.replay ?? null
  }

  function best(mode: Mode, version = currentRules(mode), seed = speedrunSeed) {
    return lookup(mode, version, seed, false) ?? null
  }

  function listed(mode: Mode, version = currentRules(mode)) {
    return lookup(mode, version, speedrunSeed, true)
  }

  function keep(replay: Replay) {
    const key = recordKey(replay.mode, replay.seed, replay.rules)
    const data = JSON.stringify({ ...replay, mode: storedMode(replay.mode) })
    if (!save(key, data)) {
      unsaved.set(key, replay)
      return false
    }
    cache.set(key, { data, replay })
    unsaved.delete(key)
    return true
  }
  return { best, listed, keep }
}

export function time(ticks: number) {
  const ms = Math.round((1000 * ticks) / hz)
  return `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`
}
