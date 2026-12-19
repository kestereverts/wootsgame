import { type Replay, readReplay } from './simulation/replay.ts'

export type CheckRecord = { key: string; data: string }
export type CheckedRecord = CheckRecord & { replay: Replay | null }

export function decodeRecord(data: string) {
  try {
    return readReplay(JSON.parse(data))
  } catch {
    return null
  }
}
