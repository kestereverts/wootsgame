import { fieldMap } from './map.ts'
import { type Settings, time } from './records.ts'
import { cells, trailerX, trailerZ } from './simulation/field.ts'
import { dischargeTime, type View } from './simulation/harvest.ts'
import type { Mode, Replay } from './simulation/replay.ts'
import { type Text, text } from './text.ts'

export type Screen = 'home' | 'pause' | 'playing' | 'settings' | 'controls' | 'records' | 'results'

export function element(id: string) {
  const part = document.getElementById(id)
  if (!part) throw new Error(`Missing element ${id}`)
  return part
}
function button(action: string) {
  const item = document.querySelector<HTMLButtonElement>(`[data-do="${action}"]`)
  if (!item) throw new Error(`Missing button ${action}`)
  return item
}
function write(part: HTMLElement, value: string) {
  if (part.textContent !== value) part.textContent = value
}
function lookup(words: Text, key: string | undefined) {
  if (!key || !Object.hasOwn(words, key)) throw new Error(`Unknown label ${key}`)
  return words[key as keyof Text]
}

function hint(run: View, t: Text) {
  if (run.phase === 'unloading') return ''
  if (run.impact && run.ticks - run.impact < 240) return t.hit
  if (run.targetTick) {
    if (!run.pipeOut) return t.extend
    if (run.aligned) return t.stop
    if (Math.hypot(run.x - trailerX, run.z - trailerZ) > 18) return t.reach
    return t.aim
  }
  if (!run.headerDown && run.phase !== 'ready') return t.ready
  if (run.phase === 'ready') return t.goal
  if (run.cutCells === 0 && run.ticks > 1200) return t.plan
  return ''
}

export function display(settings: Settings) {
  const home = element('home'),
    playing = element('playing'),
    overlay = element('overlay')
  const map = element('field'),
    progress = element('fill')
  if (!(map instanceof HTMLCanvasElement) || !(progress instanceof HTMLProgressElement))
    throw new Error('Missing instruments')
  const fill = progress
  const drawMap = fieldMap(map)
  const timer = element('clock'),
    speed = element('speed'),
    gear = element('gearbox'),
    rpm = element('rpm')
  const objective = element('objective'),
    percent = element('percent'),
    tip = element('tip')
  const header = element('header'),
    pipe = element('pipe'),
    harvester = element('harvester')
  const label = element('watching')
  let t = text(settings.language)
  function localize() {
    t = text(settings.language)
    document.documentElement.lang = settings.language
    for (const node of document.querySelectorAll<HTMLElement>('[data-i]'))
      write(node, lookup(t, node.dataset.i))
    for (const node of document.querySelectorAll<HTMLElement>('[data-label]')) {
      const value = lookup(t, node.dataset.label)
      node.setAttribute('aria-label', value)
      node.title = value
    }
    const switchTo = settings.language === 'en' ? 'Lëtzebuergesch' : 'English'
    const locale = element('locale')
    locale.title = switchTo
    locale.setAttribute('aria-label', switchTo)
    write(locale, settings.language.toUpperCase())
    write(element('language'), settings.language === 'en' ? 'English' : 'Lëtzebuergesch')
    write(element('quality'), t[settings.quality])
    write(element('effects'), settings.sound ? t.on : t.off)
    write(element('music'), settings.music ? t.on : t.off)
    for (const node of document.querySelectorAll<HTMLButtonElement>('[data-do=sound]')) {
      const icon = node.querySelector('use')
      if (!icon) continue
      node.setAttribute('aria-label', settings.sound ? t.mute : t.unmute)
      node.title = settings.sound ? t.mute : t.unmute
      icon.setAttribute('href', settings.sound ? '#sound' : '#mute')
    }
  }
  let panel: HTMLElement = home
  function select(step: number) {
    const choices = panel.querySelectorAll<HTMLButtonElement>('button:not([hidden]):not([disabled])')
    if (!choices.length) return
    const index = Array.prototype.indexOf.call(choices, document.activeElement)
    choices[index < 0 ? 0 : (index + step + choices.length) % choices.length]?.focus()
  }
  function confirm() {
    const active = document.activeElement
    if (active instanceof HTMLButtonElement && panel.contains(active)) active.click()
    else panel.querySelector<HTMLButtonElement>('button:not([hidden])')?.click()
  }
  function show(next: Screen, isReplay: boolean) {
    home.hidden = next !== 'home'
    playing.hidden = next !== 'playing'
    playing.classList.toggle('replaying', isReplay)
    label.hidden = !isReplay
    overlay.hidden = next === 'playing' || next === 'home'
    for (const sheet of document.querySelectorAll<HTMLElement>('.sheet')) sheet.hidden = sheet.id !== next
    panel = element(next)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (next !== 'playing' && next !== 'home')
      panel.querySelector<HTMLButtonElement>('button:not([hidden])')?.focus({ preventScroll: true })
  }
  function records(campaign: Replay | null, practice: Replay | null) {
    write(element('campaignBest'), campaign ? time(campaign.ticks) : t.noRuns)
    write(element('practiceBest'), practice ? time(practice.ticks) : t.noRuns)
    button('watchCampaign').hidden = !campaign
    button('watchPractice').hidden = !practice
  }
  function results(
    run: View,
    mode: Mode,
    previous: Replay | null,
    replay: boolean,
    available: boolean,
    saved: boolean,
  ) {
    write(element('resultTitle'), replay ? t.finishReplay : t.complete)
    write(element('resultMode'), `${t[mode]} · ${t.harvest}`)
    write(element('resultTime'), time(run.ticks))
    write(element('cutTime'), time(run.targetTick))
    write(element('finishTime'), time(run.ticks))
    write(element('share'), t.share)
    const delta = previous ? run.ticks - previous.ticks : 0
    write(
      element('comparison'),
      replay || !available
        ? ''
        : !previous
          ? t.newBest
          : `${delta < 0 ? t.newBest : t.best} · ${delta < 0 ? `${t.previous} ` : ''}${time(previous.ticks)} (${delta < 0 ? '−' : '+'}${time(Math.abs(delta))})`,
    )
    button('watchLast').hidden = !available
    write(element('notice'), !available ? t.limit : !saved ? t.storage : '')
  }
  function update(run: View, mode: Mode, replay: boolean) {
    const pouring = run.phase === 'unloading'
    if (playing.classList.contains('pouring') !== pouring) playing.classList.toggle('pouring', pouring)
    const fraction = pouring ? run.unloaded / dischargeTime : run.cutCells / cells
    write(timer, time(run.ticks))
    write(objective, pouring ? t.transfer : mode === 'campaign' ? t.harvest : t.practice)
    write(percent, `${Math.floor(fraction * 100)}%`)
    fill.value = fraction
    const kmh = Math.abs(run.speed) * 3.6
    write(speed, String(Math.round(kmh)))
    write(gear, run.speed > 0 ? 'D' : run.speed < 0 ? 'R' : 'N')
    rpm.style.transform = `scaleX(${kmh / 27})`
    write(header, run.headerDown ? t.down : t.up)
    write(pipe, run.pipeOut ? t.out : t.in)
    write(harvester, run.headerDown ? t.raise : t.lower)
    write(tip, replay ? '' : hint(run, t))
    drawMap(run)
  }
  localize()
  return { show, select, confirm, localize, records, results, update }
}
