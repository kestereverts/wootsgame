import type { Application } from 'playcanvas'
import type { BusCamera, Direction } from './city/cameras.ts'
import { element } from './display.ts'

export function photography(app: Application, signal: AbortSignal) {
  const surface = element('game')
  const panel = element('photo')
  const view = {
    camera: 'chase' as BusCamera,
    direction: 'live' as Direction,
    look: 0,
    yaw: 0,
    tilt: 0,
    zoom: 1,
  }
  let pointer = -1,
    x = 0,
    y = 0
  function reset() {
    view.yaw = view.tilt = 0
    view.zoom = 1
  }
  function start(camera: BusCamera, direction: Direction, look: number) {
    reset()
    view.camera = camera
    view.direction = direction
    view.look = look
  }
  function magnify(ratio: number) {
    view.zoom = Math.min(3.2, Math.max(0.752, ratio * view.zoom))
  }
  surface.addEventListener(
    'pointerdown',
    (event) => {
      if (panel.hidden || event.button !== 0) return
      surface.setPointerCapture(event.pointerId)
      pointer = event.pointerId
      x = event.clientX
      y = event.clientY
    },
    { signal },
  )
  surface.addEventListener(
    'pointermove',
    (event) => {
      if (panel.hidden || pointer !== event.pointerId) return
      view.yaw += ((x - event.clientX) * 112) / innerWidth / view.zoom
      view.tilt = Math.max(
        -36,
        Math.min(49, view.tilt + ((event.clientY - y) * 78) / innerHeight / view.zoom),
      )
      x = event.clientX
      y = event.clientY
    },
    { signal },
  )
  surface.addEventListener(
    'lostpointercapture',
    (event) => {
      if (pointer === event.pointerId) pointer = -1
    },
    { signal },
  )
  surface.addEventListener(
    'wheel',
    (event) => {
      if (panel.hidden) return
      event.preventDefault()
      magnify(Math.exp(-event.deltaY * 0.0012))
    },
    { passive: false, signal },
  )
  function save(tick: number, bike = false) {
    app.once('frameend', () => {
      if (signal.aborted || !(surface instanceof HTMLCanvasElement)) return
      surface.toBlob((blob) => {
        if (!blob || signal.aborted) return
        const download = document.createElement('a')
        download.download = `${bike ? 'Bangkok-404' : 'Luxembourg-317'}-${tick}.png`
        const url = URL.createObjectURL(blob)
        download.href = url
        download.click()
        URL.revokeObjectURL(url)
      }, 'image/png')
    })
  }
  return { view, start, reset, magnify, save }
}
