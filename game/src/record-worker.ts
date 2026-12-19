import { type CheckedRecord, type CheckRecord, decodeRecord } from './check-record.ts'

self.onmessage = ({ data }: MessageEvent<CheckRecord>) => {
  self.postMessage({ ...data, replay: decodeRecord(data.data) } satisfies CheckedRecord)
}
