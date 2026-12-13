import { Brake, command, Header, Horn, Pipe, Recover } from './simulation/commands.ts'

export type Device = 'keyboard' | 'pad' | 'touch'
export type Shortcut = 'back' | 'pause' | 'camera' | 'sound' | 'confirm' | 'up' | 'down' | 'help' | 'photo'
const keys: Record<string, string> = {
  KeyW: 'drive',
  ArrowUp: 'drive',
  KeyS: 'reverse',
  ArrowDown: 'reverse',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'brake',
  KeyE: 'header',
  KeyQ: 'pipe',
  KeyR: 'recover',
  KeyF: 'horn',
  ShiftLeft: 'glance',
  ShiftRight: 'glance',
}
const actions: Record<string, number> = { header: Header, pipe: Pipe, recover: Recover, horn: Horn }
const shortcuts: Record<string, Shortcut> = {
  Escape: 'back',
  KeyP: 'pause',
  KeyC: 'camera',
  KeyV: 'photo',
  KeyM: 'sound',
  KeyH: 'help',
}
function axis(n: number) {
  return (Math.sign(n) * Math.max(0, Math.abs(n) - 0.14)) / 0.86
}

export function controls(
  signal: AbortSignal,
  playing: () => boolean,
  dispatch: (action: Shortcut) => void,
  unlock: () => void,
) {
  let device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard'
  const held = new Set<string>()
  const pointers = new Map<number, string>()
  let pointer = -1,
    startX = 0,
    look = 0,
    padLook = 0
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (!playing() || !(event.target instanceof HTMLCanvasElement) || pointer !== -1 || event.button !== 0)
        return
      event.target.setPointerCapture(event.pointerId)
      pointer = event.pointerId
      startX = event.clientX
    },
    { signal },
  )
  window.addEventListener(
    'pointermove',
    (event) => {
      if (pointer === event.pointerId)
        look = Math.max(-Math.PI, Math.min(Math.PI, ((startX - event.clientX) * 2 * Math.PI) / innerWidth))
    },
    { signal },
  )
  window.addEventListener(
    'lostpointercapture',
    (event) => {
      if (pointer === event.pointerId) {
        pointer = -1
        look = 0
      }
    },
    { signal },
  )
  let padGlance = false,
    padLift = false
  let queued = 0,
    padDrive = 0,
    padTurn = 0,
    padBrake = false,
    previous = 0,
    waitForRelease = true
  function keydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (!event.repeat) unlock()
    if (event.code !== 'Enter') device = 'keyboard'
    const { code } = event
    if (
      !playing() &&
      (code === 'ArrowUp' || code === 'ArrowDown') &&
      !(event.target instanceof HTMLSelectElement)
    ) {
      event.preventDefault()
      dispatch(code === 'ArrowUp' ? 'up' : 'down')
      return
    }
    if (!playing() && code === 'Enter' && event.target === document.body) {
      event.preventDefault()
      if (!event.repeat) dispatch('confirm')
      return
    }
    const shortcut = shortcuts[code]
    if (shortcut) {
      if (!event.repeat) {
        event.preventDefault()
        dispatch(shortcut)
      }
      return
    }
    const key = keys[code]
    if (!key || !playing()) return
    event.preventDefault()
    if (event.repeat) return
    held.add(code)
    queued |= actions[key] ?? 0
  }
  window.addEventListener('keydown', keydown, { signal })
  window.addEventListener('keyup', (event) => held.delete(event.code), { signal })
  window.addEventListener('pointerdown', unlock, { signal })
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-control]')) {
    const name = button.dataset.control
    if (!name) continue
    button.addEventListener(
      'pointerdown',
      (event) => {
        if (!playing()) return
        if (event.pointerType === 'touch') device = 'touch'
        event.preventDefault()
        button.setPointerCapture(event.pointerId)
        pointers.set(event.pointerId, name)
        queued |= actions[name] ?? 0
        button.classList.add('held')
      },
      { signal },
    )
    button.addEventListener(
      'lostpointercapture',
      (event) => {
        pointers.delete(event.pointerId)
        button.classList.remove('held')
      },
      { signal },
    )
    button.addEventListener('contextmenu', (event) => event.preventDefault(), { signal })
  }
  function clear() {
    pointer = -1
    look = padLook = 0
    held.clear()
    pointers.clear()
    for (const button of document.querySelectorAll('[data-control].held')) button.classList.remove('held')
    queued = padDrive = padTurn = 0
    padBrake = false
    padGlance = padLift = false
    waitForRelease = true
  }
  function poll() {
    const pads = navigator.getGamepads?.()
    let pad: Gamepad | null = null
    if (pads)
      for (const p of pads)
        if (p?.connected && p.mapping === 'standard') {
          pad = p
          break
        }
    if (!pad) {
      previous = padDrive = padTurn = padLook = 0
      padBrake = false
      padGlance = padLift = false
      return
    }
    let buttons = 0
    for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i]?.pressed) buttons |= 1 << i
    const pressed = buttons & ~previous
    previous = buttons
    const drive = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0)
    const turn = axis(pad.axes[0] ?? 0)
    if (buttons || turn || Math.abs(drive) > 0.04) device = 'pad'
    if (waitForRelease) {
      if (!buttons && !turn && Math.abs(drive) < 0.04) waitForRelease = false
      return
    }
    if (pressed) unlock()
    if (!playing()) {
      if (pressed & 1) dispatch('confirm')
      else if (pressed & 2) dispatch('back')
      else if (pressed & 4096) dispatch('up')
      else if (pressed & 8192) dispatch('down')
      else if (pressed & 512) dispatch('pause')
      else if (pressed & 49152) {
        const slider = document.activeElement
        if (slider instanceof HTMLInputElement && slider.type === 'range') {
          if (pressed & 16384) slider.stepDown()
          else slider.stepUp()
          slider.dispatchEvent(new Event('input'))
        }
      }
      return
    }
    padDrive = Math.abs(drive) < 0.04 ? 0 : drive
    padTurn = turn
    padLook = axis(pad.axes[2] ?? 0) * Math.PI
    padBrake = Boolean(buttons & 2)
    padGlance = !!(buttons & 2048)
    padLift = !!(buttons & 1)
    if (pressed & 1) queued |= Header
    if (pressed & 4) queued |= Pipe
    if (pressed & 16) queued |= Recover
    if (pressed & 32) queued |= Horn
    if (pressed & 8) dispatch('camera')
    if (pressed & 512) dispatch('pause')
  }
  function active(name: string) {
    for (const code of held) if (keys[code] === name) return 1
    for (const value of pointers.values()) if (value === name) return 1
    return 0
  }
  function sample(leg: 'field' | 'city' | 'bangkok') {
    const drive = active('drive') - active('reverse') || padDrive
    const steer = active('right') - active('left') || padTurn
    const data = command(
      drive,
      steer,
      (leg === 'bangkok'
        ? (queued & ~Pipe) | (active('header') || padLift ? Header : 0)
        : leg === 'city'
          ? queued
          : queued & ~Horn) | (active('brake') || padBrake ? Brake : 0),
    )
    queued = 0
    return data
  }
  return {
    clear,
    poll,
    sample,
    device: () => device,
    glancing: () => padGlance || !!active('glance'),
    viewAngle: () => (pointer < 0 ? padLook : look),
  }
}
