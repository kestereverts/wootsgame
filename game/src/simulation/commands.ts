export const Brake = 1 << 16
export const Header = 1 << 17
export const Pipe = 1 << 18
export const Recover = 1 << 19
export const Horn = 1 << 20
export const Nitros = Horn

function axis(value: number) {
  return Math.round(Math.max(-1, Math.min(1, value)) * 127) & 255
}

export function command(drive: number, steer: number, actions = 0) {
  return axis(drive) | (axis(steer) << 8) | actions
}

export function validCommand(data: number, bus = false) {
  return (
    Number.isInteger(data) &&
    data >= 0 &&
    data < (bus ? 1 << 21 : 1 << 20) &&
    (data & 255) !== 128 &&
    ((data >> 8) & 255) !== 128
  )
}

export function throttle(data: number) {
  return ((data << 24) >> 24) / 127
}

export function steering(data: number) {
  return ((data << 16) >> 24) / 127
}
