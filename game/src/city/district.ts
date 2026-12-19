import type { AppBase, Entity, StandardMaterial } from 'playcanvas'
import type { Quality } from '../world/light.ts'
import { Batch, draw, only, type Site } from '../world/mesh.ts'
import { masonry } from './masonry.ts'
import { visibleSites } from './sites.ts'
import type { CityLight } from './sun.ts'
import type { Section } from './visible.ts'

const detailRange = { high: 77, medium: 60, low: 44 }
const meshCoordinates = 136000

type Group = {
  entity: Entity
  x: number
  z: number
  range: number
  shadow: boolean
} & ({ radius: number } | { halfExtents: { x: number; z: number } })

export class District {
  readonly app: AppBase
  readonly light: CityLight
  readonly detail: number
  readonly rear: number
  readonly tiles = new Map<string, Batch>()
  readonly reflections = new Map<number, Batch>()
  readonly groups: Group[] = []
  readonly blocks: { part: Section; radius: number; close: boolean }[] = []
  constructor(app: AppBase, light: CityLight, detail: number, rear: number) {
    this.app = app
    this.light = light
    this.detail = detail
    this.rear = rear
  }
  add(
    name: string,
    b: Batch,
    mat: StandardMaterial,
    range = 850,
    cast = true,
    layer = this.detail,
    uv?: number[],
  ) {
    if (!b.indices.length) return
    const mesh = b.mesh(this.app, false, uv)
    const entity = draw(this.app, name, mesh, mat, cast)
    if (entity.render) entity.render.layers = layer === this.rear ? [this.detail, this.rear] : [layer]
    const { center, halfExtents } = mesh.aabb
    this.groups.push({
      entity,
      x: center.x,
      z: center.z,
      radius: Math.hypot(halfExtents.x, halfExtents.z),
      range,
      shadow: cast,
    })
    return entity
  }
  lot(x: number, z: number, near = false, incoming = 0) {
    const n = near ? 58 : 138
    const key = `${near ? 'Close' : 'Block'} ${Math.floor(x / n)} ${Math.floor(z / n)}`
    let tile = this.tiles.get(key)
    if (tile && incoming && tile.p.length + incoming > meshCoordinates) {
      // Keep each house intact. Normals and upload cannot yield halfway through one mesh.
      this.tiles.set(`${key} · ${this.tiles.size}`, tile)
      tile = undefined
    }
    if (!tile) {
      tile = new Batch()
      this.tiles.set(key, tile)
    }
    return tile
  }
  reflect(b: Batch, x: number, y: number, z: number, h: number) {
    const key = Math.floor(x / 230) * 100 + Math.floor(z / 230)
    let tile = this.reflections.get(key)
    if (!tile) {
      tile = new Batch()
      this.reflections.set(key, tile)
    }
    this.place(b, x, y, z, h, false, tile)
  }
  place(
    b: Batch,
    x: number,
    y: number,
    z: number,
    h: number,
    near = false,
    tile = this.lot(x, z, near, b.p.length),
  ) {
    const c = Math.cos(h),
      s = Math.sin(h)
    const base = tile.p.length / 3
    for (let i = 0; i < b.p.length; i += 3) {
      const u = b.p[i] ?? 0,
        v = b.p[i + 2] ?? 0
      tile.p.push(x + c * u - s * v, y + (b.p[i + 1] ?? 0), z + s * u + c * v)
    }
    for (const color of b.colors) tile.colors.push(color)
    for (const index of b.indices) tile.indices.push(base + index)
  }
  async flush(yieldFrame: () => Promise<void>, background = false) {
    let work = 0
    const tiles = Array.from(this.tiles).filter(([, b]) => b.indices.length)
    for (let start = 0; start < tiles.length; ) {
      let end = start,
        size = 0
      while (end < tiles.length && size < meshCoordinates * 8) size += tiles[end++]?.[1].p.length ?? 0
      const batch = masonry(this.app, this.light.masonry, this.detail, size / 3)
      // PlayCanvas sorts opaque draws of the same material by descending mesh id.
      for (let i = end - 1; i >= start; i--) {
        const tile = tiles[i]
        if (!tile) continue
        const [name, b] = tile
        if (background && work && work + b.p.length > meshCoordinates) {
          await yieldFrame()
          work = 0
        }
        const part = batch.add(b)
        const { halfExtents } = part.box
        this.blocks.push({
          part,
          radius: Math.hypot(halfExtents.x, halfExtents.z),
          close: name.startsWith('Close'),
        })
        work += b.p.length
        if (work > meshCoordinates) {
          work = 0
          await yieldFrame()
        }
      }
      batch.finish()
      start = end
    }
    this.tiles.clear()
    for (const [id, b] of this.reflections) {
      const e = this.add(`Reflected façades ${id}`, b, this.light.masonry, 173, false)
      if (e) only(e, this.rear)
    }
    this.reflections.clear()
  }
  instance(name: string, b: Batch, mat: StandardMaterial, sites: Site[], cast: boolean, layer: number) {
    const mesh = b.mesh(this.app)
    if (cast) visibleSites(this.app, `${name} · shadows`, mesh, mat, layer, sites, true)
    return visibleSites(this.app, name, mesh, mat, layer, sites)
  }
  update(x: number, z: number, quality: Quality) {
    for (const block of this.blocks) {
      const p = block.part.box.center
      const distance = Math.hypot(p.x - x, p.z - z) - block.radius
      block.part.enabled = distance < (block.close ? detailRange[quality] : 395)
      block.part.shadow = distance < (quality === 'low' ? 94 : 135)
    }
    for (const item of this.groups) {
      const at = item.entity.getPosition()
      const dx = item.x + at.x - x
      const dz = item.z + at.z - z
      const distance =
        'radius' in item
          ? Math.hypot(dx, dz) - item.radius
          : Math.hypot(
              Math.max(0, Math.abs(dx) - item.halfExtents.x),
              Math.max(0, Math.abs(dz) - item.halfExtents.z),
            )
      const show = distance < (item.range === detailRange.high ? detailRange[quality] : item.range)
      if (item.entity.enabled !== show) item.entity.enabled = show
      const r = item.entity.render
      const casts = distance < (quality === 'low' ? 94 : 135)
      if (show && item.shadow && r && r.castShadows !== casts) r.castShadows = casts
    }
  }
}

export function spire(
  b: Batch,
  col: number,
  x: number,
  y: number,
  z: number,
  rad: number,
  height: number,
  tip: number,
  sides = 8,
) {
  b.pole(col, [x, y, z], [x, y + height, z], rad, tip, sides)
}
