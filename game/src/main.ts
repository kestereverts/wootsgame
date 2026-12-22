import type { AppBase, WebgpuGraphicsDevice } from 'playcanvas'
import { audio } from './audio.ts'
import nightTrace from './bangkok/night-v5.json'
import type { BusCamera, Direction } from './city/cameras.ts'
import service from './city/line-10-v2.json'
import { community } from './community.ts'
import { display, type EarlierRuns, element, type Screen } from './display.ts'
import { frameTimes } from './frame-times.ts'
import { createApplication } from './graphics.ts'
import { graphicsCard, graphicsReport } from './graphics-report.ts'
import { controls, type Shortcut } from './input.ts'
import { freeLook } from './look.ts'
import { photography } from './photo.ts'
import {
  channels,
  hasPreferences,
  personalBests,
  preferences,
  recordPrefix,
  savePreferences,
  time,
} from './records.ts'
import { chooseRenderer, watchWebGPU } from './renderer-choice.ts'
import { replayControls } from './replay-controls.ts'
import {
  firstNightRules,
  forwardOnlyRules,
  nightRules,
  reverseRules,
  safeRecoveryRules,
} from './simulation/bangkok.ts'
import { originalRouteRules, routeRules } from './simulation/bus.ts'
import {
  burstRules,
  curvedRules,
  harvestRules,
  hz,
  parkedRules,
  shortBoostRules,
  taperedRules,
} from './simulation/harvest.ts'
import { speedrunSeed } from './simulation/random.ts'
import { Journey, type Mode, Playback, Recorder, type Replay, readReplay } from './simulation/replay.ts'
import { text } from './text.ts'
import { FrameCadence } from './world/cadence.ts'
import { landscape } from './world/index.ts'

const settings = preferences()
const choice = chooseRenderer()
let job = 'menu'
let lastError = ''
const loading = element('loading')
document.documentElement.lang = settings.language
element('loadingText').textContent = text(settings.language).graphicsStart

function summarizeGpuError(text: string) {
  // WebKit prints hundreds of lines of generated Metal boilerplate before the compiler diagnostic.
  const metal = text.indexOf('generated metal:')
  if (metal < 0) return text
  const prefix = text.slice(0, metal).replace(/,\s*$/, '')
  const tail = text.slice(metal)
  const diagnostics = tail
    .split('\n')
    .filter((line) => /\berror:| - error\b/.test(line))
    .map((line) => line.trim())
  return diagnostics.length ? `${prefix}: ${diagnostics.join('\n')}` : text
}

function errorDetail(reason: unknown) {
  if (typeof reason === 'string' && reason.trim()) return summarizeGpuError(reason)
  if (
    reason &&
    typeof reason === 'object' &&
    'message' in reason &&
    typeof reason.message === 'string' &&
    reason.message.trim()
  ) {
    const name = reason instanceof Error ? reason.name : reason.constructor?.name
    const summary = summarizeGpuError(reason.message)
    return name && name !== 'Object' ? `${name}: ${summary}` : summary
  }
  return 'Unknown error'
}

function game(
  { app, graphicsDevice }: Awaited<ReturnType<typeof createApplication>>,
  scene: Awaited<ReturnType<typeof landscape>>,
  sound: ReturnType<typeof audio>,
) {
  const events = new AbortController()
  const { signal } = events
  const compatibility = graphicsDevice.isWebGL2
  const ui = display(settings, compatibility)
  const photo = photography(app, signal)
  let photoParent: 'pause' | 'playing' | 'results' = 'playing'
  const journey = new Journey()
  const run = journey.field
  let idleSeconds = 0
  const loader = element('cityLoad')
  const cityStatus = element('cityStatus')
  const cityError = element('cityError')
  const jobCompatibility = element('jobCompatibility')
  function loadFailure(error: unknown, attached: boolean) {
    lastError = errorDetail(error)
    // Partially built scenes already own app-level cameras, layers and listeners.
    if (attached) failure(text(settings.language).sceneError, error)
    else console.error(error)
    return errorDetail(error)
  }
  let city: Awaited<ReturnType<typeof scene.prepare>> | undefined
  let preparing: Promise<void> | undefined
  let cityBackground = false,
    failed = ''
  function prepare(background = mode === 'speedrun') {
    if (city || preparing) return preparing
    cityBackground = background
    failed = ''
    preparing = scene
      .prepare(journey.bus, background)
      .then((result) => {
        city = result
      })
      .catch((e: unknown) => {
        if (signal.aborted) return
        failed = loadFailure(e, !!app.root.findByName('Luxembourg City'))
      })
      .finally(() => {
        preparing = undefined
      })
    return preparing
  }
  let night: Awaited<ReturnType<typeof scene.prepareNight>> | undefined
  let practiceStart: { state: 'cold' | 'drawing' | 'ready' } | undefined
  function preparingLevel() {
    return !!practiceStart || (journey.inCity && !city) || (journey.leg === 'bangkok' && !night)
  }
  function loadScreen() {
    const visible = screen === 'playing' && preparingLevel()
    if (loader.hidden === visible) {
      loader.hidden = !visible
      scene.replayWaiting(visible && !!playback && mode === 'speedrun')
    }
    if (!visible) return
    const t = text(settings.language)
    const ride = journey.leg === 'bangkok'
    const bus = journey.inCity
    const route = ride ? 'night-route' : bus ? 'bus-route' : 'harvest-route'
    if (!loader.classList.contains(route)) {
      loader.className = `curtain ${route}`
      element('loadPlace').textContent = ride ? 'Nana' : bus ? t.luxCity : t.location
      element('loadJob').textContent = ride ? t.bangkok : bus ? t.bus : t.harvest
    }
    const error = ride ? nightFailed : bus ? failed : ''
    if (cityError.textContent !== error) {
      cityError.textContent = error
      jobCompatibility.hidden = !error || compatibility
    }
    const status = error
      ? t.levelFailed
      : practiceStart?.state === 'drawing'
        ? t.firstFrame
        : ride
          ? t.nightLoading
          : bus
            ? t.cityLoading
            : t.loading
    if (cityStatus.textContent !== status) cityStatus.textContent = status
  }
  let nightLoading: Promise<void> | undefined
  let nightFailed = ''
  function prepareNight(background = mode === 'speedrun') {
    if (night || nightLoading) return nightLoading
    nightFailed = ''
    nightLoading = scene
      .prepareNight(background)
      .then((result) => {
        night = result
      })
      .catch((e: unknown) => {
        if (signal.aborted) return
        nightFailed = loadFailure(e, !!app.root.findByName('Bangkok')?.children.length)
      })
      .finally(() => {
        nightLoading = undefined
      })
    return nightLoading
  }
  const recorder = new Recorder()
  const {
    best,
    keep,
    listed,
    stop: stopChecking,
  } = personalBests(signal, () => {
    if (screen === 'records') refreshRecords()
  })
  let earlier: EarlierRuns | undefined
  let screen: Screen = 'home'
  let parent: 'home' | 'pause' | 'playing' = 'home'
  let mode: Mode = 'speedrun'
  let camera: BusCamera = 'chase'
  let shownCamera: BusCamera = 'chase'
  let manualCamera = false,
    orbit = 0
  let playback: Playback | null = null
  let last: Replay | null = null
  let demonstration: Replay | null = null,
    nightDemo: Replay | null = null
  let accumulator = 0,
    lastCommand = 0
  const input = controls(
    signal,
    () => loading.hidden && screen === 'playing',
    shortcut,
    () => {
      if (settings.sound) sound.unlock(scene.camera)
    },
  )
  const transport = replayControls(
    signal,
    settings,
    () => !!playback && screen === 'playing' && !!loader.hidden,
  )
  const mouse = freeLook(
    graphicsDevice.canvas,
    signal,
    () =>
      screen === 'photo' ||
      (screen === 'playing' && loader.hidden && (journey.leg !== 'field' || run.phase !== 'unloading')),
    (dx, dy) => {
      if (screen === 'photo') photo.pan(dx, dy)
      else if (dx) {
        const inside = shownCamera === 'cab' || shownCamera === 'saloon'
        orbit += (dx * (inside ? 2 : -2) * Math.PI) / innerWidth
      }
    },
  )
  function viewAngle() {
    return orbit + input.stickAngle()
  }
  function currentCamera() {
    return playback && orbit && !manualCamera ? shownCamera : camera
  }
  function center() {
    mouse.release()
    if (screen === 'photo') photo.reset()
    else orbit = 0
  }
  scene.quality(settings.quality)
  function busState() {
    return journey.inCity || (mode === 'speedrun' && journey.bus.finished) ? journey.bus : null
  }
  function bikeState() {
    return journey.leg === 'bangkok' ? journey.ride : null
  }
  function hud() {
    ui.update(run, mode, !!playback, busState(), input.device(), bikeState())
  }
  const online = community(settings, signal, show, (run) => start(run.mode, run))
  type Preparation = {
    view: 'field' | 'city' | 'bangkok' | null
    camera: 'cab' | 'chase'
    loadingSound: boolean
  }
  let preparation: Preparation | undefined
  let preparedQuality: typeof settings.quality | undefined
  let soundReady = false
  function show(next: Screen) {
    online.cancel()
    if (preparation && next !== 'preparation') {
      preparation = undefined
      scene.foreground(false)
    }
    if (playback && screen === 'playing') transport.cancelDrag()
    if (screen === 'records') stopChecking()
    screen = next
    if (next === 'records') refreshRecords()
    mouse.release()
    input.clear()
    accumulator = 0
    ui.show(next, !!playback)
    loadScreen()
    if (next === 'playing') hud()
  }
  function checkPreparation(request: Preparation) {
    if (preparation !== request || signal.aborted || preparedQuality !== settings.quality) return
    if (!settings.sound || soundReady) start('speedrun')
    else ui.preparing('bangkok', request.loadingSound ? 'sound' : 'soundFailed')
  }
  function prepareSound(request: Preparation) {
    if (settings.sound && !soundReady && !request.loadingSound) {
      request.loadingSound = true
      void Promise.all([sound.prepare('field'), sound.prepare('city'), sound.prepare('bangkok')]).then(
        (loaded) => {
          if (preparation !== request || signal.aborted) return
          request.loadingSound = false
          soundReady = loaded.every(Boolean)
          checkPreparation(request)
        },
      )
    }
    checkPreparation(request)
  }
  async function prepareSpeedrun() {
    const request: Preparation = { view: 'field', camera: 'chase', loadingSound: false }
    preparation = request
    practiceStart = undefined
    playback = null
    journey.reset('speedrun', speedrunSeed)
    scene.clearTracks()
    ui.update(run, 'speedrun', false, null, input.device(), null)
    ui.preparing('field', 'loading')
    show('preparation')
    prepareSound(request)
    if (preparedQuality === settings.quality) return
    scene.foreground(true)
    const active = () => preparation === request && !signal.aborted
    async function draw(view: NonNullable<Preparation['view']>, camera: Preparation['camera']) {
      if (!active()) return false
      request.view = view
      request.camera = camera
      app.renderNextFrame = true
      await new Promise<void>((resolve) => app.once('frameend', () => resolve()))
      return active() && (await graphicsDevice.submittedFrameReady()) && active()
    }
    scene.primeField()
    if (!(await draw('field', 'cab'))) return
    ui.preparing('field', 'drawing')
    if (!(await draw('field', 'chase'))) return

    ui.preparing('city', 'loading')
    // A background city pass borrows the field sun. Foreground passes need an empty world layer.
    request.view = cityBackground && (preparing || city) ? 'field' : null
    await prepare(false)
    if (!active()) return
    if (!city) {
      scene.foreground(false)
      request.view = 'field'
      ui.preparing('city', 'error', failed)
      return
    }
    await city.prepared
    if (!active()) return
    request.view = null
    activate(null)
    await scene.warmCity(city)
    if (!active()) return
    ui.preparing('city', 'drawing')
    if (!(await draw('city', 'cab')) || !(await draw('city', 'chase'))) return

    ui.preparing('bangkok', 'loading')
    request.view = null
    activate(null)
    await prepareNight(false)
    if (!active()) return
    if (!night) {
      scene.foreground(false)
      request.view = 'field'
      ui.preparing('bangkok', 'error', nightFailed)
      return
    }
    await night.prepared
    if (!active()) return
    await scene.warmNight(night)
    if (!active()) return
    ui.preparing('bangkok', 'drawing')
    if (!(await draw('bangkok', 'cab')) || !(await draw('bangkok', 'chase'))) return
    if (!(await draw('field', 'chase'))) return
    scene.foreground(false)
    preparedQuality = settings.quality
    checkPreparation(request)
  }
  function start(next: Mode, replay: Replay | null = null) {
    if (
      next === 'speedrun' &&
      !replay &&
      (preparedQuality !== settings.quality || (settings.sound && !soundReady))
    ) {
      void prepareSpeedrun()
      return
    }
    mode = next
    idleSeconds = 0
    lastCommand = 0
    sound.start()
    camera = shownCamera = 'chase'
    manualCamera = false
    orbit = 0
    parent = 'playing'
    playback = replay ? new Playback(replay) : null
    transport.open(replay)
    recorder.reset()
    scene.clearTracks()
    journey.reset(next, replay?.seed ?? speedrunSeed, replay?.rules)
    if (next === 'bus' || (next === 'speedrun' && replay && replay.rules !== 1)) prepare()
    if (next === 'bangkok') prepareNight()
    practiceStart =
      (next === 'practice' && screen === 'practice') ||
      (next === 'bangkok' && !night?.root.enabled) ||
      (next === 'bus' && !city?.root.enabled)
        ? { state: 'cold' }
        : undefined
    loader.className = 'curtain'
    show('playing')
  }
  function finish() {
    orbit = 0
    if (journey.leg !== 'field') {
      camera = 'chase'
      manualCamera = false
    }
    last = playback?.replay ?? recorder.result(run, mode, busState() ?? undefined, bikeState() ?? undefined)
    const previous = playback ? null : best(mode, last?.rules, run.seed)
    let saved = true
    if (!playback && last && (!previous || last.ticks < previous.ticks)) saved = keep(last)
    ui.results(run, mode, previous, !!playback, !!last, saved, busState(), bikeState())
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
        : value === 'high' && journey.leg !== 'field'
          ? 'scenic'
          : value === 'scenic' && journey.inCity
            ? 'saloon'
            : 'chase'
  }
  function cycle() {
    const current = currentCamera()
    center()
    if (screen === 'photo') {
      photo.start(nextCamera(photo.view.camera), 'manual', 0)
      return
    }
    if (journey.leg !== 'field') manualCamera = true
    camera = nextCamera(current)
  }
  function photograph() {
    if (screen === 'photo') {
      show(photoParent)
      return
    }
    if (
      preparingLevel() ||
      journey.leg === 'field' ||
      (screen !== 'playing' && screen !== 'pause' && screen !== 'results')
    )
      return
    photoParent = screen
    photo.start(input.glancing() ? 'kerb' : currentCamera(), direction(), viewAngle())
    show('photo')
  }
  function persistSettings() {
    savePreferences(settings)
  }
  function toggle(setting: string) {
    if (setting === 'language') settings.language = settings.language === 'en' ? 'lb' : 'en'
    else if (setting === 'sound') {
      settings.sound = !settings.sound
      if (settings.sound) sound.unlock(scene.camera)
      if (preparation) prepareSound(preparation)
    } else if (setting === 'music' || setting === 'vehicles' || setting === 'ambience')
      settings[setting] = !settings[setting]
    else if (setting === 'quality') {
      settings.quality =
        settings.quality === 'high' ? 'medium' : settings.quality === 'medium' ? 'low' : 'high'
      scene.quality(settings.quality)
    }
    ui.localize()
    persistSettings()
  }
  async function share() {
    const t = text(settings.language)
    const result = bikeState()
      ? `woot's game · ${t[mode]} · ${time(journey.ticks)}\n${run.ticks ? `${t.harvest} ${time(run.ticks)} · ${t.bus} ${time(journey.bus.ticks)} · ` : ''}${t.bangkok} ${time(journey.ride.ticks)} · ${t.closePass} ${journey.ride.passes}`
      : journey.inCity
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
    else if (screen === 'publish') show(online.returnTo())
    else if (screen === 'photo') show(photoParent)
    else if (screen === 'pause') show('playing')
    else if (screen === 'settings' || screen === 'controls') show(parent)
    else if (screen !== 'home') action('home')
  }
  function watch(mode: Mode, version?: number) {
    const replay = best(mode, version)
    if (replay) start(mode, replay)
  }
  function refreshRecords() {
    const speedrun = listed('speedrun'),
      field = listed('practice'),
      bus = listed('bus'),
      legacy = listed('speedrun', 1),
      bike = listed('bangkok')
    earlier = new Map([
      ['watchSpeedrun13', listed('speedrun', harvestRules)],
      ['watchPractice12', listed('practice', shortBoostRules)],
      ['watchSpeedrun12', listed('speedrun', shortBoostRules)],
      ['watchPractice11', listed('practice', burstRules)],
      ['watchSpeedrun11', listed('speedrun', burstRules)],
      ['watchPractice10', listed('practice', parkedRules)],
      ['watchSpeedrun10', listed('speedrun', parkedRules)],
      ['watchPractice9', listed('practice', curvedRules)],
      ['watchSpeedrun9', listed('speedrun', curvedRules)],
      ['watchPractice8', listed('practice', taperedRules)],
      ['watchSpeedrun8', listed('speedrun', taperedRules)],
      ['watchPractice1', listed('practice', 1)],
      ['watchSpeedrun7', listed('speedrun', safeRecoveryRules)],
      ['watchBangkok7', listed('bangkok', safeRecoveryRules)],
      ['watchSpeedrun6', listed('speedrun', reverseRules)],
      ['watchBangkok6', listed('bangkok', reverseRules)],
      ['watchSpeedrun5', listed('speedrun', forwardOnlyRules)],
      ['watchBangkok5', listed('bangkok', forwardOnlyRules)],
      ['watchSpeedrun4', listed('speedrun', firstNightRules)],
      ['watchBangkok4', listed('bangkok', firstNightRules)],
      ['watchSpeedrun3', listed('speedrun', routeRules)],
      ['watchBus3', listed('bus', routeRules)],
      ['watchSpeedrun2', listed('speedrun', originalRouteRules)],
      ['watchBus2', listed('bus', originalRouteRules)],
    ])
    ui.records(speedrun, field, bus, legacy, earlier, bike)
    online.saved('watchSpeedrun', speedrun)
    online.saved('watchPractice', field)
    online.saved('watchBus', bus)
    online.saved('watchBangkok', bike)
    online.saved('watchLegacy', legacy)
    for (const [action, replay] of earlier) online.saved(action, replay)
  }
  function action(name: string) {
    if (name !== 'sound') sound.press(name === 'back' || name === 'home')
    const previous = earlier?.get(name)
    if (previous) return start(previous.mode, previous)
    switch (name) {
      case 'webgl2':
        return tryWebGL2()
      case 'graphicsReport':
        return void copyReport(element('graphicsReport'))
      case 'cancelLoad':
      case 'cancelPrepare':
      case 'home':
        parent = 'home'
        playback = null
        show('home')
        break
      case 'retryPrepare':
        void prepareSpeedrun()
        break
      case 'startMuted':
        if (preparation && settings.sound) toggle('sound')
        break
      case 'practice':
        show('practice')
        break
      case 'harvest':
        start('practice')
        break
      case 'speedrun':
      case 'bus':
      case 'bangkok':
        start(name)
        break
      case 'nightDemo':
        nightDemo ??= readReplay(nightTrace)
        start('bangkok', nightDemo)
        break
      case 'ride':
        demonstration ??= readReplay(service)
        start('bus', demonstration)
        break
      case 'board':
        void online.board()
        break
      case 'publish':
        if (last && !playback) online.publish(last, 'results')
        break
      case 'records':
        show('records')
        break
      case 'controls':
      case 'settings':
        parent = screen === 'playing' ? 'playing' : screen === 'pause' ? 'pause' : 'home'
        show(name)
        break
      case 'watchSpeedrun':
        watch('speedrun')
        break
      case 'watchBangkok':
        watch('bangkok')
        break
      case 'watchBus':
        watch('bus')
        break
      case 'watchLegacy':
        watch('speedrun', 1)
        break
      case 'watchPractice':
        watch('practice')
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
        photo.save(bikeState()?.ticks ?? journey.bus.ticks, !!bikeState())
        break
      case 'zoomIn':
      case 'zoomOut':
        photo.magnify(name === 'zoomIn' ? 1.16 : 1 / 1.16)
        break
      case 'reframe':
        center()
        break
      case 'look':
        if (mouse.active()) mouse.release()
        else if (orbit) center()
        else void mouse.follow()
        break
      case 'camera':
        cycle()
        break
      case 'sound':
      case 'vehicles':
      case 'ambience':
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
    if (!loading.hidden) return
    if (key === 'back' && mouse.active()) mouse.release()
    else if (key === 'back') back()
    else if (key === 'pause') {
      if (screen === 'playing' || screen === 'pause') back()
      else if (screen === 'home') start('speedrun')
    } else if (key === 'sound') toggle('sound')
    else if (key === 'help' && (screen === 'playing' || screen === 'home' || screen === 'pause'))
      action('controls')
    else if (key === 'photo') photograph()
    else if (key === 'camera' && (screen === 'playing' || screen === 'photo')) cycle()
    else if (key === 'center' && (screen === 'playing' || screen === 'photo')) center()
    else if ((key === 'left' || key === 'right') && screen === 'practice')
      ui.selectRoute(key === 'left' ? -1 : 1)
    else if (screen === 'playing' && (key === 'left' || key === 'right' || key === 'up' || key === 'down')) {
      if (playback && loader.hidden) transport.shortcut(key)
    } else if (key === 'confirm') ui.confirm()
    else if (key === 'up' || key === 'down') ui.select(key === 'up' ? -1 : 1)
  }
  function blur() {
    mouse.release()
    if (screen === 'playing') show('pause')
    else input.clear()
    sound.suspend()
  }
  for (const channel of channels) {
    const key = `${channel}Level` as const
    const slider = element(key)
    if (!(slider instanceof HTMLInputElement)) throw new Error('Missing level control')
    slider.addEventListener(
      'input',
      () => {
        settings[key] = slider.valueAsNumber
        element(channel).textContent = `${slider.value}%`
        if (channel === 'vehicles') sound.preview()
        persistSettings()
      },
      { signal },
    )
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
  function validate() {
    void graphicsDevice.checkFrame(() => {
      if (screen === 'home') show('home')
      loading.hidden = true
      element('main').hidden = false
      if (screen === 'home') online.incoming()
    })
  }
  window.addEventListener(
    'hashchange',
    () => {
      if (loading.hidden && screen === 'home') online.incoming()
    },
    { signal },
  )
  const pipelines:
    | (WebgpuGraphicsDevice['renderPipeline'] & {
        precompile?: (
          gpu: GPUDevice,
          descriptor: GPURenderPipelineDescriptor,
        ) => Promise<GPURenderPipeline | null>
      })
    | undefined = 'renderPipeline' in graphicsDevice ? graphicsDevice.renderPipeline : undefined
  let warming = true
  const lost = app.graphicsDevice.on('devicelost', () => {
    delete pipelines?.precompile
    if (warming) {
      warming = false
      app.autoRender = true
    }
    app.off('frameend', validate)
    preparedQuality = undefined
    if (preparation) show('home')
    blur()
    element('main').hidden = true
    element('loadingText').textContent = text(settings.language).restoring
    loading.hidden = false
  })
  const restored = app.graphicsDevice.on('devicerestored', () => {
    if (!warming) app.once('frameend', validate)
  })
  window.addEventListener('blur', blur, { signal })
  window.addEventListener(
    'storage',
    ({ key }) => {
      if (screen === 'records' && (key === null || key.startsWith(recordPrefix))) refreshRecords()
    },
    { signal },
  )
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) blur()
    },
    { signal },
  )
  function activate(view: Preparation['view']) {
    job = view ?? 'preparing'
    scene.farm.enabled = view === 'field'
    if (city) city.root.enabled = view === 'city'
    if (night) night.root.enabled = view === 'bangkok'
    scene.setLighting(
      view === 'bangkok' && night
        ? 'night'
        : view === 'city' && city
          ? 'city'
          : view === null
            ? null
            : 'field',
    )
  }
  function update(dt: number) {
    if (warming) {
      scene.update(run, 'cab', 0)
      return
    }
    if (document.hidden || !document.hasFocus()) {
      if (screen === 'playing') blur()
    } else if (loading.hidden) input.poll()
    if (preparation) {
      const { view, camera } = preparation
      activate(view)
      if (view === 'field') scene.update(run, camera, 0)
      else if (view === 'city') city?.update(journey.bus, camera, settings.quality, 0, 'live')
      else if (view === 'bangkok') night?.update(journey.ride, camera, settings.quality, 0, 'live')
      sound.update(run, settings, 'menu', null, 'chase', null, 0)
      return
    }
    if (screen === 'playing') {
      if (practiceStart?.state === 'ready') {
        practiceStart = undefined
        accumulator = dt = 0
      }
      const target = playback ? transport.target : null
      if (target !== null && playback) {
        sound.seek()
        if (target < journey.ticks) {
          const replay = playback.replay
          journey.reset(mode, replay.seed, replay.rules)
          playback.rewind()
          scene.clearTracks()
          night?.trace(journey.ride)
          lastCommand = 0
          camera = shownCamera = 'chase'
          manualCamera = false
          center()
        }
        accumulator = target - journey.ticks
        dt = 0
      } else {
        if (playback) dt *= transport.stopped ? 0 : transport.rate
        accumulator += dt * hz
      }
      const deadline = target === null ? 0 : performance.now() + 10
      while (accumulator >= 1) {
        if (target !== null && accumulator % 128 === 0 && performance.now() >= deadline) return
        accumulator--
        if (preparingLevel()) {
          accumulator = 0
          break
        }
        const tick = journey.ticks
        const leg = journey.leg
        const data = playback
          ? playback.input(tick)
          : input.sample(leg, leg === 'bangkok' && journey.ride.version === nightRules)
        journey.step(data)
        lastCommand = data
        if (settings.sound && !soundReady && mode === 'speedrun') {
          if (leg === 'field' && run.ticks === 12 * hz && playback?.replay.rules !== 1) sound.prepare('city')
          if (
            leg === 'city' &&
            journey.bus.ticks === 10 * hz &&
            (!playback || playback.replay.rules >= firstNightRules)
          )
            sound.prepare('bangkok')
        }
        if (leg === 'field') scene.trace(run)
        if (leg === 'city') city?.trace(journey.bus)
        if (leg === 'bangkok') night?.trace(journey.ride)
        if (
          leg === 'city' &&
          mode === 'speedrun' &&
          journey.bus.ticks === 4 * hz &&
          (!playback || playback.replay.rules >= firstNightRules)
        )
          prepareNight()
        if (leg !== journey.leg) {
          lastCommand = 0
          manualCamera = false
          center()
          input.clear()
          camera = 'chase'
        }
        if (!playback && journey.ticks !== tick) recorder.record(tick, data)
        if (journey.finished) {
          finish()
          break
        }
      }
      if (playback) {
        if (target !== null && journey.ticks === target) {
          transport.complete()
        }
        transport.update(journey.ticks)
      }
      hud()
    }
    const menu =
      screen === 'home' ||
      screen === 'practice' ||
      screen === 'records' ||
      screen === 'board' ||
      screen === 'shared' ||
      screen === 'publish' ||
      ((screen === 'settings' || screen === 'controls') && parent === 'home')
    const transfer = run.phase === 'unloading' || run.phase === 'finished'
    if (run.phase === 'unloading' && mouse.active()) mouse.release()
    const paused = !menu && (screen !== 'playing' || (!!playback && transport.stopped))
    if (!journey.ticks && !playback && !menu && !paused && !preparingLevel()) idleSeconds += dt
    const drivingBus = !menu && journey.inCity
    const riding = !menu && journey.leg === 'bangkok'
    loadScreen()
    activate(riding ? 'bangkok' : drivingBus ? 'city' : 'field')
    const picture = screen === 'photo' ? photo.view : null
    if (screen === 'playing' || picture)
      ui.cameraControls(input.device(), mouse.active(), !!orbit, journey.ticks < 900)
    let listening: BusCamera = picture?.camera ?? (input.glancing() ? 'kerb' : currentCamera())
    // Keep the curtain up through the destination's first submitted frame.
    if (
      screen === 'playing' &&
      practiceStart?.state === 'cold' &&
      (journey.leg === 'field' || (night && riding) || (city && drivingBus))
    ) {
      const request = practiceStart
      request.state = 'drawing'
      app.renderNextFrame = true
      app.once('frameend', async () => {
        request.state = (await graphicsDevice.submittedFrameReady()) ? 'ready' : 'cold'
      })
    }
    if (night && riding) {
      listening = night.update(
        journey.ride,
        listening,
        settings.quality,
        picture?.look ?? viewAngle(),
        picture?.direction ?? direction(),
        picture?.yaw,
        picture?.tilt,
        picture?.zoom,
        paused ? 0 : dt,
      )
    } else if (city && drivingBus) {
      listening = city.update(
        journey.bus,
        listening,
        settings.quality,
        picture?.look ?? viewAngle(),
        picture?.direction ?? direction(),
        picture?.yaw,
        picture?.tilt,
        picture?.zoom,
        idleSeconds,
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
        viewAngle(),
        idleSeconds,
      )
    if (!picture && listening !== 'kerb') shownCamera = listening
    sound.update(
      run,
      settings,
      menu ? 'menu' : screen === 'results' ? 'results' : paused || !loader.hidden ? 'paused' : 'playing',
      drivingBus ? journey.bus : null,
      menu || (transfer && !drivingBus && !riding) ? 'chase' : listening,
      riding ? journey.ride : null,
      lastCommand,
    )
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('timings') === '1')
    frameTimes(app, journey, () => screen, loader, scene.sceneScale)
  const cadence = new FrameCadence()
  const tick = app.tick
  app.tick = (timestamp, xr) => {
    if (settings.quality !== 'low' || screen !== 'playing' || !app.autoRender || app.timeScale !== 1)
      cadence.reset()
    else if (timestamp !== undefined && !cadence.ready(timestamp)) {
      app.requestAnimationFrame()
      return
    }
    tick(timestamp, xr)
  }
  const pacing = app.on('frameupdate', (ms: number) => {
    if (!night?.root.enabled || preparingLevel()) return
    if (screen === 'photo') scene.pace(0, 'photo')
    else if (screen === 'playing' && app.autoRender && app.timeScale > 0)
      scene.pace(ms, night.nearCrossing ? 'crossing' : 'road')
  })
  const queueSample = app.on('frameend', () => {
    if (
      screen === 'playing' &&
      night?.root.enabled &&
      night.nearCrossing &&
      !preparingLevel() &&
      app.autoRender &&
      app.timeScale > 0
    )
      scene.probe(graphicsDevice)
  })
  app.on('update', update)
  app.on('destroy', () => {
    delete pipelines?.precompile
    app.tick = tick
    queueSample.off()
    pacing.off()
    lost.off()
    restored.off()
    events.abort()
    app.off('update', update)
  })
  // Compile Gutland's opening pipelines concurrently instead of serialising ~55
  // synchronous createRenderPipeline calls on the main thread (especially slow in WebKit).
  const initialPipelines: Promise<GPURenderPipeline | null>[] = []
  if (pipelines)
    pipelines.precompile = (gpu, descriptor) => {
      const job = gpu.createRenderPipelineAsync(descriptor).catch(() => null)
      initialPipelines.push(job)
      return job
    }
  app.once('frameend', () => {
    delete pipelines?.precompile
    if (!warming || signal.aborted) return
    app.autoRender = false
    void Promise.all(initialPipelines).then(() => {
      initialPipelines.length = 0
      if (signal.aborted || !warming) return
      warming = false
      app.autoRender = true
      if (!graphicsDevice.isContextLost()) app.once('frameend', validate)
    })
  })
  app.start()
}

let app: AppBase | undefined
let closed = false
const running = new AbortController()
function close() {
  closed = true
  running.abort()
  const current = app
  app = undefined
  current?.destroy()
}
import.meta.hot?.dispose(close)
const describeGraphics = () =>
  graphicsReport({
    device: app?.graphicsDevice,
    reason: choice.reason,
    quality: settings.quality,
    job,
    error: lastError,
  })
async function copyReport(label: HTMLElement, details = describeGraphics()) {
  const t = text(settings.language)
  try {
    await navigator.clipboard.writeText(details)
    label.textContent = t.copied
  } catch {
    // Without clipboard access, show the text ready to copy by hand.
    const box = document.querySelector('.report-text') ?? document.createElement('textarea')
    if (!(box instanceof HTMLTextAreaElement)) return
    box.className = 'report-text'
    box.readOnly = true
    box.value = details
    ;(label.closest('button') ?? label).after(box)
    box.select()
  }
  setTimeout(() => {
    label.textContent = t.graphicsReport
  }, 1800)
}
function tryWebGL2() {
  const url = new URL(location.href)
  url.searchParams.set('renderer', 'webgl2')
  location.assign(url)
}

function failure(message: string, reason: unknown) {
  if (closed) return
  element('main').hidden = true
  loading.hidden = false
  element('loadingText').textContent = message
  lastError = errorDetail(reason)
  element('loadingError').textContent = lastError
  const report = element('failureReport')
  // The device is destroyed below. Describe it first.
  const details = describeGraphics()
  report.textContent = text(settings.language).graphicsReport
  report.hidden = false
  report.onclick = () => copyReport(report, details)
  const retry = element('reload')
  retry.textContent = text(settings.language).reload
  retry.hidden = false
  retry.onclick = () => location.reload()
  if (app?.graphicsDevice.isWebGPU) {
    const fallback = element('compatibility')
    fallback.textContent = text(settings.language).compatibility
    fallback.hidden = false
    fallback.onclick = tryWebGL2
  }
  console.error(reason && typeof reason === 'object' && 'message' in reason ? reason.message : reason)
  try {
    close()
  } catch (error) {
    console.error(error)
  }
}
const failedGraphics = (error: unknown) => failure(text(settings.language).graphicsError, error)
async function startGame() {
  const canvas = element('game')
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Canvas not found')
  const graphics = await createApplication(canvas, failedGraphics, choice.renderer)
  app = graphics.app
  if (closed) return close()
  if (graphics.graphicsDevice.isWebGPU) watchWebGPU(running.signal)
  if (graphicsCard(graphics.graphicsDevice).software) {
    element('software').hidden = false
    // A software renderer cannot reach the settings screen on High.
    if (!hasPreferences()) settings.quality = 'low'
  }
  element('loadingText').textContent = text(settings.language).loading
  const field = landscape(app)
  const sound = audio(settings.sound)
  app.once('destroy', sound.destroy)
  const scene = await field
  element('loadingText').textContent = text(settings.language).firstFrame
  if (!closed) game(graphics, scene, sound)
}
await startGame().catch((error: unknown) => {
  failure(app ? text(settings.language).error : text(settings.language).webgpu, error)
})
