// On the Gutland dev page, run (await import('/tests/wheat-sample.ts')).sampleWheat()
// A fixture can also supply its simulation mask and the columns of intentionally missed rows.
// Copy the finished frame's commands and IDs here only. No readback feeds a game draw.
import { AppBase, Entity, type Frustum, StorageBuffer, Texture, Vec3 } from 'playcanvas'
import { cells, columns, density, length, rows, width } from '../src/simulation/field.ts'
import { fieldHeight } from '../src/simulation/relief.ts'
import { blendingBit, quarterBit, sheafBit } from '../src/world/wheat-visibility.ts'

type Draw = { name: string; slot: number; base: number; indices: number }
type Frame = { name: string; frustum: Frustum; eye: Vec3; draws: Draw[]; reach: Float32Array }

export async function sampleWheat(
  app = AppBase.getApplication(),
  expected?: Readonly<Uint8Array>,
  missed: number[] = [],
) {
  if (!app) throw new Error('Open the field first')
  function data(name: string, key: string) {
    const node = app?.root.findByName(name)
    const parameter = node instanceof Entity && node.render?.meshInstances[0]?.material?.getParameter(key)
    if (!parameter || !('data' in parameter)) throw new Error(`Missing ${name} ${key}`)
    return parameter.data
  }
  const crop = data('Sage hills', 'cropMap')
  const ids = data('Wheat canopy', 'wheatIds')
  const source: unknown = crop instanceof Texture && crop.getSource()
  if (!(source instanceof Uint8Array) || source.length !== cells || !(ids instanceof StorageBuffer))
    throw new Error('Missing wheat inputs')
  const mask = source.slice()
  if (expected && mask.some((value, i) => value !== expected[i])) throw new Error('Stale harvest mask')

  const frames: Frame[] = []
  app.once('postrender', () => {
    for (const name of ['Player', 'Left mirror', 'Right mirror']) {
      const entity = app.root.findByName(name)
      if (!(entity instanceof Entity) || !entity.enabled || !entity.camera) continue
      const camera = entity.camera
      const layer = app.scene.layers.getLayerByName(name === 'Player' ? 'Main camera details' : 'Rear views')
      const draws: Draw[] = []
      const reach = new Float32Array(4)
      for (const instance of layer?.getCulledInstances(camera.camera).opaque ?? []) {
        const base = instance.getParameter('wheatBase')
        if (!base || !('data' in base) || typeof base.data !== 'number') continue
        const range = instance.getParameter('wheatRange')
        if (range && 'data' in range && range.data instanceof Float32Array) reach.set(range.data)
        draws.push({
          name: instance.node.name,
          slot: instance.getDrawCommands(camera.camera)?.slotIndex ?? -1,
          base: base.data,
          indices: instance.getIndirectMetaData()[0] ?? 0,
        })
      }
      frames.push({ name, frustum: camera.frustum.clone(), eye: entity.getPosition().clone(), draws, reach })
    }
  })
  app.render()
  const commands = app.graphicsDevice.indirectDrawBuffer
  if (!commands || !frames.length) throw new Error('Missing indirect frame')
  const args = new Uint32Array(commands.byteSize / 4)
  const words = new Uint32Array(ids.byteSize / 4)
  await Promise.all([commands.read(0, commands.byteSize, args, true), ids.read(0, ids.byteSize, words, true)])
  const slots = new Set<number>()
  return frames.map(({ name, frustum, eye, draws, reach }) => {
    if (draws.length !== (name === 'Player' ? 4 : 2)) throw new Error(`Wrong crop draws for ${name}`)
    const selected = new Uint8Array(cells)
    let triangles = 0
    for (const draw of draws) {
      const { slot, indices, base } = draw
      const offset = slot * 5
      const count = args[offset + 1] ?? 0
      if (
        slots.has(slot) ||
        args[offset] !== indices ||
        args[offset + 2] ||
        args[offset + 3] ||
        args[offset + 4] ||
        base + count > words.length
      )
        throw new Error(`Invalid command for ${name} ${draw.name}`)
      slots.add(slot)
      triangles += (indices / 3) * count
      const cut = /stubble/i.test(draw.name)
      const canopy = /canopy|reflected wheat/i.test(draw.name)
      for (const word of words.subarray(base, base + count)) {
        const id = word & (sheafBit - 1)
        const size = word & quarterBit ? 2 : word & sheafBit ? 4 : 1
        const first = id - Math.floor(size / 2) * (columns + 1)
        const flag = cut ? (word & blendingBit ? 8 : 4) : canopy ? 2 : 1
        for (let j = 0; j < size; j++)
          for (let i = 0; i < size; i++) {
            const index = first + i + columns * j
            const flags = selected[index] ?? 0
            if (flags & flag || mask[index] !== (cut ? 255 : 0))
              throw new Error(`Duplicate or wrong ${draw.name} at ${index}`)
            selected[index] = flags | flag
          }
      }
    }

    const point = new Vec3()
    let probes = 0,
      strips = 0
    function probe(i: number, j: number, strip = false) {
      const x = (i + 0.5) / density - width / 2
      const z = (j + 0.5) / density - length / 2
      point.set(x, fieldHeight(x, z) + 0.65, z)
      if (!frustum.containsPoint(point)) return
      const id = j * columns + i
      const visible = selected[id] ?? 0
      const distance = eye.distance(point) + 0.6
      if (mask[id] === 0) {
        if (!(visible & 2) || (distance < (reach[1] ?? 0) && !(visible & 1)))
          throw new Error(`Lost wheat in ${name} at ${id}`)
        if (strip) strips++
      }
      if (mask[id] === 255 && distance < (reach[2] ?? 0) && !(visible & 4))
        throw new Error(`Lost stubble in ${name} at ${id}`)
      probes++
    }
    for (let j = 13; j < rows; j += 47) for (let i = 3; i < columns; i += 23) probe(i, j)
    for (const i of missed)
      for (let j = 7; j < rows; j += 17)
        if (mask[j * columns + i - 1] === 255 && mask[j * columns + i + 1] === 255) probe(i, j, true)
    return { name, triangles, probes, strips }
  })
}
