import { atmosphere } from '../../atmosphere/index.ts'
import {
  Application,
  Color,
  Entity,
  FILLMODE_FILL_WINDOW,
  FOG_LINEAR,
  RESOLUTION_AUTO,
  TONEMAP_NEUTRAL,
  Vec3,
} from 'playcanvas'
import { buildBus } from './bus.ts'
import { busAudio } from './audio.ts'
import { brakeRate } from './physics.ts'
import { city } from './city.ts'
import { angle, atStop, length, width, offset, rulesVersion, start, step, stops, tick, ticksPerSecond } from './drive.ts'

const el = (id: string) => document.getElementById(id)!
const canvas = el('game') as HTMLCanvasElement
const app = new Application(canvas, { graphicsDeviceOptions: { antialias: true } })
app.graphicsDevice.maxPixelRatio = Math.min(devicePixelRatio, 1.75)
app.setCanvasFillMode(FILLMODE_FILL_WINDOW)
app.setCanvasResolution(RESOLUTION_AUTO)
const resize = () => app.resizeCanvas()
const lifetime = new AbortController()
const options = { signal: lifetime.signal }
app.on('destroy', () => lifetime.abort())
import.meta.hot?.dispose(() => app.destroy())
window.addEventListener('resize', resize, options)
resize()
const sky = new Color(0.58, 0.82, 0.97)
app.scene.ambientLight = new Color(0.68, 0.75, 0.86)
app.scene.fog.type = FOG_LINEAR
app.scene.fog.color = sky
app.scene.fog.start = 49
app.scene.fog.end = 185
const light = new Entity('Morning sun')
light.addComponent('light', {
  type: 'directional',
  color: new Color(1, 0.93, 0.8),
  intensity: 1.25,
  castShadows: true,
  shadowDistance: 68,
  shadowResolution: 2048,
  numCascades: 2,
  normalOffsetBias: 0.035,
  shadowBias: 0.21,
})
light.setEulerAngles(-35, 123, 0)
app.root.addChild(light)
const camera = new Entity('Chase camera')
camera.addComponent('camera', { clearColor: sky, nearClip: 0.2, farClip: 300, toneMapping: TONEMAP_NEUTRAL })
app.root.addChild(camera)
const { highlight, setStyle } = city(app)
const pose = buildBus(app)
const pivot = new Float32Array(4)
const tail = new Float32Array(2)
const contactFront = app.graphicsDevice.scope.resolve('busPivot')
const contactRear = app.graphicsDevice.scope.resolve('tailDirection')
let bus = start(),
  paused = false,
  view = 0,
  accumulator = 0
const pressed = new Set<string>()
const touch = new Set<string>()
const held = (code: string) => pressed.has(code) || touch.has(code)
const input = { gas: false, reverse: false, brake: false, turn: 0 }
function clearInput() {
  pressed.clear()
  touch.clear()
}
const dialog = document.querySelector('dialog')!
const done = () => bus.stop === stops.length
const bestKey = `woot.line10.v${rulesVersion}`
const audio = busAudio()
app.on('destroy', audio.destroy)
let muted = false
function toggleSound() {
  muted = !muted
  if (!muted) audio.unlock()
  el('audio').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound')
  el('audio')
    .querySelector('use')!
    .setAttribute('href', muted ? '#muted' : '#speaker')
}
el('audio').addEventListener('click', toggleSound, options)
function clock(elapsedTicks: number) {
  const ticks = Math.round((elapsedTicks * 100) / ticksPerSecond)
  const pad = (n: number) => String(n).padStart(2, '0')
  return pad(Math.floor(ticks / 6000)) + ':' + pad(Math.floor(ticks / 100) % 60) + '.' + pad(ticks % 100)
}
function pause() {
  clearInput()
  if (done()) return
  paused = !paused
  if (!paused) return dialog.close()
  audio.update(bus, false)
  el('title').textContent = 'Route paused'
  el('detail').textContent =
    'Park in each marked bay for one second. Use WASD or the arrows to drive, Space to brake, C to change view and R to restart.'
  el('resume').textContent = 'Resume'
  dialog.showModal()
}
function finish() {
  let best = bus.elapsedTicks
  try {
    const previous = Number(localStorage.getItem(bestKey))
    if (Number.isSafeInteger(previous) && previous > 0) best = Math.min(best, previous)
    localStorage.setItem(bestKey, String(best))
  } catch {
    /* The route still works with storage disabled. */
  }
  el('title').textContent = clock(bus.elapsedTicks)
  el('detail').textContent = 'All three stops served. Personal best ' + clock(best) + '. Cheers, farmer!'
  el('resume').textContent = 'Drive again'
  dialog.showModal()
}
function restart() {
  clearInput()
  bus = start()
  paused = false
  accumulator = 0
  dialog.close()
}
const changeView = () => {
  view = (view + 1) % 4
}
el('restart').addEventListener('click', restart, options)
el('camera').addEventListener('click', changeView, options)
el('hold').addEventListener('click', pause, options)
el('resume').addEventListener('click', () => (done() ? restart() : pause()), options)
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  if (!done()) pause()
}, options)
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'KeyR' && !e.repeat) return restart()
  if (dialog.open) return
  if (e.code === 'KeyM' && !e.repeat) return toggleSound()
  if (!muted && !e.repeat && ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(e.code)) audio.unlock()
  if (e.code === 'Escape' && !e.repeat) {
    e.preventDefault()
    return pause()
  }
  if (e.code === 'KeyC' && !e.repeat) changeView()
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
  pressed.add(e.code)
}, options)
window.addEventListener('keyup', (e) => pressed.delete(e.code), options)
window.addEventListener('blur', () => {
  clearInput()
  if (bus.running && !paused && !done()) pause()
}, options)
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
  button.addEventListener('pointerdown', (e) => {
    if (!muted) audio.unlock()
    button.setPointerCapture(e.pointerId)
    touch.add(button.dataset.key!)
  }, options)
  button.addEventListener('lostpointercapture', () => touch.delete(button.dataset.key!), options)
}
const point = new Vec3(),
  pixel = new Vec3()
function follow() {
  // Keep the driver's view steady while the rear swings into line.
  const portrait = canvas.clientWidth < canvas.clientHeight
  const high = view === 1
  const scenic = view === 0
  const diagonal = view === 3 || scenic
  // Pull back to keep the tail on narrow screens while facing the front.
  const behind = portrait ? 20 + 10 * Math.abs(Math.sin(bus.h - bus.tail)) : 19.6
  const eye = offset(bus, diagonal ? (portrait ? -3.2 : -7.4) : 0, high ? -4 : -behind)
  const aim = offset(bus, 0, high ? 2 : 1.5)
  camera.camera!.fov = portrait ? 60 : 49
  camera.setPosition(eye.x, high ? 32 : (scenic ? 5.85 : diagonal ? 8.9 : 10) - bus.pitch * 12, -eye.y)
  camera.lookAt(aim.x, high ? 0 : scenic ? 3.04 : diagonal ? 2.8 : 2.6, -aim.y)
}
function updateHud() {
  el('time').textContent = clock(bus.elapsedTicks)
  el('speed').textContent = String(Math.round(Math.abs(bus.speed) * 3.6))
  el('slip').hidden = bus.scrub < 0.45
  el('gear').textContent = bus.speed === 0 ? 'N' : bus.speed < 0 ? 'R' : 'D'
  const bend = (angle(bus.h - bus.tail) * 180) / Math.PI
  el('bend').textContent = Math.round(Math.abs(bend)) + '°'
  el('needle').style.left = 50 + bend * 0.84 + '%'
  el('player').setAttribute(
    'transform',
    'translate(' + bus.x + ' ' + (length - bus.y) + ') rotate(' + (bus.h * 180) / Math.PI + ')',
  )
  Array.from(el('dots').children).forEach((d, i) =>
    d.setAttribute('fill', i < bus.stop ? '#738492' : i === bus.stop ? '#d2fc55' : 'white'),
  )
  const target = stops[bus.stop]
  const marker = el('marker')
  if (!target) {
    marker.hidden = true
    el('prompt').textContent = ''
    return
  }
  el('count').textContent = 'NEXT STOP · ' + (bus.stop + 1) + ' / 3'
  el('name').textContent = target.name
  const distance = Math.hypot(target.x - bus.x, target.y - bus.y)
  const ahead = (target.x - bus.x) * Math.sin(target.h) + (target.y - bus.y) * Math.cos(target.h)
  point.set(target.x, 4.2, -target.y)
  camera.camera!.worldToScreen(point, pixel)
  const bounds = marker.parentElement!.getBoundingClientRect()
  marker.hidden =
    distance < 9 ||
    pixel.z < 0 ||
    pixel.y < bounds.top + 60 ||
    pixel.y > innerHeight - 65 ||
    pixel.x < 55 ||
    pixel.x > innerWidth - 55
  marker.style.left = pixel.x - bounds.left + 'px'
  marker.style.top = pixel.y - bounds.top + 'px'
  el('distance').textContent = Math.round(distance) + ' m'
  let msg = ''
  if (bus.hit) msg = 'Blocked · change direction'
  else if (bus.dwellTicks) msg = 'Boarding… ' + Math.floor((bus.dwellTicks * 100) / ticksPerSecond) + '%'
  else if (atStop(bus)) msg = 'Brake and hold for 1 second'
  else if (ahead < -3.2 && distance < 40) msg = 'Reverse into the bay'
  else if (
    bus.speed > 3 &&
    distance < bus.speed ** 2 / (2 * brakeRate) + bus.speed * 0.24 &&
    Math.abs(angle(target.h - bus.h)) < 0.32
  )
    msg = 'Brake now'
  else if (distance < 9) {
    msg = ahead > 3.2 ? 'Pull forward' : 'Align both sections in the bay'
  } else if (
    (bus.stop === 1 && bus.y < 117 && bus.x < 12) ||
    (bus.stop === 2 && bus.x < 101 && bus.y > 116)
  ) {
    const toTurn = bus.stop === 1 ? length - bus.y : width - bus.x
    const brakingDistance = (bus.speed ** 2 - 8 ** 2) / (2 * brakeRate)
    if (bus.speed > 8.5 && toTurn < 20 + brakingDistance + bus.speed * 0.24) msg = 'Brake to 28 km/h ↱'
    else msg = toTurn < 20 ? 'Turn right ↱' : 'Swing wide · turn right ↱'
  } else if (distance < 29) msg = 'Stop inside the marked bay'
  el('prompt').textContent = msg
}

app.on('update', (dt: number) => {
  if (!paused && !done()) {
    input.gas = held('KeyW') || held('ArrowUp')
    input.reverse = held('KeyS') || held('ArrowDown')
    input.brake = held('Space')
    input.turn = Number(held('KeyD') || held('ArrowRight')) - Number(held('KeyA') || held('ArrowLeft'))
    accumulator += dt
    while (accumulator >= tick) {
      step(bus, input)
      accumulator -= tick
    }
    if (done()) finish()
  }
  pose(bus)
  pivot[0] = bus.x
  pivot[1] = -bus.y
  pivot[2] = Math.sin(bus.h)
  pivot[3] = -Math.cos(bus.h)
  tail[0] = -Math.sin(bus.tail)
  tail[1] = Math.cos(bus.tail)
  contactFront.setValue(pivot)
  contactRear.setValue(tail)
  audio.update(bus, bus.running && !paused && !done() && !muted)
  highlight(bus.stop)
  follow()
  updateHud()
})
const updateAtmosphere = await atmosphere(app, camera, light, true, setStyle)
app.on('update', updateAtmosphere)
app.start()
