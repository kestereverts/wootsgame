import { ADDRESS_REPEAT, type Application, Asset, AssetListLoader, Entity, type Texture } from 'playcanvas'
import type { BusView } from '../simulation/bus.ts'
import { streets } from '../simulation/streets.ts'
import { compressed, load, model } from '../world/assets.ts'
import type { Quality, Surfaces } from '../world/light.ts'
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
import { lamps, plant, valleyFloor } from './valley.ts'
import { warm } from './warm.ts'

const names = ['asphalt', 'asphalt-normal', 'limestone', 'limestone-normal'] as const
export type CityMaps = Record<(typeof names)[number], Texture>
export async function buildCity(
  app: Application,
  camera: Entity,
  detail: number,
  rear: number,
  sky: Texture,
  shared: Surfaces,
  service: BusView,
  preheat: boolean,
  hdr: boolean,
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
    await load(new AssetListLoader([vehicle, ...surfaces], app.assets))
    abort.signal.throwIfAborted()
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
    const light = sunlight(app, camera, sky, maps, shared, detail, rear, volumes(app, street, seats))
    const city = new District(app, light, detail, rear)
    const signs = new Lettering()
    const bus = fleet(app, vehicle.resource, light, detail, rear)
    stage()
    const next = async () => {
      stage()
      await new Promise<void>((resolve) => {
        if (preheat) requestAnimationFrame(() => resolve())
        else setTimeout(resolve, 0)
      })
      abort.signal.throwIfAborted()
    }
    await next()
    const signals = streetscape(city, signs)
    await next()
    const rail = railway(city, signs, service)
    const occlusion = contacts(app, detail)
    const passengers = crowd(app, light, bus, service, occlusion, face)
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
    for (const [i, path] of streets.entries()) {
      await blocks(signs, path, i, next, ({ face, ground, h, main, detail, reflection, bakery }) => {
        if (bakery) light.bakery.set([face.x, ground, face.z])
        city.reflect(reflection, face.x, ground, face.z, h)
        city.place(main, face.x, ground, face.z, h)
        city.place(detail, face.x, ground, face.z, h, true)
      })
      await next()
      await city.flush(next)
      await next()
    }
    const wave = pennants(city, service)
    cathedralSquare(city, signs)
    gardens(city, signs)
    await next()
    quarters(city, signs)
    await city.flush(next)
    const atlas = signs.finish(city)
    stage()
    const reflect = reflections(app, camera, root, bus, light, sky)
    warm(app, root, hdr, { rear })
    const view = viewpoints(app, camera)
    function update(
      run: BusView,
      mode: BusCamera,
      q: Quality,
      look: number,
      direction: Direction,
      pan = 0,
      tilt = 0,
      zoom = 1,
    ) {
      if (direction === 'replay' && mode === 'chase' && !look) {
        if (run.x > 225 && run.x < 301 && run.z < -236) mode = 'saloon'
        else if (run.x < 0 && run.z <= -17 && run.z > -78) mode = 'cab'
        else if (run.z > 405 && run.x > 548 && run.x < 582) mode = 'high'
      }
      const eye = bus.update(run, mode === 'cab' || mode === 'kerb', mode === 'saloon')
      view(run, eye, mode, look, direction)
      if (pan) camera.rotate(0, -pan, 0)
      if (tilt) camera.rotateLocal(tilt, 0, 0)
      if (camera.camera && zoom !== 1) camera.camera.fov = Math.min(105, camera.camera.fov / zoom)
      passengers()
      traffic()
      wave()
      occlusion.submit()
      const eyePos = camera.getPosition()
      city.update(eyePos.x, eyePos.z, q)
      rail(mode === 'high')
      signals(run)
      light.update(run, q)
      reflect(mode, q)
      return mode
    }
    return { root, update, sun: light.sun, atlas }
  } finally {
    app.off('destroy', cancel)
  }
}
