import { parentPort, workerData } from 'node:worker_threads'
import { speedrunSeed } from '../src/simulation/random.ts'
import { readReplay } from '../src/simulation/replay.ts'

try {
  const replay = readReplay(workerData)
  parentPort?.postMessage(replay.seed === speedrunSeed ? replay : null)
} catch {
  parentPort?.postMessage(null)
}
