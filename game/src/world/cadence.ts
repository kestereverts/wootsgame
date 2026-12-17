// A saturated GPU can produce bursts of 4 ms callbacks between 30–50 ms frames.
// Coalesce only those bursts. The next engine tick still receives the full elapsed time.
export class FrameCadence {
  private last = 0
  private windowEnd = 0
  private early = 0
  private late = 0
  private pacedUntil = 0

  reset() {
    this.last = this.windowEnd = this.early = this.late = this.pacedUntil = 0
  }

  ready(now: number) {
    const gap = now - this.last
    const paced = now < this.pacedUntil
    if (paced && gap < 15) return false
    this.last = now
    if (now >= this.windowEnd) {
      this.early = this.late = 0
      this.windowEnd = now + 500
    }
    if (gap > 0 && gap < 11) this.early++
    if (gap > 24 && gap < 100) this.late++
    if (this.late >= 3 && (paced || this.early >= 3)) this.pacedUntil = now + 6000
    return true
  }
}
