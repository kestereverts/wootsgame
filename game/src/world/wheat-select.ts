import type { AppBase, Camera, CameraComponent, Mesh } from 'playcanvas'
import { DataBuffer, wholeRows } from '../data-buffer.ts'
import { cells, columns, length, rows, width } from '../simulation/field.ts'
import type { cameras } from './cameras.ts'
import type { Surfaces } from './light.ts'
import { draw, only } from './mesh.ts'
import { blendingBit, patch, quarterBit, ranges, sheafBit } from './wheat-visibility.ts'

const across = columns / 4,
  along = rows / 4
const patches = across * along
const full = 0xffff
const lists = 4

const elevation = (site: number) => (site & 4095) / 1024 - 2
const seedOf = (site: number) => (site >>> 20) / 4096
const bitIndex = (bits: number) => 31 - Math.clz32(bits & -bits)

/** The 4 × 4 cell masks the compute version reads from the crop texture. */
export class PatchMasks {
  readonly standing = new Uint16Array(patches).fill(full)
  readonly stubble = new Uint16Array(patches)
  version = 0
  private readonly seen = new Uint32Array(cells / 4)
  private words: Readonly<Uint32Array> = new Uint32Array(0)
  private source: Readonly<Uint8Array> | undefined

  update(mask: Readonly<Uint8Array>) {
    if (mask !== this.source) {
      this.source = mask
      this.words = new Uint32Array(mask.buffer, mask.byteOffset, cells / 4)
    }
    const { words, seen } = this
    let changed = false
    // One word holds the four cells of a patch row. Most frames change a few patches at the header.
    for (let j = 0; j < along; j++) {
      for (let i = 0; i < across; i++) {
        const at = j * 4 * across + i
        if (
          words[at] === seen[at] &&
          words[at + across] === seen[at + across] &&
          words[at + 2 * across] === seen[at + 2 * across] &&
          words[at + 3 * across] === seen[at + 3 * across]
        )
          continue
        changed = true
        let standing = 0,
          stubble = 0
        for (let k = 0; k < 4; k++) {
          seen[at + k * across] = words[at + k * across] ?? 0
          for (let l = 0; l < 4; l++) {
            const value = mask[4 * (at + k * across) + l]
            if (value === 0) standing |= 1 << (4 * k + l)
            else if (value === 255) stubble |= 1 << (4 * k + l)
          }
        }
        this.standing[j * across + i] = standing
        this.stubble[j * across + i] = stubble
      }
    }
    if (changed) this.version++
  }
}

/** The CPU counterpart of the Visible wheat shader. Fills the same four lists, unpacked. */
export class WheatLists {
  readonly counts = new Uint32Array(lists)
  readonly ids: readonly [Uint32Array, Uint32Array, Uint32Array, Uint32Array]
  private readonly sites: Uint32Array
  private readonly masks: PatchMasks

  constructor(sites: Uint32Array, masks: PatchMasks) {
    this.sites = sites
    this.masks = masks
    this.ids = [
      new Uint32Array(cells),
      new Uint32Array(cells),
      new Uint32Array(cells),
      new Uint32Array(cells + patches),
    ]
  }

  private push(list: 0 | 1 | 2 | 3, first: number, bits: number, flags: number) {
    const ids = this.ids[list]
    let n = this.counts[list] ?? 0
    for (; bits; bits &= bits - 1) {
      const index = bitIndex(bits)
      ids[n++] = (first + (index & 3) + (index >> 2) * columns) | flags
    }
    this.counts[list] = n
  }

  select(planes: ArrayLike<number>, x: number, y: number, z: number, range: ArrayLike<number>) {
    const { sites, counts, ids } = this
    const { standing, stubble } = this.masks
    counts.fill(0)
    const near = range[0] ?? 0,
      stems = range[1] ?? 0,
      straw = range[2] ?? 0
    for (let j = 0; j < along; j++) {
      const pz = (j + 0.5) * patch - length / 2
      scan: for (let i = 0; i < across; i++) {
        const at = j * across + i
        const upright = standing[at] ?? 0,
          cut = stubble[at] ?? 0
        if (!upright && !cut) continue
        const px = (i + 0.5) * patch - width / 2
        const first = 4 * (j * columns + i)
        const centre = first + 2 * columns + 2
        const py = elevation(sites[centre] ?? 0) + 0.65
        for (let p = 0; p < 24; p += 4) {
          const a = planes[p] ?? 0,
            b = planes[p + 1] ?? 0,
            c = planes[p + 2] ?? 0
          const reach = 1.38 * (Math.abs(a) + Math.abs(c)) + 1.04 * Math.abs(b)
          if (a * px + b * py + c * pz + (planes[p + 3] ?? 0) < -reach) continue scan
        }
        const distance = Math.hypot(px - x, py - y, pz - z)
        if (distance < stems) {
          let close = distance < 0.8 * near ? upright : 0
          if (distance >= 0.8 * near && distance < near) {
            for (let bits = upright; bits; bits &= bits - 1) {
              const index = bitIndex(bits)
              const seed = seedOf(sites[first + (index & 3) + (index >> 2) * columns] ?? 0)
              if (distance < near * (0.8 + 0.2 * ((seed * 23) % 1))) close |= 1 << index
            }
          }
          this.push(0, first, close, 0)
          this.push(1, first, upright ^ close, 0)
        }
        if (distance < straw) {
          const bundled = cut === full && distance > near - 4.1
          if (!bundled || distance < near) this.push(3, first, cut, bundled ? blendingBit : 0)
          if (bundled) {
            const n = counts[3] ?? 0
            ids[3][n] = centre | sheafBit
            counts[3] = n + 1
          }
        }
        if (upright === full) {
          const n = counts[2] ?? 0
          ids[2][n] = centre | sheafBit
          counts[2] = n + 1
        } else {
          const pairs = upright & (upright >>> 1)
          const squares = pairs & (pairs >>> 4) & 0x0505
          this.push(2, first, upright ^ (squares * 0x33), 0)
          this.push(2, first + columns + 1, squares, quarterBit | sheafBit)
        }
      }
    }
  }
}

export function selectWheat(
  app: AppBase,
  light: Surfaces,
  layer: number,
  rear: number,
  views: ReturnType<typeof cameras>,
  meshes: readonly [Mesh, Mesh, Mesh, Mesh],
  maxDetail: number,
  land: Uint32Array,
) {
  const device = app.graphicsDevice
  const sites = new Uint32Array(wholeRows(cells))
  sites.set(land)
  const roots = new DataBuffer(device, 'Wheat sites', 'array<u32>', sites)
  roots.write()
  const masks = new PatchMasks()
  const selection = new WheatLists(land, masks)
  const playerRange = new Float32Array(4)
  ranges(playerRange, maxDetail)
  const rearRange = new Float32Array([0, 0, 9, 0])
  for (const material of [light.grain, light.cards]) material.setParameter('wheatSites', roots.resource)

  function bind(camera: CameraComponent, reflected: boolean) {
    const range = reflected ? rearRange : playerRange
    const names = reflected
      ? ['', '', 'Reflected wheat', 'Reflected stubble']
      : ['Wheat ears', 'Wheat stalks', 'Wheat canopy', 'Stubble']
    const packed = new Uint32Array(wholeRows(reflected ? cells : 2 * cells))
    // Alternate two textures, so an upload never waits for the frame still drawing from the other.
    const buffers = [0, 1].map(
      (i) => new DataBuffer(device, `${camera.entity.name} wheat ${i}`, 'array<u32>', packed),
    )
    const matches = (view: Camera) => view === camera.camera
    const draws = meshes.map((mesh, kind) => {
      const name = names[kind]
      if (!name) return undefined
      const entity = draw(app, name, mesh, kind === 2 ? light.cards : light.grain, false)
      only(entity, reflected ? rear : layer)
      const instance = entity.render?.meshInstances[0]
      if (!instance) throw new Error('Missing wheat mesh')
      instance.setInstancing(true, true)
      instance.instancingCount = 1
      instance.isVisibleFunc = matches
      instance.setParameter('wheatRange', range)
      instance.setParameter('wheatBase', 0)
      return instance
    })
    const active = draws[2]?.node
    const last = new Float32Array(28)
    let frame = 0,
      version = -1
    function changed(planes: ArrayLike<number>, x: number, y: number, z: number) {
      let moved = version !== masks.version
      version = masks.version
      for (let i = 0; i < 28; i++) {
        const value = Math.fround((i < 24 ? planes[i] : [x, y, z, range[0]][i - 24]) ?? 0)
        if (last[i] === value) continue
        last[i] = value
        moved = true
      }
      return moved
    }
    const cull = app.scene.on('postcull', (view: CameraComponent | null) => {
      if (view !== camera || !active?.enabled) return
      const { x, y, z } = camera.entity.getPosition()
      const planes = camera.frustum.planeData
      if (!changed(planes, x, y, z)) return
      selection.select(planes, x, y, z, range)
      frame ^= 1
      const buffer = buffers[frame]
      if (!buffer) return
      let used = 0
      for (let kind = 0; kind < lists; kind++) {
        const instance = draws[kind]
        const ids = selection.ids[kind]
        if (!instance || !ids) continue
        const count = Math.min(selection.counts[kind] ?? 0, packed.length - used)
        packed.set(ids.subarray(0, count), used)
        instance.setParameter('wheatIds', buffer.texture)
        instance.setParameter('wheatBase', used)
        instance.instancingCount = count
        used += count
      }
      buffer.write(used)
    })
    const restored = device.on('devicerestored', () => {
      version = -1
    })
    app.on('destroy', () => {
      cull.off()
      restored.off()
      for (const buffer of buffers) buffer.destroy()
    })
  }
  bind(views.player, false)
  for (const camera of views.mirrors) bind(camera, true)
  const restored = device.on('devicerestored', () => roots.write())
  app.on('destroy', () => {
    restored.off()
    roots.destroy()
  })
  return (detail: number, mask: Readonly<Uint8Array>) => {
    ranges(playerRange, detail)
    masks.update(mask)
  }
}
