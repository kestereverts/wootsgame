import { Application } from 'playcanvas'
import { audio } from './audio.ts'
import { display, element, type Screen } from './display.ts'
import { controls, type Shortcut } from './input.ts'
import { best, keep, preferences, savePreferences, time } from './records.ts'
import { Harvest, hz } from './simulation/harvest.ts'
import { campaignSeed } from './simulation/random.ts'
import { type Mode, Playback, Recorder, type Replay } from './simulation/replay.ts'
import { text } from './text.ts'
import type { CameraMode } from './world/cameras.ts'
import { landscape } from './world/index.ts'

const settings = preferences()
const canvas = element('game')
const loading = element('loading')

function game(app: Application, scene: Awaited<ReturnType<typeof landscape>>) {
  const events = new AbortController()
  const { signal } = events
  const sound = audio()
  const ui = display(settings)
  const run = new Harvest()
  const recorder = new Recorder()
  const records = { campaign: best('campaign'), practice: best('practice') }
  let screen: Screen = 'home'
  let parent: 'home' | 'pause' | 'playing' = 'home'
  let mode: Mode = 'campaign'
  let camera: CameraMode = 'chase'
  let playback: Playback | null = null
  let last: Replay | null = null
  let accumulator = 0
  const input = controls(signal, () => screen === 'playing', shortcut, sound.unlock)
  scene.quality(settings.quality)
  function show(next: Screen) {
    screen = next
    input.clear()
    accumulator = 0
    ui.show(next, !!playback)
    if (next === 'playing') ui.update(run, mode, !!playback)
  }
  function start(next: Mode, replay: Replay | null = null) {
    mode = next
    camera = 'chase'
    parent = 'playing'
    playback = replay ? new Playback(replay) : null
    recorder.reset()
    scene.clearTracks()
    run.reset(replay?.seed ?? campaignSeed)
    show('playing')
  }
  function finish() {
    const previous = records[mode]
    last = playback?.replay ?? recorder.result(run, mode)
    let saved = true
    if (!playback && last && (!previous || last.ticks < previous.ticks)) {
      records[mode] = last
      saved = keep(last)
    }
    ui.results(run, mode, previous, !!playback, !!last, saved)
    show('results')
  }
  function cycle() {
    camera = camera === 'chase' ? 'cab' : camera === 'cab' ? 'high' : 'chase'
  }
  function toggle(setting: string) {
    if (setting === 'language') settings.language = settings.language === 'en' ? 'lb' : 'en'
    else if (setting === 'sound') settings.sound = !settings.sound
    else if (setting === 'music') settings.music = !settings.music
    else if (setting === 'quality') {
      settings.quality =
        settings.quality === 'high' ? 'medium' : settings.quality === 'medium' ? 'low' : 'high'
      scene.quality(settings.quality)
    }
    ui.localize()
    savePreferences(settings)
  }
  async function share() {
    const t = text(settings.language)
    const result = `woot's game · ${t[mode]} · ${t.harvest} · ${time(run.ticks)}\n${t.target} · ${time(run.targetTick)}`
    try {
      await navigator.clipboard.writeText(result)
      if (!signal.aborted && screen === 'results') element('share').textContent = t.copied
    } catch {
      if (!signal.aborted && screen === 'results') element('notice').textContent = `${t.failed} ${result}`
    }
  }
  function back() {
    if (screen === 'playing') show('pause')
    else if (screen === 'pause') show('playing')
    else if (screen === 'settings' || screen === 'controls') show(parent)
    else if (screen !== 'home') action('home')
  }
  function action(name: string) {
    switch (name) {
      case 'home':
        parent = 'home'
        playback = null
        show('home')
        break
      case 'campaign':
      case 'practice':
        start(name)
        break
      case 'records':
        ui.records(records.campaign, records.practice)
        show('records')
        break
      case 'controls':
      case 'settings':
        parent = screen === 'playing' ? 'playing' : screen === 'pause' ? 'pause' : 'home'
        show(name)
        break
      case 'watchCampaign':
        if (records.campaign) start('campaign', records.campaign)
        break
      case 'watchPractice':
        if (records.practice) start('practice', records.practice)
        break
      case 'watchLast':
        if (last) start(last.mode, last)
        break
      case 'pause':
        show('pause')
        break
      case 'resume':
        show('playing')
        break
      case 'restart':
        start(mode, playback?.replay)
        break
      case 'retry':
        start(mode)
        break
      case 'camera':
        cycle()
        break
      case 'sound':
      case 'music':
      case 'language':
      case 'quality':
        toggle(name)
        break
      case 'back':
        back()
        break
      case 'share':
        void share()
        break
    }
  }
  function shortcut(key: Shortcut) {
    if (key === 'back') back()
    else if (key === 'pause') {
      if (screen === 'playing' || screen === 'pause') back()
      else if (screen === 'home') start('campaign')
    } else if (key === 'sound') toggle('sound')
    else if (key === 'help' && (screen === 'playing' || screen === 'home' || screen === 'pause'))
      action('controls')
    else if (key === 'camera' && screen === 'playing') cycle()
    else if (key === 'confirm') ui.confirm()
    else if (key === 'up' || key === 'down') ui.select(key === 'up' ? -1 : 1)
  }
  function blur() {
    if (screen === 'playing') show('pause')
    else input.clear()
    sound.suspend()
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-do]')) {
    button.addEventListener(
      'click',
      () => {
        action(button.dataset.do ?? '')
        if (screen === 'playing') button.blur()
      },
      { signal },
    )
  }
  window.addEventListener('blur', blur, { signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) blur()
    },
    { signal },
  )
  let warming = true
  function update(dt: number) {
    if (warming) {
      scene.update(run, 'cab', 0)
      return
    }
    input.poll()
    if (screen === 'playing') {
      accumulator += dt * hz
      while (accumulator >= 1) {
        accumulator--
        const tick = run.ticks
        const data = playback ? playback.input(tick) : input.sample()
        run.step(data)
        scene.trace(run)
        if (!playback && run.ticks !== tick) recorder.record(tick, data)
        if (run.phase === 'finished') {
          finish()
          break
        }
      }
      ui.update(run, mode, !!playback)
    }
    const menu =
      screen === 'home' ||
      screen === 'records' ||
      ((screen === 'settings' || screen === 'controls') && parent === 'home')
    const transfer = run.phase === 'unloading' || run.phase === 'finished'
    const paused = !menu && screen !== 'playing'
    scene.update(run, menu ? 'menu' : transfer ? 'transfer' : camera, paused ? 0 : dt, input.viewAngle())
    sound.update(run, settings, menu, paused)
  }
  app.on('update', update)
  app.on('destroy', () => {
    events.abort()
    sound.destroy()
    app.off('update', update)
  })
  app.once('frameend', () => {
    warming = false
    app.once('frameend', () => {
      loading.hidden = true
      element('main').hidden = false
      show('home')
    })
  })
  app.start()
}

let app: Application | undefined
try {
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Canvas not found')
  app = new Application(canvas, { graphicsDeviceOptions: { antialias: true } })
  import.meta.hot?.dispose(() => app?.destroy())
  const scene = await landscape(app)
  game(app, scene)
} catch (error) {
  app?.destroy()
  loading.textContent = text(settings.language).error
  console.error(error)
}
