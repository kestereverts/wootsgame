export type FrameQueue = { submittedFrameReady(): Promise<boolean> }

const scales = [1, 0.9, 0.8] as const

// Ignore isolated misses on a busy display. Back off if restoring detail
// immediately causes another run of late frames.
export class SceneResolution {
  private elapsed = 0
  private misses = 0
  private stable = 0
  private level = 0
  private recovery = 6000
  private trial = 0
  private nextProbe = 0
  private delayed = 0
  private pending = false
  private readonly now: () => number

  constructor(now = () => performance.now()) {
    this.now = now
  }

  reset() {
    this.elapsed = this.misses = this.stable = this.level = 0
    this.recovery = 6000
    this.trial = 0
    this.nextProbe = this.delayed = 0
  }

  // Chrome can keep delivering evenly spaced frames while the GPU falls several
  // frames behind. Sample completion without holding up input or presentation.
  probe(device: FrameQueue) {
    // Queue latency can justify the first step. Only missed frames can take the second.
    if (this.pending || this.level > 0) return
    const now = this.now()
    if (now < this.nextProbe) return
    this.pending = true
    const next = now + 50
    this.nextProbe = next
    void device.submittedFrameReady().then((ready) => {
      this.pending = false
      if (this.nextProbe !== next) return
      const delay = this.now() - now
      this.delayed = ready && delay > 27 && delay < 120 ? this.delayed + 1 : 0
    })
  }

  observe(ms: number, pixels: number, nearCrossing = false) {
    // Smooth time waiting for the train doesn't predict headroom when the queue moves.
    // Increasing resolution recreates the HDR, depth, reflection and effect targets together.
    if (nearCrossing) this.stable = 0
    if (ms > 0 && ms < 250) {
      this.elapsed += ms
      if (ms > 22) this.misses++
    }
    if (!nearCrossing || this.now() > this.nextProbe + 100) this.delayed = 0
    const queued = this.delayed >= 2
    if (queued || this.elapsed >= 500 || (this.elapsed >= 200 && this.misses >= 3)) {
      const previous = this.level
      if (queued || this.misses >= 3) {
        this.level = Math.min(this.level + 1, scales.length - 1)
        if (this.trial > 0) this.recovery = Math.min(24000, this.recovery * 2)
        this.trial = 0
        this.stable = 0
      } else {
        if (this.trial > 0) {
          this.trial -= this.elapsed
          if (this.trial <= 0) this.recovery = 6000
        }
        if (!nearCrossing) this.stable = Math.max(0, this.stable + this.elapsed - this.misses * 1500)
        if (this.level && this.stable >= this.recovery) {
          this.level--
          this.stable = 0
          this.trial = 4000
        }
      }
      this.elapsed = this.misses = 0
      if (this.level !== previous) {
        this.nextProbe = this.now() + 300
        this.delayed = 0
      }
    }
    const scale = scales[this.level] ?? 1
    return scale * scale * pixels >= 640000 ? scale : Math.min(1, Math.sqrt(640000 / pixels))
  }
}
