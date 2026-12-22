import { ADDRESS_REPEAT, type AppBase, Asset, Entity, type RenderComponent, type Texture } from 'playcanvas'
import { recordWalls } from '../audio/streets.ts'
import type { BusView } from '../simulation/bus.ts'
import { streets } from '../simulation/streets.ts'
import { compressed, load, model, sceneStep, shrinkTiles } from '../world/assets.ts'
import type { CompilationBudget } from '../world/compilation.ts'
import type { Quality, Surfaces } from '../world/light.ts'
import { infill } from './architecture/index.ts'
import { lamps } from './architecture/lamps.ts'
import { bakerShot } from './baker-shot.ts'
import { blocks } from './blocks.ts'
import { type BusCamera, type Direction, viewpoints } from './cameras.ts'
import { contacts } from './contact.ts'
import { District } from './district.ts'
import { fleet } from './fleet.ts'
import { gardens } from './gardens.ts'
import { volumes } from './indirect.ts'
import { cathedral, skyline, station, viaduct } from './landmarks.ts'
import { Lettering } from './lettering.ts'
import { pennants } from './pennants.ts'
import { crowd } from './people.ts'
import { quarters } from './quarters.ts'
import { railway } from './railway.ts'
import { reflections } from './reflections.ts'
import { cathedralSquare } from './square.ts'
import { streetscape } from './streets.ts'
import { sunlight } from './sun.ts'
import { services } from './traffic.ts'
import { plant, valleyFloor } from './valley.ts'
import { warm } from './warm.ts'

const names = ['asphalt', 'asphalt-normal', 'limestone', 'limestone-normal'] as const
export type CityMaps = Record<(typeof names)[number], Texture>
export async function buildCity(
  app: AppBase,
  camera: Entity,
  detail: number,
  rear: number,
  sky: Texture,
  shared: Surfaces,
  service: BusView,
  preheat: CompilationBudget | undefined,
  hdr: boolean,
  construction = preheat,
) {
  const abort = new AbortController()
  const cancel = () => abort.abort()
  app.on('destroy', cancel)
  try {
    const [vehicle, face, street, seats] = await Promise.all([
      model('bus', abort.signal),
      compressed('./models/passenger.bin', abort.signal),
      compressed('./luxembourg.bin', abort.signal),
      compressed('./saloon.bin', abort.signal),
    ])
    const surfaces = names.map(
      (name) => new Asset(name, 'texture', { url: `./textures/${name}.webp` }, { srgb: false }),
    )
    await load(app, [vehicle, ...surfaces], abort.signal)
    await shrinkTiles(app, surfaces)
    if (!vehicle.resource) throw new Error('Fleet 317 is missing')
    const maps = {} as CityMaps
    for (const [i, name] of names.entries()) {
      const m = surfaces[i]?.resource
      if (!m) throw new Error(`Missing ${name}`)
      m.addressU = m.addressV = ADDRESS_REPEAT
      m.anisotropy = 8
      maps[name] = m
    }
    const root = new Entity('Luxembourg City')
    root.enabled = false
    app.root.addChild(root)
    const keep = new Set(app.root.children)
    function stage() {
      for (const child of [...app.root.children]) if (!keep.has(child)) child.reparent(root)
    }
    const next = () => {
      stage()
      return sceneStep(app, abort.signal, construction)
    }
    // Keep the first field frames free of long construction tasks. In
    // practice the clock is stopped, so finish the same batches immediately.
    const background = construction ? next : undefined
    const light = sunlight(app, camera, sky, maps, shared, detail, rear, volumes(app, street, seats))
    const city = new District(app, light, detail, rear)
    if (background) await background()
    const signs = new Lettering()
    if (background) await background()
    const bus = await fleet(app, vehicle.resource, light, detail, rear, background)
    await next()
    const signals = await streetscape(city, signs, background)
    await next()
    const rail = await railway(city, service, background)
    const occlusion = contacts(app, detail)
    if (background) await background()
    const passengers = await crowd(app, light, bus, service, occlusion, face, background)
    if (background) await background()
    const traffic = services(city, service, occlusion)
    await next()
    viaduct(city)
    cathedral(city)
    skyline(city)
    station(city, signs)
    await next()
    valleyFloor(city)
    await next()
    plant(city)
    await next()
    lamps(city)
    await next()
    const record = recordWalls(service)
    for (const [i, path] of streets.entries()) {
      await blocks(
        signs,
        path,
        i,
        next,
        (building) => {
          record(building)
          const { face, ground, h, main, detail, reflection, bakery } = building
          if (bakery) light.bakery.set([face.x, ground, face.z])
          city.reflect(reflection, face.x, ground, face.z, h)
          city.place(main, face.x, ground, face.z, h)
          city.place(detail, face.x, ground, face.z, h, true)
        },
        !!background,
      )
      await next()
      await city.flush(next, !!background)
      await next()
    }
    const wave = pennants(city, service)
    cathedralSquare(city, signs)
    gardens(city, signs)
    await next()
    quarters(city, signs)
    await infill(city, signs, background)
    await city.flush(next, !!background)
    const atlas = signs.finish(city)
    stage()
    const reflect = reflections(app, camera, root, bus, light, sky)
    const mirrors = app.scene.layers.getLayerById(rear)
    const sharedCasters = (root.findComponents('render') as RenderComponent[])
      .filter((r) => r.castShadows && r.layers.includes(detail) && r.layers.includes(rear))
      .flatMap((r) => r.meshInstances)
    const sun = light.sun.light?.light
    if (!sun) throw new Error('Missing city light')
    const layers = { rear, detail, sun, reflected: reflect.layer }
    let prepared = warm(app, root, hdr, layers, preheat)
    if (!preheat) {
      await prepared
      abort.signal.throwIfAborted()
      sun.shadowMap = null
    }
    const rewarm = async (target: boolean) => {
      if (target === hdr && (await prepared)) return
      hdr = target
      if (light.sun.light) light.sun.light.castShadows = true
      prepared = warm(app, root, hdr, layers)
      await prepared
      if (!root.enabled) sun.shadowMap = null
    }
    const view = viewpoints(app, camera)
    const portrait =
      import.meta.env.DEV && new URLSearchParams(location.search).has('baker')
        ? bakerShot(camera, bus.front)
        : undefined
    function update(
      run: BusView,
      mode: BusCamera,
      q: Quality,
      look: number,
      direction: Direction,
      pan = 0,
      tilt = 0,
      zoom = 1,
      idleSeconds = 0,
    ) {
      if (direction === 'replay' && mode === 'chase' && !look) {
        if (run.x > 225 && run.x < 301 && run.z < -236) mode = 'saloon'
        else if (run.x < 0 && run.z <= -17 && run.z > -78) mode = 'cab'
        else if (run.z > 405 && run.x > 548 && run.x < 582) mode = 'high'
      }
      const eye = bus.update(run, mode === 'cab' || mode === 'kerb', mode === 'saloon', idleSeconds)
      view(run, eye, mode, look, direction)
      const baker = passengers()
      if (direction === 'replay' && !look) portrait?.(run, baker)
      if (pan) camera.rotate(0, -pan, 0)
      if (tilt) camera.rotateLocal(tilt, 0, 0)
      if (camera.camera && zoom !== 1) camera.camera.fov = Math.min(105, camera.camera.fov / zoom)
      traffic()
      wave()
      occlusion.submit()
      const eyePos = camera.getPosition()
      city.update(eyePos.x, eyePos.z, q)
      // Re-enabling a stop or the bus adds its casters to both layers of the same sun.
      mirrors?.removeShadowCasters(sharedCasters)
      rail(mode === 'high')
      signals(run)
      light.update(run, q)
      reflect.update(mode, q)
      return mode
    }
    return {
      root,
      update,
      trace: bus.trace,
      sun: light.sun,
      atlas,
      get prepared() {
        return prepared
      },
      warm: rewarm,
    }
  } finally {
    app.off('destroy', cancel)
  }
}
