import { element } from './display.ts'
import type { Shortcut } from './input.ts'
import { type Settings, time } from './records.ts'
import { hz } from './simulation/harvest.ts'
import type { Replay } from './simulation/replay.ts'
import { text } from './text.ts'

export function replayControls(signal: AbortSignal, settings: Settings, active: () => boolean) {
  const panel = element('transport')
  const scrub = panel.querySelector('input')
  const toggle = panel.querySelector('button')
  const glyph = panel.querySelector('use')
  if (!scrub || !toggle || !glyph) throw new Error('Missing replay controls')
  const slider = scrub,
    play = toggle,
    icon = glyph
  const watching = element('watching')
  const label = element('position')
  const duration = element('duration')
  const speeds = panel.querySelectorAll<HTMLButtonElement>('button[data-rate]')
  let rate = 1,
    paused = false,
    dragging = false,
    position = 0,
    end = 0
  let target: number | null = null
  function select(next: number) {
    rate = next
    for (const button of speeds)
      button.setAttribute('aria-pressed', String(Number(button.dataset.rate) === next))
  }
  function pause(value: boolean) {
    paused = value
    icon.setAttribute('href', paused ? '#play' : '#pauseicon')
    const t = text(settings.language)
    const description = paused ? t.resume : t.pauseReplay
    play.title = description
    play.setAttribute('aria-label', description)
  }
  function clock(tick: number) {
    return time(tick).slice(0, 5)
  }
  function paint(tick: number) {
    const stamp = clock(tick)
    if (label.textContent !== stamp) {
      label.textContent = stamp
      slider.setAttribute('aria-valuetext', stamp)
    }
    if (!dragging) slider.value = String(tick)
    slider.style.setProperty('--played', `${(100 * tick) / end}%`)
  }
  function open(replay: Replay | null) {
    panel.hidden = !replay
    dragging = false
    target = null
    if (!replay) return
    position = 0
    end = replay.ticks
    slider.max = String(end)
    duration.textContent = clock(end)
    select(1)
    pause(false)
    watching.textContent = text(settings.language).replay
    panel.removeAttribute('aria-busy')
    paint(0)
  }
  function seek(tick: number) {
    dragging = false
    target = Math.max(0, Math.min(end, tick))
    watching.textContent = text(settings.language).seeking
    panel.setAttribute('aria-busy', 'true')
    paint(target)
  }
  function update(tick: number) {
    position = tick
    if (!dragging && target === null) paint(tick)
  }
  function complete() {
    target = null
    watching.textContent = text(settings.language).replay
    panel.removeAttribute('aria-busy')
  }
  function shortcut(key: Shortcut) {
    if (key === 'left' || key === 'right') seek((target ?? position) + (key === 'right' ? 1 : -1) * 10 * hz)
    else if (key === 'up' || key === 'down')
      select(key === 'up' ? Math.min(8, rate * 2) : Math.max(1, rate / 2))
  }
  for (const button of speeds)
    button.addEventListener(
      'click',
      () => {
        select(Number(button.dataset.rate))
        button.blur()
      },
      { signal },
    )
  play.addEventListener(
    'click',
    () => {
      pause(!paused)
      play.blur()
    },
    { signal },
  )
  slider.addEventListener(
    'input',
    () => {
      dragging = true
      paint(slider.valueAsNumber)
    },
    { signal },
  )
  slider.addEventListener(
    'pointerdown',
    () => {
      dragging = true
    },
    { signal },
  )
  slider.addEventListener(
    'pointerup',
    () => {
      if (dragging) seek(slider.valueAsNumber)
    },
    { signal },
  )
  slider.addEventListener('change', () => seek(slider.valueAsNumber), { signal })
  function cancelDrag() {
    dragging = false
    if (end) paint(target ?? position)
  }
  slider.addEventListener('pointercancel', cancelDrag, { signal })
  slider.addEventListener('blur', cancelDrag, { signal })
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active() || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.code === 'Space') {
        if (!e.repeat) pause(!paused)
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        shortcut(e.code === 'ArrowLeft' ? 'left' : 'right')
      } else if (['1', '2', '4', '8'].includes(e.key)) select(Number(e.key))
      else return
      e.preventDefault()
    },
    { signal },
  )
  return {
    open,
    update,
    shortcut,
    complete,
    cancelDrag,
    get rate() {
      return rate
    },
    get stopped() {
      return paused || dragging
    },
    get target() {
      return target
    },
  }
}
