import assert from 'node:assert/strict'

export function checkLowPace(quality: string) {
  if (!process.argv.includes('--check-pace')) return false
  assert.equal(quality, 'low')
  assert.equal(Number(process.env.RATE ?? 1), 1, 'Measure pacing in real time')
  assert.ok(!process.env.PROFILE, 'Run GPU profiling separately')
  assert.equal(process.env.WEBGPU_HARDWARE, '1', 'Confirm hardware WebGPU for pacing')
  return true
}

export function checkStalls(times: number[]) {
  for (let i = 2; i < times.length; i++) {
    const first = times[i - 2]
    const last = times[i]
    if (first !== undefined && last !== undefined && last - first < 1000)
      throw new Error(`Three stalls over 50 ms within one second at ${(first / 1000).toFixed(2)} s`)
  }
}
