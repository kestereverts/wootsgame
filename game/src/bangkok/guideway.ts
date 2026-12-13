export const elevated = [
  { start: -150, end: 1050, station: 570 },
  { start: 1350, end: 3150, station: 2090 },
  { start: 3450, end: 4350, station: 3890 },
  { start: 4950, end: 5850, station: 5300 },
]
type Line = (typeof elevated)[number]
export function alignment(line: Line, s: number) {
  const approach = Math.max(0, line.start + 115 - s)
  const exit = Math.max(0, s - line.end + 115)
  return (approach * approach - exit * exit) * 0.0061
}
