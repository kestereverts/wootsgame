import { element, type Screen } from './display.ts'
import { type Settings, time } from './records.ts'
import {
  currentRules,
  isMode,
  type Mode,
  type Replay,
  readReplay,
  supportsReplay,
} from './simulation/replay.ts'
import { type Text, text } from './text.ts'

type Entry = { id: string; name: string; ticks: number; rules: number; playable: boolean }
const code = /^[a-f0-9-]{36}$/
function entry(value: unknown): value is Entry {
  return (
    !!value &&
    typeof value === 'object' &&
    'id' in value &&
    typeof value.id === 'string' &&
    code.test(value.id) &&
    'name' in value &&
    typeof value.name === 'string' &&
    'ticks' in value &&
    typeof value.ticks === 'number' &&
    Number.isSafeInteger(value.ticks) &&
    'rules' in value &&
    typeof value.rules === 'number' &&
    Number.isSafeInteger(value.rules) &&
    'playable' in value &&
    typeof value.playable === 'boolean'
  )
}

function control(id: string) {
  const button = element(id)
  if (!(button instanceof HTMLButtonElement)) throw new Error(id)
  return button
}
function input(id: string) {
  const field = element(id)
  if (!(field instanceof HTMLInputElement)) throw new Error(id)
  return field
}
function label(t: Text, mode: Mode) {
  return mode === 'practice' ? t.harvest : t[mode]
}
function link(id: string) {
  const url = new URL(location.pathname, location.origin)
  url.hash = `replay=${id}`
  return url.href
}
function iconButton(icon: string, title: string, caption = false) {
  const button = document.createElement('button')
  button.type = 'button'
  button.title = title
  button.setAttribute('aria-label', title)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const use = document.createElementNS(svg.namespaceURI, 'use')
  use.setAttribute('href', `#${icon}`)
  svg.append(use)
  button.append(svg)
  if (caption) button.append(title)
  return button
}

export function community(
  settings: Settings,
  signal: AbortSignal,
  show: (next: Screen) => void,
  play: (run: Replay) => void,
) {
  const name = input('nickname'),
    url = input('replayURL')
  const submit = element('submitRun')
  const submitButton = control('submitScore')
  const makeLink = control('makeLink'),
    viewBoard = control('viewBoard'),
    watch = control('playShared')
  const status = element('boardStatus'),
    message = element('postStatus'),
    list = element('times')
  const tabs = document.querySelectorAll<HTMLButtonElement>('[data-event]')
  let selected: Replay | undefined
  let returnTo: 'results' | 'records' = 'results'
  let request: AbortController | undefined
  function cancel() {
    request?.abort()
    request = undefined
  }
  signal.addEventListener('abort', cancel, { once: true })
  function begin() {
    cancel()
    request = new AbortController()
    return request.signal
  }
  async function get(path: string, token: AbortSignal, body?: string) {
    const t = text(settings.language)
    const response = await fetch(`/api/${path}`, {
      signal: AbortSignal.any([token, AbortSignal.timeout(25000)]),
      ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body } : {}),
    })
    if (response.status === 404 || response.status === 410) throw new Error(t.missing)
    if (response.status === 400) throw new Error(t.invalidName)
    if (response.status === 409) throw new Error(t.duplicate)
    if (response.status === 422) throw new Error(t.invalidReplay)
    if (response.status === 429) throw new Error(t.busy)
    if (!response.ok) throw new Error(t.offline)
    const value: unknown = await response.json()
    return value
  }
  function problem(error: unknown) {
    const t = text(settings.language)
    return error instanceof Error && Object.values(t).includes(error.message) ? error.message : t.offline
  }
  function stamp(run: Replay) {
    const t = text(settings.language)
    const old = run.rules !== currentRules(run.mode)
    return `${label(t, run.mode)} · ${time(run.ticks)}${old ? ` · ${t.older} v${run.rules}` : ''}`
  }
  async function copy(id: string, target: HTMLElement, field: HTMLInputElement) {
    const t = text(settings.language)
    field.value = link(id)
    field.hidden = false
    try {
      await navigator.clipboard.writeText(field.value)
      target.textContent = t.linkDone
    } catch {
      target.textContent = t.linkManual
      field.select()
    }
  }
  async function load(id: string, fromBoard = false) {
    const t = text(settings.language)
    show('shared')
    const token = begin()
    const detail = element('sharedStatus')
    element('sharedStamp').textContent = ''
    detail.textContent = t.loadingReplay
    watch.hidden = true
    watch.onclick = null
    if (!code.test(id)) {
      detail.textContent = t.missing
      return
    }
    try {
      const data = await get(`replays/${id}`, token)
      if (token.aborted) return
      let run: Replay
      try {
        run = readReplay(data)
      } catch {
        detail.textContent = t.noReplay
        return
      }
      if (fromBoard) {
        play(run)
        return
      }
      element('sharedStamp').textContent = stamp(run)
      detail.textContent = ''
      watch.hidden = false
      watch.onclick = () => play(run)
      watch.focus()
    } catch (e) {
      if (!token.aborted) detail.textContent = problem(e)
    }
  }

  function group(mode: Mode, version: number, rows: Entry[]) {
    const t = text(settings.language)
    const heading = document.createElement('h3')
    heading.textContent = `${version === currentRules(mode) ? t.thisVersion : t.older} · v${version}`
    list.append(heading)
    if (!rows.length) {
      const empty = document.createElement('p')
      empty.textContent = t.noTimes
      list.append(empty)
      return
    }
    const ranking = document.createElement('ol')
    let rank = 0
    for (const [index, row] of rows.entries()) {
      const item = document.createElement('li')
      const place = document.createElement('span'),
        driver = document.createElement('b'),
        timer = document.createElement('time')
      if (rows[index - 1]?.ticks !== row.ticks) rank = index + 1
      place.textContent = String(rank)
      driver.textContent = row.name
      timer.textContent = time(row.ticks)
      item.append(place, driver, timer)
      if (row.playable && supportsReplay(mode, version)) {
        const controls = document.createElement('div')
        controls.className = 'controls'
        const view = iconButton('play', t.watchDemo, true)
        view.onclick = () => void load(row.id, true)
        const share = iconButton('shareicon', t.copyLink)
        share.onclick = () => void copy(row.id, status, input('boardLink'))
        controls.append(view, share)
        item.append(controls)
      } else {
        const unavailable = document.createElement('small')
        unavailable.textContent = t.noReplay
        item.append(unavailable)
      }
      ranking.append(item)
    }
    list.append(ranking)
  }
  async function board(mode: Mode = 'speedrun') {
    show('board')
    const token = begin()
    const t = text(settings.language)
    list.replaceChildren()
    element('boardLink').hidden = true
    for (const tab of tabs) {
      tab.setAttribute('aria-pressed', String(tab.dataset.event === mode))
      if (tab.dataset.event === mode) tab.focus()
    }
    status.textContent = t.reading
    try {
      const data = await get(`leaderboard/${mode}`, token)
      if (token.aborted) return
      if (!Array.isArray(data) || !data.every(entry)) throw new Error(t.offline)
      const rows: Entry[] = data
      status.textContent = ''
      for (const version of new Set([currentRules(mode), ...rows.map((row) => row.rules)]))
        group(
          mode,
          version,
          rows.filter((row) => row.rules === version),
        )
    } catch (e) {
      if (!token.aborted) status.textContent = problem(e)
    }
  }
  for (const tab of tabs)
    tab.addEventListener(
      'click',
      () => {
        const mode = tab.dataset.event
        if (isMode(mode)) void board(mode)
      },
      { signal },
    )

  function publish(run: Replay, origin: 'results' | 'records') {
    selected = run
    returnTo = origin
    element('shareStamp').textContent = stamp(run)
    message.textContent = ''
    url.hidden = viewBoard.hidden = true
    makeLink.disabled = submitButton.disabled = false
    show('publish')
  }
  async function send(publicTime: boolean) {
    if (!selected) return
    const t = text(settings.language)
    const token = begin()
    const nickname = name.value.trim()
    message.textContent = t.checking
    url.hidden = true
    makeLink.disabled = submitButton.disabled = true
    try {
      const data = await get(
        'replays',
        token,
        JSON.stringify({ replay: selected, ...(publicTime ? { name: nickname } : {}) }),
      )
      if (token.aborted) return
      if (!entryId(data)) throw new Error(t.offline)
      if (publicTime) {
        viewBoard.hidden = false
        message.textContent = t.posted
        url.value = link(data.id)
        url.hidden = false
      } else await copy(data.id, message, url)
    } catch (e) {
      if (!token.aborted) message.textContent = problem(e)
    } finally {
      if (!token.aborted) makeLink.disabled = submitButton.disabled = false
    }
  }
  makeLink.addEventListener('click', () => void send(false), { signal })
  submit.addEventListener(
    'submit',
    (e) => {
      e.preventDefault()
      void send(true)
    },
    { signal },
  )
  viewBoard.addEventListener('click', () => void board(selected?.mode), { signal })
  url.addEventListener('click', () => url.select(), { signal })
  function saved(action: string, run: Replay | null | undefined) {
    const button = document.querySelector<HTMLButtonElement>(`[data-do="${action}"]`)
    if (!button) return
    const existing = button.parentElement?.classList.contains('watch-pair') ? button.parentElement : undefined
    if (!run) {
      if (existing) existing.replaceWith(button)
      return
    }
    const pair = existing ?? document.createElement('div')
    if (!existing) {
      pair.className = 'watch-pair'
      button.replaceWith(pair)
      pair.append(button)
    }
    const title = text(settings.language).shareRun
    let share = pair.querySelector<HTMLButtonElement>('.share-best')
    if (!share || share.title !== title) {
      share = iconButton('shareicon', title)
      share.className = 'share-best'
      pair.replaceChildren(button, share)
    }
    share.onclick = () => publish(run, 'records')
  }
  function incoming() {
    if (!location.hash.startsWith('#replay=')) return
    const id = location.hash.slice(8)
    history.replaceState(null, '', location.pathname + location.search)
    void load(id)
  }
  return { cancel, board, publish, saved, incoming, returnTo: () => returnTo }
}
function entryId(value: unknown): value is { id: string } {
  return (
    !!value &&
    typeof value === 'object' &&
    'id' in value &&
    typeof value.id === 'string' &&
    code.test(value.id)
  )
}
