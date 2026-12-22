import {
  ADDRESS_CLAMP_TO_EDGE,
  ADDRESS_REPEAT,
  type AppBase,
  Asset,
  AssetListLoader,
  FILTER_LINEAR,
  PIXELFORMAT_R8,
  PIXELFORMAT_RGBA8,
  type PIXELFORMAT_SRGBA8,
  Texture,
} from 'playcanvas'
import sky from '../../../prototypes/atmosphere/sunrise.webp?url'
import { limitedMemory } from '../compatibility.ts'
import type { CompilationBudget } from './compilation.ts'

const names = [
  'timber',
  'timber-normal',
  'bark',
  'bark-normal',
  'grass',
  'grass-normal',
  'earth',
  'earth-normal',
  'straw',
] as const
export type Maps = Record<(typeof names)[number], Texture>

export function sceneAtlas(
  app: AppBase,
  name: string,
  canvas: HTMLCanvasElement,
  format: typeof PIXELFORMAT_RGBA8 | typeof PIXELFORMAT_SRGBA8,
  anisotropy: number,
) {
  // Keep the material binding while the scene is hidden. A 1×1 texture would
  // disable mipmaps when PlayCanvas recalculates the number of levels on resize.
  const texture = new Texture(app.graphicsDevice, {
    name,
    width: 2,
    height: 2,
    format,
    anisotropy,
    mipmaps: true,
  })
  app.on('destroy', () => texture.destroy())
  return {
    texture,
    show() {
      // Recreate the backing texture before the upload so cached WebGPU bind
      // groups cannot retain the 2 × 2 view across a same-frame handover.
      texture.resize(canvas.width, canvas.height)
      texture.setSource(canvas)
    },
    hide: () => texture.resize(2, 2),
  }
}
export type SceneAtlas = ReturnType<typeof sceneAtlas>

export async function compressed(url: string, signal: AbortSignal) {
  const response = await fetch(`${url}.gz`, { signal })
  if (!response.ok) throw new Error(`Missing asset: ${url}`)
  let contents = await response.arrayBuffer()
  // Hosts configured to serve .gz with Content-Encoding have already decoded the payload.
  if (new DataView(contents).getUint16(0) === 0x1f8b) {
    const stream = new Blob([contents]).stream().pipeThrough(new DecompressionStream('gzip'))
    contents = await new Response(stream).arrayBuffer()
  }
  return contents
}
export async function model(name: string, signal: AbortSignal) {
  const url = `./models/${name}.glb`
  const contents = await compressed(url, signal)
  return new Asset(name, 'container', { url, contents })
}

export async function graphicsReady(app: AppBase, signal: AbortSignal) {
  signal.throwIfAborted()
  const device = app.graphicsDevice
  while (device.contextLost) {
    await new Promise<void>((resolve, reject) => {
      const restored = device.once('devicerestored', () => {
        signal.removeEventListener('abort', cancel)
        resolve()
      })
      function cancel() {
        restored.off()
        reject(signal.reason)
      }
      signal.addEventListener('abort', cancel, { once: true })
    })
    signal.throwIfAborted()
  }
}

export async function sceneStep(app: AppBase, signal: AbortSignal, preheat: CompilationBudget | undefined) {
  if (preheat?.continueLoading()) return graphicsReady(app, signal)
  await new Promise<void>((resolve) => {
    if (preheat && !preheat.replayWaiting && !preheat.foreground) requestAnimationFrame(() => resolve())
    else setTimeout(resolve, 0)
  })
  await graphicsReady(app, signal)
}

/** Phones sample repeating materials at half size. Pictures and lettering keep their resolution. */
export async function shrinkTiles(app: AppBase, assets: Asset[]) {
  if (!limitedMemory(app.graphicsDevice)) return
  await Promise.all(
    assets.map(async ({ resource }) => {
      if (!(resource instanceof Texture)) return
      const source: unknown = resource.getSource()
      if (!(source instanceof ImageBitmap)) return
      const width = source.width >> 1,
        height = source.height >> 1
      const half = await createImageBitmap(source, {
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: 'high',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      })
      resource.resize(width, height)
      resource.setSource(half)
      source.close()
    }),
  )
}
export async function load(app: AppBase, assets: Asset[], signal: AbortSignal) {
  await graphicsReady(app, signal)
  const loader = new AssetListLoader(assets, app.assets)
  // The list callback only carries a generic failure. Capture the underlying registry
  // error for this batch without picking up a concurrent practice load.
  const details = new Map<Asset, string>()
  const errors = app.assets.on('error', (error: unknown, asset: Asset) => {
    if (assets.includes(asset)) details.set(asset, String(error))
  })
  // Completion detaches this list's handlers. In PlayCanvas 2.24.4 destroy() also
  // detaches the handlers of other lists still loading from the same registry.
  try {
    await new Promise<void>((resolve, reject) => {
      const cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
      loader.load((error: unknown, failed: Asset[] = []) => {
        signal.removeEventListener('abort', cancel)
        if (!error) return resolve()
        const files = failed.map(
          (asset) => `${asset.getFileUrl() ?? asset.name}: ${details.get(asset) ?? error}`,
        )
        reject(new Error(files.join('\n') || String(error)))
      })
    })
  } finally {
    errors.off()
  }
  await graphicsReady(app, signal)
}

export async function assets(app: AppBase) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  app.on('destroy', cancel)
  const panorama = new Asset('Dawn', 'texture', { url: sky }, { srgb: false })
  const surfaces = names.map(
    (name) => new Asset(name, 'texture', { url: `./textures/${name}.webp` }, { srgb: false }),
  )
  try {
    const [combine, truck, bake] = await Promise.all([
      model('combine', controller.signal),
      model('truck', controller.signal),
      compressed('./valley.bin', controller.signal),
      load(app, [panorama, ...surfaces], controller.signal),
    ])
    await shrinkTiles(app, surfaces)
    await load(app, [combine, truck], controller.signal)
    if (!combine.resource || !truck.resource || !panorama.resource) throw new Error('Missing harvest assets')
    const maps = {} as Maps
    for (const [index, name] of names.entries()) {
      const texture = surfaces[index]?.resource
      if (!texture) throw new Error(`Missing texture: ${name}`)
      texture.addressU = texture.addressV = ADDRESS_REPEAT
      texture.anisotropy = 8
      maps[name] = texture
    }
    if (bake.byteLength !== 512 * 64 * 4 + 256 * 256) throw new Error('Bad horizon light data')
    const horizon = new Texture(app.graphicsDevice, {
      name: 'Reflected horizon',
      width: 512,
      height: 64,
      format: PIXELFORMAT_RGBA8,
      levels: [new Uint8Array(bake, 0, 512 * 64 * 4)],
      mipmaps: true,
      addressV: ADDRESS_CLAMP_TO_EDGE,
    })
    const clouds = new Texture(app.graphicsDevice, {
      name: 'Cloud openings',
      width: 256,
      height: 256,
      format: PIXELFORMAT_R8,
      levels: [new Uint8Array(bake, 512 * 64 * 4)],
      mipmaps: false,
      minFilter: FILTER_LINEAR,
    })
    app.on('destroy', () => {
      clouds.destroy()
      horizon.destroy()
    })
    return { clouds, horizon, combine: combine.resource, truck: truck.resource, sky: panorama.resource, maps }
  } finally {
    cancel()
    app.off('destroy', cancel)
  }
}
