// Cancelled practice loads can still be building when another job starts.
// Render and compute work share a limit even if their pacing policies differ.
class CompilationQueue {
  private readonly jobs = new Set<Promise<unknown>>()

  get pending() {
    return this.jobs.size
  }

  async track<T>(work: Promise<T>) {
    this.jobs.add(work)
    try {
      return await work
    } finally {
      this.jobs.delete(work)
    }
  }

  idle() {
    return Promise.allSettled(this.jobs)
  }
}

const queues = new WeakMap<object, CompilationQueue>()

export function compilationQueue(device: object) {
  let queue = queues.get(device)
  if (!queue) {
    queue = new CompilationQueue()
    queues.set(device, queue)
  }
  return queue
}

// Some drivers finish an async compilation without presenting another frame.
// Only space out requests when the wait also cost frames on this device.
export class CompilationBudget {
  replayWaiting = false
  private yieldAt = 0
  private preparing = false
  private readonly waits = new Set<() => void>()

  get foreground() {
    return this.preparing
  }

  set foreground(value: boolean) {
    this.preparing = value
    if (value) for (const finish of this.waits) finish()
  }

  // A replay seek can build several batches per task behind the loading screen.
  continueLoading() {
    if (!this.replayWaiting && !this.foreground) return false
    const now = performance.now()
    if (now < this.yieldAt) return true
    this.yieldAt = now + 8
    return false
  }

  private spread = false
  private next = 0
  private fieldTime = 120_000
  private busTime = 165_000

  ready(now: number) {
    return this.foreground || now >= this.next
  }

  async wait(signal: AbortSignal) {
    const remaining = this.next - performance.now()
    if (this.foreground || remaining <= 0 || signal.aborted) return
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', finish)
        this.waits.delete(finish)
        resolve()
      }
      const timer = setTimeout(finish, Math.ceil(remaining))
      this.waits.add(finish)
      signal.addEventListener('abort', finish, { once: true })
    })
  }

  completed(start: number, end: number, frames: number, night: boolean) {
    if (this.foreground) return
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
