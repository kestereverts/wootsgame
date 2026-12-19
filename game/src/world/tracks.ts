import { ADDRESS_CLAMP_TO_EDGE, type AppBase, FILTER_LINEAR, PIXELFORMAT_R8, Texture } from 'playcanvas'
import { fenceX, fenceZ, trailerX } from '../simulation/field.ts'
import type { View } from '../simulation/harvest.ts'
import type { Surfaces } from './light.ts'

const density = 12,
  columns = 2 * fenceX * density,
  rows = 2 * fenceZ * density
export const trackSampler = `
  var tracks: texture_2d<f32>;
  var tracksSampler: sampler;
  fn trackAt(p: vec2f) -> f32 {
    return textureSampleLevel(tracks, tracksSampler, p / vec2f(${2 * fenceX}.,${2 * fenceZ}.) + 0.5, 0.0).r;
  }
`

export function wheelMarks(app: AppBase, m: Surfaces) {
  const values = new Uint8Array(columns * rows)
  const map = new Texture(app.graphicsDevice, {
    name: 'Tyre imprints',
    width: columns,
    height: rows,
    levels: [values],
    format: PIXELFORMAT_R8,
    addressU: ADDRESS_CLAMP_TO_EDGE,
    addressV: ADDRESS_CLAMP_TO_EDGE,
    minFilter: FILTER_LINEAR,
    magFilter: FILTER_LINEAR,
    mipmaps: false,
  })
  for (const mat of [m.ground, m.meadow, m.sprigs, m.grain]) mat.setParameter('tracks', map)
  app.on('destroy', () => map.destroy())
  let dirty = true

  function stamp(x: number, z: number, heading: number, phase: number, halfWidth: number) {
    const c = Math.cos(heading),
      s = Math.sin(heading)
    const u = (x + fenceX) * density - 0.5,
      v = (z + fenceZ) * density - 0.5
    for (let i = -6; i <= 6; i++) {
      const side = i / density
      if (Math.abs(side) > halfWidth) continue
      const a = Math.round(u + side * density * c),
        b = Math.round(v + side * density * s)
      if (a < 0 || b < 0 || a >= columns || b >= rows) continue
      const edge = 1 - Math.max(0, Math.abs(side) - halfWidth + 0.1) * 9
      const groove = Math.cos(phase * 19 - Math.abs(side) * 13)
      const mark = Math.round(edge * (142 + 84 * groove))
      const index = b * columns + a
      if ((values[index] ?? 0) < mark) {
        values[index] = mark
        dirty = true
      }
    }
  }

  function trace(run: View) {
    if (run.phase !== 'driving') return
    if (run.truckSpeed > 0) {
      stamp(trailerX - 1.032, run.truckZ - 6.274, 0, run.truckZ / 0.516, 0.2)
      stamp(trailerX + 1.032, run.truckZ - 6.274, 0, run.truckZ / 0.516, 0.2)
    }
    if (run.speed === 0) return
    const c = Math.cos(run.heading),
      s = Math.sin(run.heading)
    for (const w of run.suspension.wheels) {
      stamp(
        run.x + c * w.side - s * w.back,
        run.z + s * w.side + c * w.back,
        run.heading - w.steer,
        w.angle,
        w.back === 0 ? 0.49 : 0.44,
      )
    }
  }

  function clear() {
    values.fill(0)
    dirty = true
  }
  function upload() {
    if (!dirty) return
    map.upload()
    dirty = false
  }
  return { trace, clear, upload }
}
