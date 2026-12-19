import { Brake, command, Header, Horn, Nitros, Pipe, Recover } from './simulation/commands.ts'

export type Device = 'keyboard' | 'pad' | 'touch'
export type Shortcut =
  | 'back'
  | 'pause'
  | 'camera'
  | 'center'
  | 'sound'
  | 'confirm'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'help'
  | 'photo'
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
const actions: Record<string, number> = {
  header: Header,
  pipe: Pipe,
  recover: Recover,
  horn: Horn,
}
const shortcuts: Record<string, Shortcut> = {
  Escape: 'back',
  KeyP: 'pause',
  KeyC: 'camera',
  KeyX: 'center',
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
  const coarse = matchMedia('(pointer:coarse)')
  let device: Device = coarse.matches ? 'touch' : 'keyboard'
  coarse.addEventListener(
    'change',
    () => {
      device = coarse.matches ? 'touch' : 'keyboard'
    },
    { signal },
  )
  const held = new Set<string>()
  const ignoreRepeats = new Set<string>()
  const pointers = new Map<number, string>()
  let latestTurn = 0
  function press(key: string) {
    if (key === 'left' || key === 'right') latestTurn = key === 'left' ? -1 : 1
    queued |= actions[key] ?? 0
  }
  let padLook = 0
  let gamepadsBlocked = false
  let padGlance = false,
    padNitros = false,
    padLift = false
  let queued = 0,
    padForward = 0,
    padReverse = 0,
    padTurn = 0,
    padBrake = false,
    previous = 0,
    waitForRelease = true
  function keydown(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement && event.target.type === 'text' && event.code !== 'Escape')
      return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const { code } = event
    const confirm = code === 'Enter' || code === 'NumpadEnter'
    if (event.repeat && (confirm || ignoreRepeats.has(code))) {
      event.preventDefault()
      return
    }
    if (!event.repeat) {
      ignoreRepeats.delete(code)
      unlock()
    }
    if (!confirm) device = 'keyboard'
    if (
      !playing() &&
      (code === 'ArrowLeft' || code === 'ArrowRight') &&
      !(event.target instanceof HTMLInputElement)
    ) {
      dispatch(code === 'ArrowLeft' ? 'left' : 'right')
      return
    }
    if (
      !playing() &&
      (code === 'ArrowUp' || code === 'ArrowDown') &&
      !(event.target instanceof HTMLSelectElement)
    ) {
      event.preventDefault()
      dispatch(code === 'ArrowUp' ? 'up' : 'down')
      return
    }
    if (!playing() && confirm && event.target === document.body) {
      event.preventDefault()
      dispatch('confirm')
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
    press(key)
  }
  window.addEventListener('keydown', keydown, { signal })
  window.addEventListener(
    'keyup',
    (event) => {
      held.delete(event.code)
      ignoreRepeats.delete(event.code)
    },
    { signal },
  )
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType === 'touch') device = 'touch'
      else if (!coarse.matches) device = 'keyboard'
      unlock()
    },
    { signal },
  )
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-control]')) {
    const name = button.dataset.control
    if (!name) continue
    button.addEventListener(
      'pointerdown',
      (event) => {
        if (!playing()) return
        event.preventDefault()
        button.setPointerCapture(event.pointerId)
        pointers.set(event.pointerId, name)
        press(name)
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
    padLook = 0
    for (const code of held) ignoreRepeats.add(code)
    held.clear()
    pointers.clear()
    for (const button of document.querySelectorAll('[data-control].held')) button.classList.remove('held')
    latestTurn = queued = padForward = padReverse = padTurn = 0
    padBrake = false
    padGlance = padLift = padNitros = false
    waitForRelease = true
  }
  function gamepads() {
    if (gamepadsBlocked) return
    try {
      return navigator.getGamepads?.()
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
      gamepadsBlocked = true
    }
  }
  function poll() {
    const pads = gamepads()
    let pad: Gamepad | null = null
    if (pads)
      for (const p of pads)
        if (p?.connected && p.mapping === 'standard') {
          pad = p
          break
        }
    if (!pad) {
      previous = padForward = padReverse = padTurn = padLook = 0
      padBrake = false
      padGlance = padLift = padNitros = false
      return
    }
    let buttons = 0
    for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i]?.pressed) buttons |= 1 << i
    const pressed = buttons & ~previous
    previous = buttons
    const forward = pad.buttons[7]?.value ?? 0,
      reverse = pad.buttons[6]?.value ?? 0
    const drive = forward - reverse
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
      else if (pressed & 8) dispatch('camera')
      else if (pressed & 4096) dispatch('up')
      else if (pressed & 8192) dispatch('down')
      else if (pressed & 512) dispatch('pause')
      else if (pressed & 49152) {
        const slider = document.activeElement
        if (slider instanceof HTMLInputElement && slider.type === 'range') {
          if (pressed & 16384) slider.stepDown()
          else slider.stepUp()
          slider.dispatchEvent(new Event('input'))
        } else dispatch(pressed & 16384 ? 'left' : 'right')
      }
      return
    }
    if (pressed & 4096) dispatch('up')
    if (pressed & 8192) dispatch('down')
    if (pressed & 16384) dispatch('left')
    if (pressed & 32768) dispatch('right')
    padForward = forward
    padReverse = reverse
    padTurn = turn
    padLook = axis(pad.axes[2] ?? 0) * Math.PI
    padBrake = Boolean(buttons & 2)
    padGlance = !!(buttons & 2048)
    padLift = !!(buttons & 1)
    padNitros = !!(buttons & 32)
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
  function sample(leg: 'field' | 'city' | 'bangkok', bikeControls = false) {
    const forward = active('drive'),
      reverse = active('reverse'),
      right = active('right'),
      left = active('left')
    const overlap = bikeControls && ((forward && reverse) || (padForward >= 0.04 && padReverse >= 0.04))
    const triggers = padForward - padReverse
    const drive = overlap ? 0 : forward - reverse || (Math.abs(triggers) < 0.04 ? 0 : triggers)
    const steer = bikeControls && left && right ? latestTurn : right - left || padTurn
    let flags = queued
    if (leg === 'field') {
      flags &= ~Horn
      if (active('horn') || active('nitros') || padNitros) flags |= Nitros
    } else if (leg === 'bangkok') {
      flags &= ~Pipe
      if (overlap) flags |= Brake
      if (active('header') || padLift) flags |= Header
    }
    const data = command(drive, steer, flags | (active('brake') || padBrake ? Brake : 0))
    queued = 0
    return data
  }
  return {
    clear,
    poll,
    sample,
    device: () => device,
    glancing: () => padGlance || !!active('glance'),
    stickAngle: () => padLook,
  }
}
