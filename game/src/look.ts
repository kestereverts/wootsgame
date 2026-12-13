export function freeLook(
  surface: HTMLElement,
  signal: AbortSignal,
  enabled: () => boolean,
  rotate: (dx: number, dy: number) => void,
) {
  let following = false,
    pointer = -1,
    dragging = false,
    x = 0,
    y = 0

  function release() {
    following = false
    if (pointer >= 0 && surface.hasPointerCapture(pointer)) surface.releasePointerCapture(pointer)
    pointer = -1
    if (document.pointerLockElement === surface) document.exitPointerLock()
  }
  async function follow() {
    if (!enabled()) return
    following = true
    try {
      await surface.requestPointerLock?.()
    } catch {
      // Embedded browsers can deny pointer lock. Keep following the cursor over the canvas.
    }
    if (!following && document.pointerLockElement === surface) document.exitPointerLock()
  }
  document.addEventListener(
    'pointerlockchange',
    () => {
      if (document.pointerLockElement !== surface) following = false
      else if (!following) release()
    },
    { signal },
  )
  surface.addEventListener(
    'mousemove',
    (event) => {
      if (following && enabled()) rotate(event.movementX, event.movementY)
    },
    { signal },
  )
  surface.addEventListener(
    'pointerdown',
    (event) => {
      if (!enabled() || pointer !== -1 || event.button !== 0) return
      if (following) {
        release()
        return
      }
      surface.setPointerCapture(event.pointerId)
      pointer = event.pointerId
      dragging = false
      x = event.clientX
      y = event.clientY
    },
    { signal },
  )
  surface.addEventListener(
    'pointermove',
    (event) => {
      if (pointer !== event.pointerId || !enabled()) return
      const dx = event.clientX - x,
        dy = event.clientY - y
      if (!dragging && Math.abs(dx) + Math.abs(dy) < 3) return
      dragging = true
      rotate(dx, dy)
      x = event.clientX
      y = event.clientY
    },
    { signal },
  )
  surface.addEventListener(
    'pointerup',
    (event) => {
      if (pointer !== event.pointerId) return
      pointer = -1
      if (!dragging && event.pointerType === 'mouse') void follow()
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
  signal.addEventListener('abort', release, { once: true })
  return { release, follow, active: () => following }
}
