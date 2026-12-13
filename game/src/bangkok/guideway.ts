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

export const transverse = [
  { s: 1050, pass: 24.7, dir: 1 },
  { s: 3190, pass: 79, dir: -1 },
  { s: 4650, pass: 119.3, dir: 1 },
  { s: 6150, pass: 158.5, dir: -1 },
]
function wrap(value: number, length: number) {
  return ((value % length) + length) % length
}

export function metroOffset(time: number, pass: number) {
  return wrap(time - pass + 10, 20) - 10
}

export function approach(line: Line, index: number, direction: number, time: number) {
  const offset = index * 215 + (direction > 0 ? 610 : 190)
  return line.start + wrap(offset + direction * time * 21.6, line.end - line.start)
}
