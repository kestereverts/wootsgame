// Some drivers finish an async compilation without presenting another frame.
// Only space out requests when the wait also cost frames on this device.
export class CompilationBudget {
  private spread = false
  private next = 0
  private fieldTime = 120_000
  private busTime = 165_000

  ready(now: number) {
    return now >= this.next
  }

  async wait(signal: AbortSignal) {
    const remaining = this.next - performance.now()
    if (remaining <= 0 || signal.aborted) return
    await new Promise<void>((resolve) => {
      function finish() {
        clearTimeout(timer)
        signal.removeEventListener('abort', finish)
        resolve()
      }
      const timer = setTimeout(finish, Math.ceil(remaining))
      signal.addEventListener('abort', finish, { once: true })
    })
  }

  completed(start: number, end: number, frames: number, night: boolean) {
    const elapsed = end - start
    if (elapsed > 50 && elapsed > (frames + 1) * (1000 / 30)) this.spread = true
    if (!this.spread) return
    // Leave the longest gaps after costly shaders. Cap the total intentional
    // delay so a long queue cannot consume the entire preceding job.
    const rest = Math.min(3000, 400 + elapsed * 10)
    const gap = night ? Math.min(this.busTime, 2 * rest) : Math.min(this.fieldTime, rest)
    if (night) this.busTime -= gap
    else this.fieldTime -= gap
    this.next = end + gap
  }
}
