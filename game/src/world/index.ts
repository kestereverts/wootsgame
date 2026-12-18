import {
  type AppBase,
  Entity,
  FILLMODE_FILL_WINDOW,
  LAYERID_WORLD,
  Layer,
  RESOLUTION_AUTO,
  TONEMAP_NEUTRAL,
} from 'playcanvas'
import type { BusView } from '../simulation/bus.ts'
import { cut } from '../simulation/field.ts'
import { Harvest, headerTime, hz, type View } from '../simulation/harvest.ts'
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
  fence(app, light, detail.id)
  woodland(app, light, detail.id, rear.id)
  village(app, light, detail.id)
  verge(app, light, detail.id)
  const tracks = wheelMarks(app, light)
  const grass = meadow(app, light.meadow, light.sprigs, detail.id)
  const wheat = crops(app, light, detail.id, rear.id)
  const atlases: Record<Lighting, SceneAtlas[]> = { field: wheat.atlases, city: [], night: [] }
  for (const atlas of atlases.field) atlas.show()
  const particles = chaff(app, detail.id, clouds, light.sunVector)
  const machinery = vehicles(app, combine, truck, detail.id)
  light.finish()
  const shot = cameras(app, camera, detail.id, rear.id)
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
    film(q, currentLighting)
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
  const opening = new Harvest()
  opening.x = 8
  opening.z = 17
  opening.header = headerTime
  opening.phase = 'driving'
  opening.seatWheels()
  for (let z = 49; z >= opening.z; z -= 0.065) opening.cutCells += cut(opening.mask, opening.x, z, 0, 1)
  let inMenu = false
  function update(state: View, mode: Shot, dt: number, look = 0) {
    const run = mode === 'menu' ? opening : state
    if (mode === 'menu' && !inMenu) tracks.opening(run.x, run.z)
    inMenu = mode === 'menu'
    tracks.upload()
    elapsed += dt
    const eye = machinery(run, mode === 'cab', dt)
    shot(run, mode, elapsed, look, eye)
    const weatherTime = inMenu ? elapsed : run.ticks / hz
    particles.update(run, weatherTime, inMenu)
    const p = camera.getPosition()
    grass(p.x, p.z, profiles[q].grass)
    wheat.update(p.x, p.z, profiles[q].detail)
    light.update(run, elapsed, q, weatherTime)
  }
  let citySun: Entity | undefined
  const harvestSun = light.sun.light
  const harvestShadows = harvestSun.castShadows
  const budget = new CompilationBudget()
  async function prepare(service: BusView, preheat: boolean) {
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
    )
    citySun = city.sun
    atlases.city.push(city.atlas)
    return city
  }
  const avenue = new Entity('Bangkok')
  avenue.enabled = false
  app.root.addChild(avenue)
  async function prepareNight(preheat: boolean) {
    const { buildBangkok } = await import('../bangkok/index.ts')
    const night = await buildBangkok(
      app,
      camera,
      avenue,
      detail.id,
      rear.id,
      preheat ? budget : undefined,
      q,
      frame,
    )
    atlases.night.push(night.atlas)
    return night
  }
  let currentLighting: Lighting = 'field'
  function setLighting(value: Lighting) {
    if (value === currentLighting) return
    for (const atlas of atlases[currentLighting]) atlas.hide()
    currentLighting = value
    // Disabling a light's parent alone retains its shadow map.
    harvestSun.castShadows = harvestShadows && value === 'field'
    if (citySun?.light) citySun.light.castShadows = value === 'city'
    for (const atlas of atlases[value]) atlas.show()
    film(q, currentLighting)
  }
  return {
    camera,
    quality,
    update,
    trace(run: View) {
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
    sceneScale: () => (frame?.enabled ? frame.rendering.renderTargetScale : 1),
    pace,
    probe,
    setLighting,
  }
}
