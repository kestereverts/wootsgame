import type { AppBase, Entity } from 'playcanvas'
import styles from './horizon-tools.css?inline'

type Tuning = Record<
  'size' | 'brightness' | 'elevation' | 'saturation' | 'density' | 'flicker' | 'spread',
  number
>

export function horizonTools(app: AppBase, root: Entity, defaults: Tuning) {
  const panel = document.createElement('details')
  panel.id = 'horizonTools'
  panel.hidden = true
  panel.open = new URLSearchParams(location.search).get('timings') === '1' && innerWidth >= 760
  panel.innerHTML = `<style>${styles}</style>
    <summary><span aria-hidden="true"></span>Distant highlights <kbd>B</kbd></summary>`
  const values = { ...defaults }
  const controls = document.createElement('div')
  const sliders = [
    ['size', 'Size', 10, 300, 5, '%'],
    ['brightness', 'Brightness', 0, 200, 5, '%'],
    ['elevation', 'Elevation', 0, 8, 0.1, ' m'],
    ['spread', 'Vertical spread', 0, 3, 0.05, ' m'],
    ['density', 'Density', 1, 8, 1, '×'],
    ['saturation', 'Saturation', 0, 100, 5, '%'],
    ['flicker', 'Flicker', 0, 8, 0.25, ' Hz'],
  ] as const
  const reset = document.createElement('button')
  reset.textContent = 'Reset'
  for (const [key, name, min, max, step, unit] of sliders) {
    const label = document.createElement('label')
    const slider = document.createElement('input')
    const value = document.createElement('output')
    const storage = `woot.dev.horizon.${key}`
    label.textContent = name
    slider.type = 'range'
    slider.id = `horizon-${key}`
    label.htmlFor = slider.id
    slider.setAttribute('aria-label', name)
    slider.min = String(min)
    slider.max = String(max)
    slider.step = String(step)
    slider.value = String(defaults[key])
    value.htmlFor.add(slider.id)
    try {
      const saved = sessionStorage.getItem(storage)
      if (saved !== null && Number.isFinite(Number(saved))) slider.value = saved
    } catch {
      // Storage can be disabled in an embedded preview.
    }
    function update() {
      values[key] = slider.valueAsNumber
      value.value = slider.value + unit
      slider.setAttribute('aria-valuetext', value.value)
    }
    update()
    slider.oninput = update
    slider.onchange = () => {
      try {
        sessionStorage.setItem(storage, slider.value)
      } catch {
        // Live editing is still available.
      }
    }
    reset.addEventListener('click', () => {
      slider.value = String(defaults[key])
      update()
      slider.dispatchEvent(new Event('change'))
    })
    label.append(value, slider)
    controls.append(label)
  }
  const hint = document.createElement('small')
  hint.textContent = 'Lights below 1.5 m are clipped.'
  controls.append(hint)
  const footer = document.createElement('footer')
  footer.append('V · Photo mode', reset)
  controls.append(footer)
  panel.append(controls)
  panel.onkeydown = (event) => {
    if (event.target instanceof HTMLInputElement && event.code.startsWith('Arrow')) event.stopPropagation()
  }
  panel.onpointerup = (event) => {
    if (event.target instanceof HTMLInputElement) event.target.blur()
  }
  function toggle(event: KeyboardEvent) {
    if (
      panel.hidden ||
      event.code !== 'KeyB' ||
      event.repeat ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    )
      return
    panel.open = !panel.open
  }
  const playing = document.getElementById('playing')
  const photo = document.getElementById('photo')
  const loader = document.getElementById('cityLoad')
  if (!playing || !photo || !loader) throw new Error('Missing game screens')
  document.body.append(panel)
  window.addEventListener('keydown', toggle)
  const frame = app.on('frameend', () => {
    const hidden = !root.enabled || !loader.hidden || (playing.hidden && photo.hidden)
    if (panel.hidden !== hidden) panel.hidden = hidden
  })
  app.once('destroy', () => {
    frame.off()
    window.removeEventListener('keydown', toggle)
    panel.remove()
  })
  return values
}
