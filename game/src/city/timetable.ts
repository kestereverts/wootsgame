import { hz } from '../simulation/harvest.ts'

export const railX = 655,
  railZ = 199

export function expressX(ticks: number) {
  return railX + (((ticks / hz + 26.2) % 42) - 21) * 18.7
}
