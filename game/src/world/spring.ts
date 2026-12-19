import { hz } from '../simulation/harvest.ts'

// Step on the presentation trace, including every skipped tick when seeking a replay.
export class Spring {
  value = 0
  private rate = 0
  private stiffness: number
  private damping: number

  constructor(stiffness: number, damping: number) {
    this.stiffness = stiffness
    this.damping = damping
  }

  follow(target: number, reset: boolean) {
    if (reset) {
      this.value = target
      this.rate = 0
    } else {
      this.rate += (this.stiffness * (target - this.value) - this.damping * this.rate) / hz
      this.value += this.rate / hz
    }
  }
}
