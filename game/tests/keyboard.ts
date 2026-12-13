import type { Page } from 'playwright-core'
import { Brake, Header, Horn, Pipe, Recover } from '../src/simulation/commands.ts'
import { hz } from '../src/simulation/harvest.ts'
import type { Replay } from '../src/simulation/replay.ts'

export async function keyboard(page: Page, run: Pick<Replay, 'ticks' | 'commands'>, bike = false) {
  // Deliver the digital trace as DOM transitions. Only the application's input adapter produces commands.
  await page.evaluate(
    ({ run, hz, keys, bike }) => {
      const held = new Set<string>()
      function change(code: string, down: boolean) {
        if (down === held.has(code)) return
        if (down) held.add(code)
        else held.delete(code)
        window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
      }
      for (let i = 0; i < run.commands.length; i += 2) {
        const value = run.commands[i + 1] ?? 0
        const next = run.commands[i + 2] ?? run.ticks
        const tick = run.commands[i] ?? 0
        const longitudinal = (value << 24) >> 24,
          lateral = (value << 16) >> 24
        change('KeyW', longitudinal > 0)
        change('KeyS', longitudinal < 0)
        change('KeyA', lateral < 0)
        change('KeyD', lateral > 0)
        change('Space', !!(value & keys.Brake))
        for (const [code, bit] of [
          ['KeyE', keys.Header],
          ['KeyQ', keys.Pipe],
          ['KeyR', keys.Recover],
          ['KeyF', keys.Horn],
        ] as const) {
          if (bike && bit === keys.Header) change(code, !!(value & bit))
          else if (value & bit) {
            change(code, true)
            change(code, false)
          }
        }
        for (let t = tick; t < next; t += 12) window.landscape.fire('update', Math.min(12, next - t) / hz)
      }
      for (const code of held) change(code, false)
    },
    { run, hz, keys: { Brake, Header, Pipe, Recover, Horn }, bike },
  )
}
