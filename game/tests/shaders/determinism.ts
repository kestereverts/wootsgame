// Frozen-frame determinism verdicts, pure so bun test can check them without a GPU.
//
// Two renders of a frozen frame must match byte for byte. The one exception: on Windows with a
// verified NVIDIA adapter on High, Chrome 159 and Firefox 162 on an RTX 5080 differed by one level
// in 1 to 16 channels of 8.3 million, mostly in Bangkok. That is tolerated only there, only when it
// is at most one level, in at most `oneLevelChannels` channels and at most one in 100,000, and every
// tolerated difference is reported. Invalid values and specks are separate checks it never touches;
// specks are counted in both renders.

export interface PairDifference {
  /** Channels that differ between the two renders, or -1 if their sizes differ. */
  differing: number
  largest: number
  /** Channels compared. */
  channels: number
}

export const oneLevelChannels = 64

/**
 * Where the observed rounding difference is tolerated: High on Windows with NVIDIA, as the adapter
 * discloses it, or, when it discloses nothing (Firefox), as the hardware matrix expects it.
 * `matrixVendor` is SHADER_MATRIX_VENDOR, which only matrix.ts sets; the matrix then fails the
 * suite unless the browser's own processes committed their GPU memory on that adapter.
 */
export function oneLevelAllowed(options: {
  platform: string
  preset: string
  vendor: string
  matrixVendor: string | undefined
}) {
  if (options.platform !== 'win32' || options.preset !== 'high') return false
  const disclosed = options.vendor.trim().toLowerCase()
  return disclosed ? disclosed.includes('nvidia') : options.matrixVendor === 'nvidia'
}

export function determinism(pair: PairDifference, allowed: boolean): 'exact' | 'tolerated' | 'failed' {
  if (pair.differing === 0) return 'exact'
  if (!allowed || pair.differing < 0 || pair.largest > 1) return 'failed'
  const sparse = pair.differing <= Math.min(oneLevelChannels, Math.floor(pair.channels * 1e-5))
  return sparse ? 'tolerated' : 'failed'
}
