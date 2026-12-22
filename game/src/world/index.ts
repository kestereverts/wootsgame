import {
  type AppBase,
  Entity,
  FILLMODE_FILL_WINDOW,
  LAYERID_WORLD,
  Layer,
  RESOLUTION_AUTO,
  TONEMAP_NEUTRAL,
} from 'playcanvas'
import { limitedMemory } from '../compatibility.ts'
import type { BusView } from '../simulation/bus.ts'
import { Harvest, hz, type View } from '../simulation/harvest.ts'
import { assets, type SceneAtlas } from './assets.ts'
import { cameras, type Shot } from './cameras.ts'
import { chaff } from './chaff.ts'
import { CompilationBudget } from './compilation.ts'
import { verge } from './crops.ts'
import { exposure, type Lighting } from './exposure.ts'
import { fence } from './fence.ts'
import { meadow } from './grass.ts'
import { terrain, woodland } from './land.ts'
import { lighting, profiles, type Quality } from './light.ts'
import { Residency } from './residency.ts'
import { wheelMarks } from './tracks.ts'
import { vehicles } from './vehicles.ts'
import { village } from './village.ts'
import { crops } from './wheat.ts'

export async function landscape(app: AppBase) {
  const { combine, truck, sky, maps, horizon, clouds } = await assets(app)
  const detail = new Layer({ name: 'Main camera details' })
  app.scene.layers.insert(detail, 1)
  const rear = new Layer({ name: 'Rear views' })
  app.scene.layers.insert(rear, 1)
  const camera = new Entity('Player')
  camera.addComponent('camera', {
    fov: 51,
    nearClip: 0.09,
    farClip: 770,
    toneMapping: TONEMAP_NEUTRAL,
    layers: [LAYERID_WORLD, detail.id],
  })
  app.root.addChild(camera)
  const light = lighting(app, camera, sky, maps, horizon, clouds, detail.id)
  if (light.sun.light) light.sun.light.layers = [LAYERID_WORLD, detail.id, rear.id]
  terrain(app, light, detail.id, rear.id)
  const boundary = fence(app, light, detail.id)
  woodland(app, light, detail.id, rear.id)
  village(app, light, detail.id)
  verge(app, light, detail.id)
  const tracks = wheelMarks(app, light)
  const grass = meadow(app, light.meadow, light.sprigs, detail.id)
  const views = cameras(app, camera, detail.id, rear.id)
  const wheat = await crops(app, light, detail.id, rear.id, views, profiles.high.detail)
  const atlases: Record<Lighting, SceneAtlas[]> = { field: wheat.atlases, city: [], night: [] }
  for (const atlas of atlases.field) atlas.show()
  const particles = chaff(app, detail.id, clouds, light.sunVector)
  const machinery = vehicles(app, combine, truck, detail.id)
  light.finish()
  if (!camera.camera || !light.sun.light) throw new Error('Missing harvest lighting')
  const { setExposure: film, frame, pace, probe } = exposure(app, camera.camera)
  app.setCanvasFillMode(FILLMODE_FILL_WINDOW)
  app.setCanvasResolution(RESOLUTION_AUTO)
  let q: Quality = 'high',
    elapsed = 0
  function resize() {
    app.graphicsDevice.maxPixelRatio = Math.min(
      devicePixelRatio,
      2,
      Math.sqrt(profiles[q].pixels / (innerWidth * innerHeight)),
    )
    app.resizeCanvas()
  }
  function quality(value: Quality) {
    q = value
    film(q, currentLighting ?? 'field')
    const sun = light.sun.light
    if (sun) {
      sun.shadowResolution = profiles[q].shadow
    }
    resize()
  }
  resize()
  window.addEventListener('resize', resize)
  app.on('destroy', () => window.removeEventListener('resize', resize))
  const farm = new Entity('Gutland')
  for (const node of [...app.root.children]) if (node !== camera) node.reparent(farm)
  app.root.addChild(farm)
  const residency = limitedMemory(app.graphicsDevice) ? new Residency(app.graphicsDevice) : undefined
  residency?.add('field', farm)
  const opening = new Harvest()
  opening.x = 8
  opening.seatWheels()
  let inMenu = false
  function update(state: View, mode: Shot, dt: number, look = 0, waiting = 0) {
    const run = mode === 'menu' ? opening : state
    if (mode === 'menu' && !inMenu) tracks.clear()
    inMenu = mode === 'menu'
    boundary(run.curved)
    tracks.upload()
    elapsed += dt
    const eye = machinery.update(run, mode === 'cab', inMenu ? elapsed : waiting)
    views.shot(run, mode, elapsed, look, eye)
    const weatherTime = inMenu ? elapsed : run.ticks / hz
    particles.update(run, weatherTime, inMenu)
    const p = camera.getPosition()
    grass(p.x, p.z, profiles[q].grass)
    wheat.update(profiles[q].detail, run.mask)
    light.update(run, elapsed, q, weatherTime)
  }
  let citySun: Entity | undefined
  const harvestSun = light.sun.light
  const harvestShadows = harvestSun.castShadows
  const budget = new CompilationBudget()
  async function prepare(service: BusView, preheat: boolean) {
    const construction = preheat || budget.foreground ? budget : undefined
    const { buildCity } = await import('../city/index.ts')
    const city = await buildCity(
      app,
      camera,
      detail.id,
      rear.id,
      sky,
      light,
      service,
      preheat ? budget : undefined,
      !!frame && q !== 'low',
      construction,
    )
    citySun = city.sun
    atlases.city.push(city.atlas)
    residency?.add('city', city.root)
    return city
  }
  const avenue = new Entity('Bangkok')
  avenue.enabled = false
  app.root.addChild(avenue)
  async function prepareNight(preheat: boolean) {
    const schedule = preheat || budget.foreground ? budget : undefined
    const { buildBangkok } = await import('../bangkok/index.ts')
    const night = await buildBangkok(app, camera, avenue, detail.id, rear.id, schedule, q, frame)
    atlases.night.push(night.atlas)
    residency?.add('night', avenue)
    return night
  }
  let currentLighting: Lighting | null = 'field'
  function setLighting(value: Lighting | null) {
    if (value === currentLighting) return
    if (currentLighting) for (const atlas of atlases[currentLighting]) atlas.hide()
    // Disabling a light's parent alone retains its shadow map.
    harvestSun.castShadows = harvestShadows && value === 'field'
    // An inactive city can still need its offscreen depth binding for a preset change.
    if (citySun?.light && (currentLighting === 'city' || value === 'city'))
      citySun.light.castShadows = value === 'city'
    currentLighting = value
    residency?.show(value)
    if (!value) return
    for (const atlas of atlases[value]) atlas.show()
    film(q, value)
  }
  const restored = app.graphicsDevice.on('devicerestored', () => residency?.reset(currentLighting))
  app.on('destroy', () => restored.off())
  return {
    camera,
    quality,
    update,
    trace(run: View) {
      machinery.trace(run)
      tracks.trace(run)
      particles.trail.trace(run)
    },
    clearTracks() {
      tracks.clear()
      particles.trail.clear()
    },
    farm,
    prepare,
    prepareNight,
    primeField: machinery.prime,
    warmCity(city: Awaited<ReturnType<typeof prepare>>) {
      residency?.restore('city')
      return city.warm(!!frame && q !== 'low')
    },
    warmNight(night: Awaited<ReturnType<typeof prepareNight>>) {
      residency?.restore('night')
      return night.warm(q, budget)
    },
    foreground(active: boolean) {
      budget.foreground = active
    },
    replayWaiting(waiting: boolean) {
      budget.replayWaiting = waiting
    },
    sceneScale: () => (frame?.enabled ? frame.rendering.renderTargetScale : 1),
    pace,
    probe,
    setLighting,
  }
}
