import { hz } from './simulation/harvest.ts'
import { speedrunSeed } from './simulation/random.ts'
import { currentRules, type Mode, type Replay, readReplay, storedMode } from './simulation/replay.ts'
import type { Quality } from './world/light.ts'

export type Language = 'en' | 'lb'
export type Settings = { language: Language; quality: Quality; sound: boolean; music: boolean }
const prefix = 'woot.settings.1'
export function recordKey(mode: Mode, seed: string, version = currentRules(mode)) {
  return `woot.best.1.${version}.${storedMode(mode)}.${seed}`
}

function read(key: string): unknown {
  try {
    const data = localStorage.getItem(key)
    if (data) return JSON.parse(data)
  } catch {
    return null
  }
}

function save(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function preferences(): Settings {
  const data = read(prefix)
  const settings: Settings = {
    language: 'en',
    quality: matchMedia('(pointer:coarse)').matches ? 'medium' : 'high',
    sound: true,
    music: true,
  }
  if (!data || typeof data !== 'object') return settings
  if ('language' in data && data.language === 'lb') settings.language = 'lb'
  if ('quality' in data && (data.quality === 'high' || data.quality === 'medium' || data.quality === 'low'))
    settings.quality = data.quality
  if ('sound' in data && typeof data.sound === 'boolean') settings.sound = data.sound
  if ('music' in data && typeof data.music === 'boolean') settings.music = data.music
  return settings
}

export function savePreferences(settings: Settings) {
  return save(prefix, settings)
}

export function best(mode: Mode, seed = speedrunSeed, version = currentRules(mode)) {
  const data = read(recordKey(mode, seed, version))
  if (!data) return null
  try {
    const replay = readReplay(data)
    if (replay.rules === version && replay.mode === mode && replay.seed === seed) return replay
  } catch {
    return null
  }
  return null
}

export function keep(replay: Replay) {
  return save(recordKey(replay.mode, replay.seed, replay.rules), { ...replay, mode: storedMode(replay.mode) })
}

export function time(ticks: number) {
  const ms = Math.round((1000 * ticks) / hz)
  return `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`
}
