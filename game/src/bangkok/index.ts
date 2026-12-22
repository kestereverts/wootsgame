import {
  ADDRESS_REPEAT,
  type AppBase,
  Asset,
  type CameraFrame,
  type Entity,
  Layer,
  Texture,
} from 'playcanvas'
import type { BusCamera, Direction } from '../city/cameras.ts'
import { warm } from '../city/warm.ts'
import type { RideView } from '../simulation/bangkok.ts'
import { hz } from '../simulation/harvest.ts'
import { compressed, load, model, sceneStep, shrinkTiles } from '../world/assets.ts'
import type { CompilationBudget } from '../world/compilation.ts'
import { readHead } from '../world/faces.ts'
import type { Quality } from '../world/light.ts'
import { carriageway } from './asphalt.ts'
import { roofs } from './canopies.ts'
import { cockpit } from './cockpit.ts'
import { kernels } from './compute.ts'
import { director, ducatij, replayAngle } from './ducatij.ts'
import { nightEffects } from './effects.ts'
import { interchanges, viaducts } from './expressway.ts'
import { Streetscape } from './geometry.ts'
import { lightsInRain } from './lamps.ts'
import { backdrop, lights } from './light.ts'
import { nightMarket } from './market.ts'
import { cityPaint } from './materials.ts'
import { rain } from './rain.ts'
import { reflections } from './reflections.ts'
import { river } from './river.ts'
import { scattering } from './scattering.ts'
import { shophouses, wires } from './shophouses.ts'
import { printAtlas } from './signs.ts'
import { streets } from './street.ts'
import { streetKit } from './street-kit.ts'
import { billboards, towers } from './towers.ts'
import { traffic, vehicleTypes } from './traffic.ts'
import { railCrossings, skytrains } from './trains.ts'
import { visor } from './visor.ts'

function texture(asset: Asset) {
  const map = asset.resource
  if (!(map instanceof Texture)) throw new Error(`Missing ${asset.name}`)
  map.addressU = map.addressV = ADDRESS_REPEAT
  map.anisotropy = 4
  return map
}

export async function buildBangkok(
  app: AppBase,
  camera: Entity,
  root: Entity,
  detail: number,
  rear: number,
  preheat: CompilationBudget | undefined,
  quality: Quality,
  frame: CameraFrame | null,
) {
  const controller = new AbortController()
  const foreground = !preheat || preheat.foreground
  const cancel = () => controller.abort()
  app.on('destroy', cancel)
  const next = () => sceneStep(app, controller.signal, preheat)
  try {
    function image(name: string) {
      return new Asset(`Bangkok · ${name}`, 'texture', { url: `./textures/${name}.webp` }, { srgb: false })
    }
    const sky = image('bangkok-sky'),
      flats = image('bangkok-flats'),
      posters = image('bangkok-posters'),
      shops = image('bangkok-shops')
    const normal = image('asphalt-normal'),
      asphalt = image('asphalt'),
      fracture = image('bangkok-fracture'),
      aggregate = image('bangkok-aggregate'),
      aggregateNormal = image('bangkok-aggregate-normal'),
      height = image('bangkok-aggregate-height'),
      cement = image('bangkok-concrete'),
      cementNormal = image('bangkok-concrete-normal'),
      plaster = image('bangkok-plaster'),
      leatherNormal = image('bangkok-leather-normal'),
      leatherRoughness = image('bangkok-leather-roughness')
    const paint = new Asset('Crossing paint', 'texture', { url: './textures/bangkok-crossing.webp' })
    const [vehicle, fleet, heads, signals, parts] = await Promise.all([
      model('ducatij', controller.signal),
      Promise.all(vehicleTypes.map((type) => model(`bangkok-${type}`, controller.signal))),
      compressed('./models/passenger.bin', controller.signal),
      model('bangkok-crossing', controller.signal),
      compressed('./models/bangkok-street.bin', controller.signal),
      load(
        app,
        [
          sky,
          shops,
          flats,
          posters,
          normal,
          asphalt,
          fracture,
          aggregate,
          aggregateNormal,
          height,
          cement,
          cementNormal,
          plaster,
          leatherNormal,
          leatherRoughness,
          paint,
        ],
        controller.signal,
      ),
    ])
    const kit = streetKit(parts)
    const head = readHead(heads)
    await shrinkTiles(app, [
      normal,
      asphalt,
      fracture,
      aggregate,
      aggregateNormal,
      height,
      cement,
      cementNormal,
      plaster,
      leatherNormal,
      leatherRoughness,
    ])
    await load(app, [vehicle, ...fleet, signals], controller.signal)
    if (!vehicle.resource) throw new Error('Ducatij unavailable')
    await next()
    const street = reflections(app, root)
    const atlas = await printAtlas(app, next)
    const kernel = kernels(app, controller.signal, preheat)
    const light = await lights(
      app,
      root,
      kernel,
      {
        sky: texture(sky),
        flats: texture(flats),
        posters: texture(posters),
        shops: texture(shops),
        normal: texture(normal),
        asphalt: texture(asphalt),
        fracture: texture(fracture),
        aggregate: texture(aggregate),
        aggregateNormal: texture(aggregateNormal),
        height: texture(height),
        cement: texture(cement),
        cementNormal: texture(cementNormal),
        plaster: texture(plaster),
        leatherNormal: texture(leatherNormal),
        leatherRoughness: texture(leatherRoughness),
        signs: atlas.texture,
      },
      street,
      quality === 'low',
    )
    await next()
    const reflected = new Layer({ name: 'Reflected traffic' })
    app.scene.layers.insert(reflected, 1)
    const rider = await ducatij(light, root, vehicle.resource, detail, reflected.id, next)
    await next()
    const water = await rain(light, root, detail, camera, kernel)
    await next()
    const air = scattering(root, light.beam.node)
    const halos = lightsInRain(light, root, detail, camera, rider)
    const view = director(light, camera)
    const lens = visor(app, frame, rider.visorOffset)
    const road = carriageway(light, root, camera, detail, water.wiped, water.waves, reflected.id)
    const city = new Streetscape(app, root, cityPaint(light), detail, reflected.id)
    backdrop(light, root)
    await next()
    streets(city, light.beam.layer, cityPaint(light, true), kit)
    await next()
    wires(city, kit)
    await next()
    const vehicles = await traffic(light, root, rear, fleet, camera, detail, reflected.id, next)
    await next()
    const trains = railCrossings(city, light, head, signals, cityPaint(light, false, texture(paint)))
    const metro = skytrains(city)
    await viaducts(city, next)
    await next()
    interchanges(city)
    await next()
    roofs(city)
    await next()
    const ferris = river(city)
    await next()
    await shophouses(city, light.shops, next, kit)
    await towers(city, next)
    billboards(city)
    await next()
    const steam = await nightMarket(city, light.shops, next)
    await next()
    const instruments = cockpit(light, city, rider.body, detail, rear)
    street.collect()
    light.beam.fit(root, rider.body)
    function prepare(q: Quality, budget?: CompilationBudget) {
      light.setLow(q === 'low')
      return warm(
        app,
        root,
        !!frame && q !== 'low',
        { ...light.beam, detail, rear, effects: () => nightEffects(app, q) },
        budget,
      )
    }
    let warmed: Quality | undefined = quality
    const lost = app.graphicsDevice.on('devicelost', () => {
      warmed = undefined
    })
    app.on('destroy', () => lost.off())
    let prepared = prepare(quality, preheat)
    if (foreground) {
      await prepared
      controller.signal.throwIfAborted()
    }
    let idle = 0
    let nearCrossing = false
    function update(
      run: RideView,
      mode: BusCamera,
      q: Quality,
      look: number,
      direction: Direction,
      pan = 0,
      tilt = 0,
      zoom = 1,
      elapsed = 0,
    ) {
      if (direction === 'replay' && mode === 'chase' && !look) mode = replayAngle(run.s)
      const seconds = run.ticks / hz
      if (run.ticks === 0) idle += elapsed
      if (direction === 'replay' || run.ticks > 0) idle = 0
      const time = seconds + idle
      const helmet = mode === 'cab'
      const low = q === 'low'
      light.update(run, time, low)
      lens(run, helmet, time)
      const eye = rider.update(run, helmet, time)
      light.beam.update()
      instruments(run, helmet)
      view(run, eye, mode, look, direction, pan, tilt, zoom)
      city.update(run.s)
      nearCrossing = street.update(run.s, light.track, !low)
      vehicles(run, helmet, low)
      trains(run)
      metro(run.s, seconds)
      ferris(seconds)
      const scale = frame?.enabled ? frame.rendering.renderTargetScale : 1
      water.update(run, q, mode, time, scale)
      halos(run, time)
      air(run, q)
      steam(time, run.s > 7000 ? (low ? 0.22 : 0.29) : 0)
      road(run.s, q, scale)
      return mode
    }
    return {
      root,
      get prepared() {
        return prepared
      },
      async warm(q: Quality, budget?: CompilationBudget) {
        if (warmed !== q || !(await prepared)) {
          warmed = q
          prepared = prepared.then(() => prepare(q, budget))
        }
        return prepared
      },
      update,
      trace: water.trace,
      atlas,
      get nearCrossing() {
        return nearCrossing
      },
    }
  } finally {
    app.off('destroy', cancel)
  }
}
