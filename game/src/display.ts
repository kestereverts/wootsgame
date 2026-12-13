import { instruction, metres, navigation } from './city/navigation.ts'
import type { Device } from './input.ts'
import { fieldMap } from './map.ts'
import { type Settings, time } from './records.ts'
import { type BusView, revs } from './simulation/bus.ts'
import { cells, trailerX, trailerZ } from './simulation/field.ts'
import { dischargeTime, type View } from './simulation/harvest.ts'
import type { Mode, Replay } from './simulation/replay.ts'
import { stopNames } from './simulation/streets.ts'
import { type Text, text } from './text.ts'

export type Screen = 'home' | 'pause' | 'playing' | 'settings' | 'controls' | 'records' | 'results' | 'photo'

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
  const route = element('navigation')
  if (!(route instanceof HTMLCanvasElement)) throw new Error('Missing line map')
  const drawLine = navigation(route)
  const title = element('routeTitle'),
    station = element('nextStop'),
    remaining = element('remaining')
  const touchE = document.querySelector<HTMLButtonElement>('[data-control=header]'),
    touchQ = document.querySelector<HTMLButtonElement>('[data-control=pipe]')
  const headerName = element('headerName'),
    pipeName = element('pipeName'),
    secondary = element('secondary')
  const fill = progress
  const drawMap = fieldMap(map)
  const front = element('frontDoor'),
    back = element('rearDoor')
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
    element('photo').hidden = next !== 'photo'
    for (const action of document.querySelectorAll<HTMLButtonElement>('.sheet [data-do=photo]'))
      action.hidden = !playing.classList.contains('city')
    home.hidden = next !== 'home'
    playing.hidden = next !== 'playing'
    playing.classList.toggle('replaying', isReplay)
    label.hidden = !isReplay
    overlay.classList.toggle('arrival', next === 'results' && playing.classList.contains('city'))
    overlay.hidden = next === 'playing' || next === 'home' || next === 'photo'
    for (const sheet of document.querySelectorAll<HTMLElement>('.sheet')) sheet.hidden = sheet.id !== next
    panel = element(next)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (next !== 'playing' && next !== 'home')
      panel.querySelector<HTMLButtonElement>('button:not([hidden])')?.focus({ preventScroll: true })
  }
  function records(
    campaign: Replay | null,
    practice: Replay | null,
    bus: Replay | null,
    legacy: Replay | null,
    earlier: { campaign: Replay | null; bus: Replay | null },
  ) {
    for (const [mode, action] of [
      ['campaign', 'watchCampaign2'],
      ['bus', 'watchBus2'],
    ] as const) {
      const replay = earlier[mode]
      const watch = button(action)
      watch.hidden = !replay
      if (replay) write(watch, `${t.watch} · ${t[mode]} v2 · ${time(replay.ticks)}`)
    }
    element('legacyRow').hidden = !legacy
    button('watchLegacy').hidden = !legacy
    if (legacy) write(element('legacyBest'), time(legacy.ticks))
    write(element('busBest'), bus ? time(bus.ticks) : t.noRuns)
    button('watchBus').hidden = !bus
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
    bus: BusView | null,
  ) {
    const total = run.ticks + (bus?.ticks ?? 0)
    const schedule = element('splitSheet')
    schedule.hidden = !bus
    if (schedule instanceof HTMLDetailsElement) schedule.open = false
    const list = element('stopTimes')
    list.replaceChildren()
    if (bus)
      for (let i = 0; i < stopNames.length; i++) {
        const name = document.createElement('span')
        const duration = document.createElement('time')
        const delta = document.createElement('b')
        const split = bus.splitTicks[i] ?? 0
        const best = previous?.stops?.[i]
        const row = document.createElement('div')
        name.textContent = stopNames[i] ?? ''
        duration.textContent = time(split)
        if (!replay && best !== undefined) {
          delta.textContent = (split < best ? '−' : '+') + time(Math.abs(split - best))
          if (split < best) delta.classList.add('gain')
        }
        row.append(name, delta, duration)
        list.append(row)
      }
    write(element('resultTitle'), replay ? t.finishReplay : bus ? t.campaignDone : t.complete)
    write(
      element('resultMode'),
      bus
        ? mode === 'campaign'
          ? `${t.campaign} · ${t.street}`
          : `${t.bus} · Gare Centrale`
        : `${t[mode]} · ${t.harvest}`,
    )
    write(element('resultTime'), time(total))
    write(element('firstLabel'), bus ? (run.ticks ? t.harvest : 'Ville Haute') : t.target)
    write(element('secondLabel'), bus ? (run.ticks ? t.bus : 'Gare Centrale') : t.finish)
    write(element('cutTime'), time(bus ? run.ticks || bus.splitTicks[1] || 0 : run.targetTick))
    write(element('finishTime'), time(bus ? bus.ticks : run.ticks))
    write(element('share'), t.share)
    const delta = previous ? total - previous.ticks : 0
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
  function update(
    run: View,
    mode: Mode,
    replay: boolean,
    bus: BusView | null = null,
    device: Device = 'keyboard',
  ) {
    playing.classList.toggle('city', !!bus)
    write(headerName, bus ? t.doors : t.header)
    write(pipeName, bus ? t.kneel : t.pipe)
    write(secondary, bus ? (bus.kneel ? t.raiseBus : t.lowerBus) : t.pipe)
    if (touchE) write(touchE, bus ? t.doors : t.header)
    if (touchQ) write(touchQ, bus ? t.kneel : t.pipe)
    if (bus) {
      playing.classList.remove('pouring')
      const kmh = Math.abs(bus.body.speed) * 3.6
      write(timer, time(run.ticks + bus.ticks))
      write(speed, String(Math.round(kmh)))
      write(gear, bus.body.speed > 0 ? 'D' : bus.body.speed < 0 ? 'R' : 'N')
      rpm.style.transform = `scaleX(${Math.min(1, revs(bus) / 2600)})`
      write(title, bus.stop ? `${t.next}  ${bus.stop + 1} / 4` : t.duty)
      write(station, bus.target.name)
      const doors = bus.doors || bus.aligned
      front.className = bus.eligible & 1 ? 'clear' : doors & 1 ? 'caution' : ''
      back.className = bus.eligible & 2 ? 'clear' : doors & 2 ? 'caution' : ''
      write(header, doors === 3 ? t.both : doors === 1 ? t.frontDoor : doors === 2 ? t.rearDoor : t.shut)
      write(pipe, bus.kneel === 1 ? t.down : bus.kneel ? `${Math.round(bus.kneel * 80)} mm` : t.up)
      write(harvester, bus.door ? t.close : t.open)
      const dist = metres(bus)
      write(
        remaining,
        (bus.service === 'boarding'
          ? `${bus.passengers.remaining} ${t.crossing}`
          : dist < 3
            ? t.kerb
            : `${Math.round(dist)} m`) +
          ' · ' +
          bus.passengers.aboard +
          ' ' +
          t.riders,
      )
      write(tip, replay ? '' : instruction(bus, t, device))
      drawLine(bus)
      return
    }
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
