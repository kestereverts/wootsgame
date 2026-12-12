import { type Entity, FlyController, InputFrame, Pose, Vec2 } from 'playcanvas'
import { elevation } from './land.ts'

// Eight seconds per control point. Height is clearance above the terrain.
// Keep yaw continuous across the loop rather than interpolating across north.
const keys = [
  [-6, 8.5, 62, -2, -7],
  [-9, 2.1, 33, -7, -2],
  [-1, 6.2, 0, 9, -7],
  [7, 11, -37, -5, -9],
  [13, 21, -78, -16, -6],
  [49, 39, -86, 36, -19],
  [69, 40, -45, 96, -24],
  [67, 19, 14, 109, -16],
  [20, 16, 65, 57, -14],
  [-21, 18, 77, -24, -16],
] as const
export const duration = keys.length * 8
export function sample(seconds: number, component: 0 | 1 | 2 | 3 | 4) {
  const n = seconds / 8,
    k = Math.floor(n),
    t = n - k
  function read(i: number) {
    const loop = Math.floor(i / keys.length)
    return (keys[i - loop * keys.length] ?? keys[0])[component]
  }
  const a = read(k - 1),
    b = read(k),
    c = read(k + 1),
    d = read(k + 2)
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

export function flight(camera: Entity, canvas: HTMLCanvasElement) {
  const el = (id: string) => document.getElementById(id) as HTMLElement
  const seek = el('seek') as HTMLInputElement
  const play = el('play'),
    free = el('free'),
    gui = document.querySelector('main') as HTMLElement
  const fly = new FlyController()
  fly.pitchRange = new Vec2(-86, 86)
  const pose = new Pose()
  const frame = new InputFrame({ move: [0, 0, 0], rotate: [0, 0, 0] })
  const pressed = new Set<string>()
  const touch = matchMedia('(pointer:coarse)').matches
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  let manual = false,
    position = 0
  const signal = new AbortController()
  const options = { signal: signal.signal }
  const pointers = new Map<number, { x: number; y: number; stick: boolean }>()
  let stickX = 0,
    stickZ = 0

  function showState() {
    play.setAttribute('aria-label', playing ? 'Pause flight' : 'Play flight')
    el('icon').setAttribute('d', playing ? 'M8 5v14M16 5v14' : 'M7 5v14l11-7Z')
    free.setAttribute('aria-pressed', String(manual))
    el('tips').hidden = !manual
    if (touch) el('tips').textContent = 'Drag left side to fly · Drag right side to look'
    canvas.style.cursor = manual ? 'grab' : 'default'
  }
  function setMode(active: boolean) {
    if (active === manual) return
    manual = active
    if (active) {
      playing = false
      fly.attach(pose, false)
    }
    pressed.clear()
    frame.read()
    stickX = stickZ = 0
    showState()
  }
  function toggle() {
    setMode(false)
    playing = !playing
    showState()
  }
  function hide() {
    gui.hidden = !gui.hidden
  }
  function stats() {
    const panel = el('details')
    panel.hidden = !panel.hidden
    el('stats').setAttribute('aria-expanded', String(!panel.hidden))
  }
  free.onclick = () => setMode(!manual)
  play.onclick = toggle
  el('hide').onclick = hide
  el('stats').onclick = stats
  seek.oninput = () => {
    setMode(false)
    position = seek.valueAsNumber
    playing = false
    showState()
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.altKey || e.ctrlKey) return
      if (e.code === 'Space' && !(e.target instanceof HTMLSelectElement)) e.preventDefault()
      if (e.repeat || e.target instanceof HTMLSelectElement) return
      if (e.code === 'KeyF') setMode(!manual)
      if (e.code === 'Space') toggle()
      if (e.code === 'KeyH') hide()
      if (e.code === 'KeyP') stats()
      if (e.code === 'Escape') {
        gui.hidden = false
        setMode(false)
      }
      if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyQ'].includes(e.code)) setMode(true)
      pressed.add(e.code)
    },
    options,
  )
  window.addEventListener('keyup', (e) => pressed.delete(e.code), options)
  window.addEventListener(
    'blur',
    () => {
      pressed.clear()
      stickX = stickZ = 0
    },
    options,
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (gui.hidden) {
        gui.hidden = false
        return
      }
      canvas.setPointerCapture(e.pointerId)
      const stick = manual && e.pointerType === 'touch' && e.clientX < innerWidth * 0.5
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, stick })
    },
    options,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const p = pointers.get(e.pointerId)
      if (!p) return
      const x = e.clientX - p.x,
        y = e.clientY - p.y
      if (p.stick) {
        stickX = Math.max(-1, Math.min(x / 60, 1))
        stickZ = Math.max(-1, Math.min(-y / 60, 1))
      } else {
        if (!manual && Math.hypot(x, y) < 4) return
        setMode(true)
        frame.deltas.rotate.append([x * 0.18, y * 0.18, 0])
        p.x = e.clientX
        p.y = e.clientY
      }
    },
    options,
  )
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      if (pointers.get(e.pointerId)?.stick) stickX = stickZ = 0
      pointers.delete(e.pointerId)
    },
    options,
  )
  showState()
  const key = (name: string) => Number(pressed.has(name))
  let last = -1
  function update(dt: number) {
    if (manual) {
      const speed = (pressed.has('ShiftLeft') || pressed.has('ShiftRight') ? 35 : 10) * dt
      frame.deltas.move.append([
        (key('KeyD') - key('KeyA') + stickX) * speed,
        (key('KeyE') - key('KeyQ')) * speed,
        (key('KeyW') - key('KeyS') + stickZ) * speed,
      ])
      pose.copy(fly.update(frame, dt))
      const p = pose.position
      const x = Math.min(175, Math.max(-175, p.x)),
        z = Math.min(140, Math.max(-202, p.z))
      const y = Math.min(110, Math.max(elevation(x, z) + 1.2, p.y))
      if (x !== p.x || z !== p.z || y !== p.y) {
        p.set(x, y, z)
        fly.attach(pose, false)
      }
    } else {
      if (playing) position = (position + dt) % duration
      const x = sample(position, 0),
        z = sample(position, 2)
      pose.position.set(x, elevation(x, z) + sample(position, 1), z)
      pose.angles.set(sample(position, 4), sample(position, 3), 0)
      if (position !== last) {
        seek.value = String(position)
        el('time').textContent =
          `${Math.floor(position / 60)}:${String(Math.floor(position % 60)).padStart(2, '0')}`
        el('place').textContent =
          position < 16
            ? 'Wheat field'
            : position < 27
              ? 'Farm lane'
              : position < 41
                ? 'Village'
                : position < 55
                  ? 'Hillside'
                  : position < 66
                    ? 'Hay meadow'
                    : 'Valley'
        last = position
      }
    }
    camera.setPosition(pose.position)
    camera.setEulerAngles(pose.angles)
  }
  return {
    update,
    destroy() {
      signal.abort()
      free.onclick = play.onclick = el('hide').onclick = el('stats').onclick = null
      seek.oninput = null
      fly.destroy()
    },
  }
}
