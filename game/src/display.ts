import { guidance, radar } from './bangkok/instruments.ts'
import { instruction, metres, navigation } from './city/navigation.ts'
import type { Device } from './input.ts'
import { fieldMap } from './map.ts'
import { channels, type Settings, time } from './records.ts'
import { districts, finishLine } from './simulation/avenue.ts'
import type { RideView } from './simulation/bangkok.ts'
import { type BusView, revs } from './simulation/bus.ts'
import { trailerX } from './simulation/field.ts'
import { burstRules, dischargeTime, hz, type View } from './simulation/harvest.ts'
import type { Mode, Replay } from './simulation/replay.ts'
import { stopNames } from './simulation/streets.ts'
import { type Text, text } from './text.ts'

export type EarlierRuns = ReadonlyMap<string, Replay | null | undefined>
export type Screen =
  | 'home'
  | 'preparation'
  | 'practice'
  | 'pause'
  | 'playing'
  | 'settings'
  | 'controls'
  | 'records'
  | 'board'
  | 'publish'
  | 'shared'
  | 'results'
  | 'photo'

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

function hint(run: View, t: Text, device: Device) {
  if (run.phase === 'unloading') return ''
  if (run.impact && run.ticks - run.impact < 240) return t.hit
  if (run.targetTick) {
    if (Math.hypot(run.x - trailerX, run.z - run.truckZ) > 24) return t.reach
    if (!run.pipeOut) return device === 'touch' ? t.extend : `${device === 'pad' ? 'X' : 'Q'} · ${t.extend}`
    if (!run.aligned) return t.aim
    return device === 'touch' ? t.stop : `${device === 'pad' ? 'B' : 'Space'} · ${t.stop}`
  }
  if (!run.headerDown && run.phase !== 'ready') return t.ready
  if (run.phase === 'ready') return t.goal
  if (run.cutCells === 0 && run.ticks > 1200) return t.plan
  return ''
}

export function display(settings: Settings, compatibility = false) {
  const home = element('home'),
    playing = element('playing'),
    overlay = element('overlay')
  const map = element('field'),
    progress = element('fill'),
    preparation = element('prepareProgress')
  if (
    !(map instanceof HTMLCanvasElement) ||
    !(progress instanceof HTMLProgressElement) ||
    !(preparation instanceof HTMLProgressElement)
  )
    throw new Error('Missing instruments')
  const route = element('navigation')
  if (!(route instanceof HTMLCanvasElement)) throw new Error('Missing line map')
  const drawLine = navigation(route)
  const screen = element('radar')
  if (!(screen instanceof HTMLCanvasElement)) throw new Error('Missing traffic radar')
  const drawRadar = radar(screen)
  const district = element('district'),
    rideLeft = element('rideLeft'),
    strip = element('rideProgress')
  const title = element('routeTitle'),
    station = element('nextStop'),
    remaining = element('remaining')
  const touchE = document.querySelector<HTMLButtonElement>('[data-control=header]'),
    touchQ = document.querySelector<HTMLButtonElement>('[data-control=pipe]')
  const headerName = element('headerName'),
    pipeName = element('pipeName'),
    secondary = element('secondary')
  const fill = progress
  const meter = preparation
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
  const control = element('nitros')
  if (!(control instanceof HTMLButtonElement)) throw new Error('Missing NITROS button')
  const nitrosButton = control
  const nitrosKey = element('nitrosKey'),
    nitrosTime = element('nitrosTime'),
    nitrosFill = element('nitrosFill')
  const label = element('watching')
  const secondaryKey = element('secondaryKey')
  const cameraKeys = document.querySelectorAll<HTMLElement>('[data-do=camera] kbd')
  const look = button('look')
  const centerKey = element('centerKey')
  const lookHint = element('lookHint')
  const compose = element('compose')
  let t = text(settings.language)
  let lastDevice: Device | undefined
  let lastHint = ''
  function cameraControls(device: Device, following: boolean, offset: boolean, opening: boolean) {
    const hint = following
      ? t.holdView
      : offset
        ? t.resetView
        : device === 'keyboard' && opening
          ? t.lookHint
          : ''
    if (device === lastDevice && hint === lastHint) return
    lastHint = hint
    lastDevice = device
    const touch = device === 'touch'
    for (const key of cameraKeys) {
      if (key.hidden !== touch) key.hidden = touch
      write(key, device === 'pad' ? 'Y' : 'C')
    }
    look.hidden = !hint
    centerKey.hidden = !offset || following || device !== 'keyboard'
    write(lookHint, hint)
    write(compose, following ? t.holdView : touch ? t.touchCompose : t.compose)
  }
  function localize() {
    lastDevice = undefined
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
    write(element('quality'), compatibility ? `WebGL2 · ${t[settings.quality]}` : t[settings.quality])
    write(element('effects'), settings.sound ? t.on : t.off)
    for (const name of channels) {
      const row = button(name)
      const enabled = settings[name]
      row.setAttribute('aria-pressed', String(enabled))
      row.querySelector('use')?.setAttribute('href', enabled ? '#sound' : '#mute')
      const slider = element(`${name}Level`)
      if (!(slider instanceof HTMLInputElement)) throw new Error('Missing audio level')
      slider.disabled = !enabled || !settings.sound
      row.disabled = !settings.sound
      slider.valueAsNumber = settings[`${name}Level`]
      write(element(name), enabled ? `${slider.value}%` : t.off)
    }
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
    const choices = panel.querySelectorAll<HTMLElement>(
      'button:not([hidden]):not([disabled]), input[type=range]:enabled, details:not([hidden]) > summary',
    )
    if (!choices.length) return
    const index = Array.prototype.indexOf.call(choices, document.activeElement)
    choices[index < 0 ? 0 : (index + step + choices.length) % choices.length]?.focus()
  }
  function confirm() {
    const active = document.activeElement
    if (active instanceof HTMLInputElement && panel.contains(active)) return
    if (active instanceof HTMLElement && panel.contains(active) && active.matches('button, summary'))
      active.click()
    else panel.querySelector<HTMLButtonElement>('button:not([hidden])')?.click()
  }
  function selectRoute(step: number) {
    const routes = panel.querySelectorAll<HTMLButtonElement>('.route')
    const current = document.activeElement?.parentElement?.querySelector('.route')
    const i = Array.prototype.indexOf.call(routes, current)
    routes[i < 0 ? 0 : (i + step + routes.length) % routes.length]?.focus()
  }
  function show(next: Screen, isReplay: boolean) {
    element('photo').hidden = next !== 'photo'
    for (const action of document.querySelectorAll<HTMLButtonElement>('.sheet [data-do=photo]'))
      action.hidden = !playing.matches('.city,.night')
    home.hidden = next !== 'home'
    playing.hidden = next !== 'playing'
    playing.classList.toggle('replaying', isReplay)
    label.hidden = !isReplay
    overlay.classList.toggle('arrival', next === 'results' && playing.matches('.city,.night'))
    overlay.hidden = next === 'playing' || next === 'home' || next === 'photo'
    for (const sheet of document.querySelectorAll<HTMLElement>('.sheet')) sheet.hidden = sheet.id !== next
    const from = panel.id
    if (from === 'preparation' && next === 'playing') meter.value = meter.max
    panel = element(next)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (next === 'home' && (from === 'practice' || from === 'preparation'))
      button(from === 'practice' ? 'practice' : 'speedrun').focus({ preventScroll: true })
    else if (next !== 'playing' && next !== 'home')
      panel.querySelector<HTMLButtonElement>('button:not([hidden])')?.focus({ preventScroll: true })
  }
  function preparing(
    job: 'field' | 'city' | 'bangkok',
    step: 'loading' | 'drawing' | 'sound' | 'soundFailed' | 'error',
    error = '',
  ) {
    const sheet = element('preparation')
    const failed = step === 'error' || step === 'soundFailed'
    const current = job === 'field' ? 0 : job === 'city' ? 1 : 2
    const done = step === 'sound' || step === 'soundFailed' ? 3 : current
    sheet.dataset.state = failed ? 'error' : 'loading'
    meter.value = 2 * done + Number(step === 'drawing')
    for (const [i, stop] of sheet.querySelectorAll('li').entries()) {
      stop.classList.toggle('done', i < done)
      stop.classList.toggle('waiting', i > done)
      if (i === done) stop.setAttribute('aria-current', 'step')
      else stop.removeAttribute('aria-current')
    }
    const name = job === 'field' ? t.harvest : job === 'city' ? t.bus : t.bangkok
    const loading = job === 'field' ? t.loading : job === 'city' ? t.cityLoading : t.nightLoading
    const status = {
      loading,
      drawing: `${name} · ${t.firstFrame}`,
      error: t.prepareFailed,
      sound: t.soundLoading,
      soundFailed: t.soundFailed,
    }
    write(element('prepareStatus'), status[step])
    write(element('prepareHint'), step === 'error' ? name : t.clockHint)
    write(element('prepareError'), error)
    element('prepareCompatibility').hidden = compatibility || step !== 'error'
    const retry = button('retryPrepare')
    button('startMuted').hidden = step !== 'soundFailed'
    retry.hidden = !failed
    if (panel === sheet && failed) retry.focus({ preventScroll: true })
  }
  function records(
    speedrun: Replay | null | undefined,
    practice: Replay | null | undefined,
    bus: Replay | null | undefined,
    legacy: Replay | null | undefined,
    earlier: EarlierRuns,
    bangkok: Replay | null | undefined,
  ) {
    const busy = [speedrun, practice, bus, legacy, bangkok, ...earlier.values()].includes(undefined)
    element('records').setAttribute('aria-busy', String(busy))
    const stamp = (run: Replay | null | undefined) =>
      run === undefined ? '…' : run ? time(run.ticks) : t.noRuns
    for (const [action, replay] of earlier) {
      const watch = button(action)
      watch.hidden = !replay
      if (replay) write(watch, `${t.watch} · ${t[replay.mode]} v${replay.rules} · ${time(replay.ticks)}`)
    }
    write(element('bangkokBest'), stamp(bangkok))
    button('watchBangkok').hidden = !bangkok
    element('legacyRow').hidden = !legacy
    button('watchLegacy').hidden = !legacy
    if (legacy) write(element('legacyBest'), time(legacy.ticks))
    write(element('busBest'), stamp(bus))
    button('watchBus').hidden = !bus
    write(element('speedrunBest'), stamp(speedrun))
    write(element('practiceBest'), stamp(practice))
    button('watchSpeedrun').hidden = !speedrun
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
    ride: RideView | null,
  ) {
    const total = run.ticks + (bus?.ticks ?? 0) + (ride?.ticks ?? 0)
    const schedule = element('splitSheet')
    schedule.hidden = !bus && !ride
    write(element('splitTitle'), ride ? (bus ? `${t.splits} / ${t.nightSplits}` : t.nightSplits) : t.splits)
    if (schedule instanceof HTMLDetailsElement) schedule.open = false
    const list = element('stopTimes')
    list.replaceChildren()
    function splits(names: readonly string[], ticks: readonly number[], reference?: number[]) {
      for (let i = 0; i < names.length; i++) {
        const name = document.createElement('span')
        const duration = document.createElement('time')
        const delta = document.createElement('b')
        const split = ticks[i] ?? 0
        const best = reference?.[i]
        const row = document.createElement('div')
        name.textContent = names[i] ?? ''
        duration.textContent = time(split)
        if (!replay && best !== undefined) {
          delta.textContent = (split < best ? '−' : '+') + time(Math.abs(split - best))
          if (split < best) delta.classList.add('gain')
        }
        row.append(name, delta, duration)
        list.append(row)
      }
    }
    if (bus) splits(stopNames, bus.splitTicks, previous?.stops)
    if (ride) splits(districts, ride.splitTicks, previous?.districts)
    write(
      element('resultTitle'),
      replay ? t.finishReplay : ride ? (bus ? t.totalDone : t.rideDone) : bus ? t.speedrunDone : t.complete,
    )
    write(
      element('resultMode'),
      ride
        ? `${bus ? `${t.speedrun} · ` : ''}Bangkok  /  Ducatij 404 R`
        : bus
          ? mode === 'speedrun'
            ? `${t.speedrun} · ${t.street}`
            : `${t.bus} · Gare Centrale`
          : `${t[mode]} · ${t.harvest}`,
    )
    write(element('resultTime'), time(total))
    write(element('firstLabel'), bus ? (run.ticks ? t.harvest : 'Ville Haute') : t.target)
    write(element('secondLabel'), bus ? (run.ticks ? t.bus : 'Gare Centrale') : t.finish)
    write(element('cutTime'), time(bus ? run.ticks || bus.splitTicks[1] || 0 : run.targetTick))
    write(element('finishTime'), time(bus ? bus.ticks : run.ticks))
    element('rideRecord').hidden = !ride || !bus
    element('rideStats').hidden = !ride
    if (ride) {
      write(element('rideTime'), time(ride.ticks))
      if (!bus) {
        write(element('firstLabel'), t.topSpeed)
        write(element('cutTime'), `${Math.round(ride.topSpeed * 3.6)} km/h`)
        write(element('secondLabel'), t.lift)
        write(element('finishTime'), `${ride.bestLift.toFixed(1)} m`)
      }
      write(element('rideStats'), `${t.closePass} ${ride.passes} · ${t.strikes} ${ride.strikes}`)
    }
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
    button('publish').hidden = !available || replay
    button('watchLast').hidden = !available
    write(element('notice'), !available ? t.limit : !saved ? t.storage : '')
  }
  function update(
    run: View,
    mode: Mode,
    replay: boolean,
    bus: BusView | null = null,
    device: Device = 'keyboard',
    ride: RideView | null = null,
  ) {
    const showNitros = !bus && !ride && run.version >= burstRules
    if (nitrosButton.hidden === showNitros) nitrosButton.hidden = !showNitros
    if (showNitros) {
      const remainingTicks = run.nitrosLeft
      const firing = run.boosting
      const disabled = replay || !remainingTicks
      if (nitrosButton.disabled !== disabled) nitrosButton.disabled = disabled
      nitrosButton.classList.toggle('firing', firing)
      nitrosButton.classList.toggle('spent', !remainingTicks)
      const hideKey = replay || device === 'touch' || !remainingTicks
      if (nitrosKey.hidden !== hideKey) nitrosKey.hidden = hideKey
      write(nitrosKey, device === 'pad' ? 'RB' : 'F')
      write(
        nitrosTime,
        remainingTicks ? `${(Math.ceil((remainingTicks * 10) / hz) / 10).toFixed(1)} s` : t.empty,
      )
      nitrosFill.style.transform = `scaleX(${remainingTicks / run.nitrosCapacity})`
    }
    playing.classList.toggle('city', !!bus && !ride)
    playing.classList.toggle('night', !!ride)
    if (ride) {
      const b = ride.bike
      playing.classList.remove('pouring')
      playing.classList.toggle('atSpeed', ride.ticks > 900)
      playing.classList.toggle(
        'warning',
        ride.x > 0 || !!(ride.nextCrossing?.lights && ride.nextCrossing.s - ride.s < 315),
      )
      write(timer, time(run.ticks + (bus?.ticks ?? 0) + ride.ticks))
      write(speed, String(Math.round(Math.abs(b.speed) * 3.6)))
      write(gear, b.speed < 0 ? 'R' : b.speed < 0.05 ? 'N' : String(b.gear))
      rpm.style.transform = `scaleX(${Math.min(1, b.rpm / 10200)})`
      write(district, districts[ride.sector] ?? t.bangkok)
      const left = finishLine - ride.s
      write(rideLeft, left > 1000 ? `${(left / 1000).toFixed(2)} km` : `${Math.round(left)} m`)
      strip.style.transform = `scaleX(${ride.s / finishLine})`
      write(headerName, b.pitch > 0.06 ? t.lift : t.lean)
      write(
        header,
        b.pitch > 0.06
          ? `${ride.liftDistance.toFixed(1)} m`
          : `${Math.round(Math.abs((b.lean * 180) / Math.PI))}°`,
      )
      write(pipeName, t.closePass)
      write(pipe, String(ride.passes))
      write(harvester, t.lift)
      write(secondaryKey, 'S')
      write(secondary, t.reverse)
      if (touchE) write(touchE, t.lift)
      write(tip, guidance(ride, t, replay, device))
      drawRadar(ride)
      return
    }
    write(headerName, bus ? t.doors : t.header)
    write(secondaryKey, 'Q')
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
    const parked = run.phase === 'unloading'
    const transferring = parked || run.unloaded > 0
    if (playing.classList.contains('pouring') !== parked) playing.classList.toggle('pouring', parked)
    const fraction = transferring ? run.unloaded / dischargeTime : run.cutCells / run.area
    write(timer, time(run.ticks))
    write(objective, transferring ? t.transfer : mode === 'speedrun' ? t.harvest : t.practice)
    write(percent, `${Math.floor(fraction * 100)}%`)
    fill.value = fraction
    const kmh = Math.abs(run.speed) * 3.6
    write(speed, String(Math.round(kmh)))
    write(gear, run.speed > 0 ? 'D' : run.speed < 0 ? 'R' : 'N')
    rpm.style.transform = `scaleX(${kmh / 27})`
    write(header, run.headerDown ? t.down : t.up)
    write(pipe, run.pipeOut ? t.out : t.in)
    write(harvester, run.headerDown ? t.raise : t.lower)
    write(tip, replay ? '' : hint(run, t, device))
    drawMap(run)
  }
  localize()
  return { show, select, selectRoute, confirm, localize, cameraControls, preparing, records, results, update }
}
