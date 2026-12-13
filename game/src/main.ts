import { Application } from 'playcanvas'
import { audio } from './audio.ts'
import type { BusCamera, Direction } from './city/cameras.ts'
import service from './city/line-10-v2.json'
import { display, element, type Screen } from './display.ts'
import { controls, type Shortcut } from './input.ts'
import { photography } from './photo.ts'
import { best, keep, preferences, savePreferences, time } from './records.ts'
import { originalRouteRules } from './simulation/bus.ts'
import { hz } from './simulation/harvest.ts'
import { campaignSeed } from './simulation/random.ts'
import { Journey, type Mode, Playback, Recorder, type Replay, readReplay } from './simulation/replay.ts'
import { text } from './text.ts'
import { landscape } from './world/index.ts'

const settings = preferences()
const canvas = element('game')
const loading = element('loading')

function game(app: Application, scene: Awaited<ReturnType<typeof landscape>>) {
  const events = new AbortController()
  const { signal } = events
  const sound = audio()
  const ui = display(settings)
  const photo = photography(app, signal)
  let photoParent: 'pause' | 'playing' | 'results' = 'playing'
  const journey = new Journey()
  const run = journey.field
  const loader = element('cityLoad')
  let city: Awaited<ReturnType<typeof scene.prepare>> | undefined
  let preparing = false,
    failed = false
  function prepare() {
    if (city || preparing) return
    preparing = true
    failed = false
    scene
      .prepare(journey.bus, mode === 'campaign')
      .then((result) => {
        city = result
        loader.hidden = true
      })
      .catch((e: unknown) => {
        if (signal.aborted) return
        failed = true
        console.error(e)
      })
      .finally(() => {
        preparing = false
      })
  }
  const recorder = new Recorder()
  const records = {
    campaign: best('campaign'),
    practice: best('practice'),
    bus: best('bus'),
    legacy: best('campaign', campaignSeed, 1),
  }
  let earlier: { campaign: Replay | null; bus: Replay | null } | undefined
  let screen: Screen = 'home'
  let parent: 'home' | 'pause' | 'playing' = 'home'
  let mode: Mode = 'campaign'
  let camera: BusCamera = 'chase'
  let manualCamera = false
  let playback: Playback | null = null
  let last: Replay | null = null
  let demonstration: Replay | null = null
  let accumulator = 0
  const input = controls(signal, () => screen === 'playing', shortcut, sound.unlock)
  scene.quality(settings.quality)
  function show(next: Screen) {
    screen = next
    input.clear()
    accumulator = 0
    ui.show(next, !!playback)
    if (next === 'playing')
      ui.update(run, mode, !!playback, journey.inCity ? journey.bus : null, input.device())
  }
  function start(next: Mode, replay: Replay | null = null) {
    mode = next
    camera = 'chase'
    manualCamera = false
    parent = 'playing'
    playback = replay ? new Playback(replay) : null
    recorder.reset()
    scene.clearTracks()
    journey.reset(next, replay?.seed ?? campaignSeed, replay?.rules)
    if (next === 'bus' || (next === 'campaign' && replay?.rules !== 1)) prepare()
    show('playing')
  }
  function finish() {
    if (journey.inCity) {
      camera = 'chase'
      manualCamera = false
    }
    const previous = records[mode]
    last = playback?.replay ?? recorder.result(run, mode, journey.inCity ? journey.bus : undefined)
    let saved = true
    if (!playback && last && (!previous || last.ticks < previous.ticks)) {
      records[mode] = last
      saved = keep(last)
    }
    ui.results(run, mode, previous, !!playback, !!last, saved, journey.inCity ? journey.bus : null)
    show('results')
  }
  function direction(): Direction {
    return manualCamera ? 'manual' : playback ? 'replay' : 'live'
  }
  function nextCamera(value: BusCamera) {
    return value === 'chase'
      ? 'cab'
      : value === 'cab'
        ? 'high'
        : value === 'high' && journey.inCity
          ? 'scenic'
          : value === 'scenic'
            ? 'saloon'
            : 'chase'
  }
  function cycle() {
    if (screen === 'photo') {
      photo.start(nextCamera(photo.view.camera), 'manual', 0)
      return
    }
    if (journey.inCity) manualCamera = true
    camera = nextCamera(camera)
  }
  function photograph() {
    if (screen === 'photo') {
      show(photoParent)
      return
    }
    if (!city || !journey.inCity || (screen !== 'playing' && screen !== 'pause' && screen !== 'results'))
      return
    photoParent = screen
    photo.start(input.glancing() ? 'kerb' : camera, direction(), input.viewAngle())
    show('photo')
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
    const result = journey.inCity
      ? `woot's game · ${t[mode]} · ${time(journey.ticks)}\n${run.ticks ? `${t.harvest} ${time(run.ticks)} · ` : ''}${t.bus} ${time(journey.bus.ticks)}`
      : `woot's game · ${t[mode]} · ${t.harvest} · ${time(run.ticks)}\n${t.target} · ${time(run.targetTick)}`
    try {
      await navigator.clipboard.writeText(result)
      if (!signal.aborted && screen === 'results') element('share').textContent = t.copied
    } catch {
      if (!signal.aborted && screen === 'results') element('notice').textContent = `${t.failed} ${result}`
    }
  }
  function back() {
    if (screen === 'playing') show('pause')
    else if (screen === 'photo') show(photoParent)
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
      case 'bus':
        start(name)
        break
      case 'ride':
        demonstration ??= readReplay(service)
        start('bus', demonstration)
        break
      case 'records':
        earlier ??= {
          campaign: best('campaign', campaignSeed, originalRouteRules),
          bus: best('bus', campaignSeed, originalRouteRules),
        }
        ui.records(records.campaign, records.practice, records.bus, records.legacy, earlier)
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
      case 'watchBus':
        if (records.bus) start('bus', records.bus)
        break
      case 'watchLegacy':
        if (records.legacy) start('campaign', records.legacy)
        break
      case 'watchCampaign2':
        if (earlier?.campaign) start('campaign', earlier.campaign)
        break
      case 'watchBus2':
        if (earlier?.bus) start('bus', earlier.bus)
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
      case 'photo':
        photograph()
        break
      case 'savePhoto':
        photo.save(journey.bus.ticks)
        break
      case 'zoomIn':
      case 'zoomOut':
        photo.magnify(name === 'zoomIn' ? 1.16 : 1 / 1.16)
        break
      case 'reframe':
        photo.reset()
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
    else if (key === 'photo') photograph()
    else if (key === 'camera' && (screen === 'playing' || screen === 'photo')) cycle()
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
        if (journey.inCity && !city) {
          accumulator = 0
          break
        }
        const tick = journey.ticks
        const field = !journey.inCity
        const data = playback ? playback.input(tick) : input.sample(!field)
        journey.step(data)
        if (field) scene.trace(run)
        if (field && journey.inCity) {
          input.clear()
          camera = 'chase'
        }
        if (!playback && journey.ticks !== tick) recorder.record(tick, data)
        if (journey.finished) {
          finish()
          break
        }
      }
      ui.update(run, mode, !!playback, journey.inCity ? journey.bus : null, input.device())
    }
    const menu =
      screen === 'home' ||
      screen === 'records' ||
      ((screen === 'settings' || screen === 'controls') && parent === 'home')
    const transfer = run.phase === 'unloading' || run.phase === 'finished'
    const paused = !menu && screen !== 'playing'
    const drivingBus = !menu && journey.inCity
    loader.hidden = !drivingBus || !!city || screen !== 'playing'
    if (!loader.hidden)
      loader.textContent = failed ? text(settings.language).cityFailed : text(settings.language).cityLoading
    scene.farm.enabled = !drivingBus || !city
    if (city) city.root.enabled = drivingBus
    if (city && drivingBus) {
      const picture = screen === 'photo' ? photo.view : null
      city.update(
        journey.bus,
        picture?.camera ?? (input.glancing() ? 'kerb' : camera),
        settings.quality,
        picture?.look ?? input.viewAngle(),
        picture?.direction ?? direction(),
        picture?.yaw,
        picture?.tilt,
        picture?.zoom,
      )
    } else
      scene.update(
        run,
        menu
          ? 'menu'
          : transfer
            ? 'transfer'
            : camera === 'scenic' || camera === 'saloon' || camera === 'kerb'
              ? 'chase'
              : camera,
        paused ? 0 : dt,
        input.viewAngle(),
      )
    sound.update(
      run,
      settings,
      menu,
      paused,
      drivingBus && city ? journey.bus : null,
      camera === 'cab' || input.glancing(),
    )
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
