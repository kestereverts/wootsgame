import type { AppBase } from 'playcanvas'
import type { Screen } from './display.ts'
import { time } from './records.ts'
import type { Journey } from './simulation/replay.ts'

export function frameTimes(
  app: AppBase,
  run: Journey,
  screen: () => Screen,
  loader: HTMLElement,
  sceneScale: () => number,
) {
  const report = document.createElement('p')
  report.id = 'frameTimes'
  report.style.whiteSpace = 'pre-line'
  report.style.marginBottom = '1em'
  let frames = 0,
    elapsed = 0,
    over25 = 0,
    over50 = 0,
    worst = 0,
    when = 0,
    lastTick = 0,
    minScale = 1,
    scaledAt = 0,
    scaledWidth = 0,
    scaledHeight = 0
  let previous: Screen = 'home'
  const sample = app.on('frameend', () => {
    const current = screen()
    const tick = run.ticks
    if (tick < lastTick) {
      frames = elapsed = over25 = over50 = worst = when = 0
      minScale = 1
      report.hidden = true
    }
    if (previous === 'playing' && (current === 'playing' || current === 'results') && tick && loader.hidden) {
      const ms = app.stats.frameTime
      frames++
      elapsed += ms
      if (ms > 25) over25++
      if (ms > 50) over50++
      if (ms > worst) {
        worst = ms
        when = tick
      }
      const scale = sceneScale()
      if (scale < minScale) {
        minScale = scale
        scaledAt = tick
        scaledWidth = Math.floor(app.graphicsDevice.width * scale)
        scaledHeight = Math.floor(app.graphicsDevice.height * scale)
      }
    }
    if (current !== previous && (current === 'pause' || current === 'results')) {
      report.hidden = !frames
      report.textContent = frames
        ? `${((1000 * frames) / elapsed).toFixed(1)} fps · ${over25} over 25 ms · ${over50} over 50 ms\nLongest frame ${worst.toFixed(1)} ms at ${time(when)}`
        : ''
      if (minScale < 1)
        report.textContent += `\nLowest render size ${scaledWidth} × ${scaledHeight} (${Math.round(100 * minScale)}%) at ${time(scaledAt)}`
      document.querySelector(`#${current} nav`)?.before(report)
    }
    previous = current
    lastTick = tick
  })
  app.once('destroy', () => {
    sample.off()
    report.remove()
  })
}
