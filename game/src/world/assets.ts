import { ADDRESS_REPEAT, type Application, Asset, AssetListLoader, type Texture } from 'playcanvas'
import sky from '../../../prototypes/atmosphere/sunrise.webp?url'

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

async function model(name: string, signal: AbortSignal) {
  const url = `./models/${name}.glb`
  const response = await fetch(`${url}.gz`, { signal })
  if (!response.ok) throw new Error(`Missing model: ${name}`)
  let contents = await response.arrayBuffer()
  // Hosts configured to serve .gz with Content-Encoding have already decoded the payload.
  if (new DataView(contents).getUint16(0) === 0x1f8b) {
    const stream = new Blob([contents]).stream().pipeThrough(new DecompressionStream('gzip'))
    contents = await new Response(stream).arrayBuffer()
  }
  return new Asset(name, 'container', { url, contents })
}

export async function assets(app: Application) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  app.on('destroy', cancel)
  const panorama = new Asset('Dawn', 'texture', { url: sky })
  const surfaces = names.map(
    (name) => new Asset(name, 'texture', { url: `./textures/${name}.webp` }, { srgb: false }),
  )
  const images = new AssetListLoader([panorama, ...surfaces], app.assets)
  function load(loader: AssetListLoader) {
    return new Promise<void>((resolve, reject) => {
      loader.load((error: unknown) => (error ? reject(error) : resolve()))
    }).finally(() => loader.destroy())
  }
  try {
    const [combine, truck] = await Promise.all([
      model('combine', controller.signal),
      model('truck', controller.signal),
      load(images),
    ])
    controller.signal.throwIfAborted()
    await load(new AssetListLoader([combine, truck], app.assets))
    if (!combine.resource || !truck.resource || !panorama.resource) throw new Error('Missing harvest assets')
    const maps = {} as Maps
    for (const [index, name] of names.entries()) {
      const texture = surfaces[index]?.resource
      if (!texture) throw new Error(`Missing texture: ${name}`)
      texture.addressU = texture.addressV = ADDRESS_REPEAT
      texture.anisotropy = 8
      maps[name] = texture
    }
    return { combine: combine.resource, truck: truck.resource, sky: panorama.resource, maps }
  } finally {
    cancel()
    app.off('destroy', cancel)
  }
}
