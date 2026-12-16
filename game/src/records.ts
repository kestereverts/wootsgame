import { hz } from './simulation/harvest.ts'
import { speedrunSeed } from './simulation/random.ts'
import { currentRules, type Mode, type Replay, readReplay, storedMode } from './simulation/replay.ts'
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

function storedReplay(data: string, mode: Mode, seed: string, version: number) {
  try {
    const replay = readReplay(JSON.parse(data))
    if (replay.rules === version && replay.mode === mode && replay.seed === seed) return replay
  } catch {
    return null
  }
  return null
}

export function personalBests() {
  const cache = new Map<string, { data: string; replay: Replay | null }>()
  const unsaved = new Map<string, Replay>()

  function best(mode: Mode, version = currentRules(mode), seed = speedrunSeed) {
    const key = recordKey(mode, seed, version)
    let entry = cache.get(key)
    const data = read(key, entry?.data)
    if (data === null) {
      cache.delete(key)
      entry = undefined
    } else if (data !== entry?.data) {
      entry = { data, replay: storedReplay(data, mode, seed, version) }
      cache.set(key, entry)
    }
    const local = unsaved.get(key)
    if (local && (!entry?.replay || local.ticks < entry.replay.ticks)) return local
    return entry?.replay ?? null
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
  return { best, keep }
}

export function time(ticks: number) {
  const ms = Math.round((1000 * ticks) / hz)
  return `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`
}
