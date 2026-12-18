// The Bangkok emitter buffer worked out by hand from the WGSL layout rules, independently of
// TypeGPU, and a rig with every vehicle and sign slot filled by the production writer.
import { Emitters } from '../src/bangkok/emitters.ts'
import { Journey } from '../src/simulation/replay.ts'

export const bufferBytes = 6976

/** Byte offsets within a record, in declaration order. */
export const records = {
  vehicle: {
    start: 0,
    stride: 48,
    count: 64,
    words: { place: 0, lamps: 16, body: 32 },
    fields: {
      placeX: 0,
      placeZ: 4,
      placeHeadingX: 8,
      placeHeadingS: 12,
      lampsHalfLength: 16,
      lampsOffset: 20,
      lampsBrake: 24,
      lampsPower: 28,
      bodyWidth: 32,
      bodyHeight: 36,
      bodyId: 40,
      bodyPaint: 44,
    },
    vectors: {},
    padding: [],
  },
  sign: {
    start: 3072,
    stride: 48,
    count: 64,
    words: { panel: 0, glow: 16, source: 32 },
    fields: {
      panelPositionX: 0,
      panelPositionY: 4,
      panelPositionZ: 8,
      panelHalfWidth: 12,
      glowRadianceX: 16,
      glowRadianceY: 20,
      glowRadianceZ: 24,
      glowHalfHeight: 28,
      sourceFrontage: 32,
      sourceReach: 36,
      sourceHem: 40,
      sourceHalfSpan: 44,
    },
    vectors: { panelPosition: 'xyz', glowRadiance: 'xyz' },
    padding: [],
  },
  pane: {
    start: 6144,
    stride: 16,
    count: 52,
    words: { pane: 0 },
    fields: { paneRadianceX: 0, paneRadianceY: 4, paneRadianceZ: 8, paneHalfWidth: 12 },
    vectors: { paneRadiance: 'xyz' },
    padding: [],
  },
} as const

/** Clearly not a written value, so a field read from padding or an unwritten slot shows up. */
export const sentinel = -7777.5

/**
 * The production writer with more traffic and shop lights than the buffer holds, so every
 * slot of both families is written. Distinct, nonzero values, including headings in all
 * four quadrants and both driving directions. Padding and unwritten slots keep `sentinel`.
 */
export function fullRig() {
  const ride = new Journey().ride
  const template = ride.traffic[0]
  if (!template) throw new Error('Empty street')
  const shapes = ['taxi', 'scooter', 'van', 'pickup', 'compact'] as const
  // 70 vehicles in range: the six farthest lose their slots, as in a long queue.
  ride.traffic = Array.from({ length: 70 }, (_, k) => ({
    ...template,
    id: 900 + 7 * k,
    shape: shapes[k % shapes.length] ?? 'taxi',
    paint: k % 12,
    direction: k % 2 ? -1 : 1,
    width: 0.8 + 0.013 * k,
    half: 1.1 + 0.021 * k,
    brake: k % 3 === 0,
    s: ride.s + 12 + (k % 2 ? 1 : -1) * 1.3 * k,
    x: -9.5 + 0.27 * k,
    h: 0.35 + 0.0973 * k,
  }))
  const rig = new Emitters()
  rig.data.fill(sentinel, 0, records.pane.start / 4)
  for (let k = 0; k < 70; k++)
    rig.shops.push({
      x: (k % 2 ? 1 : -1) * (6.1 + 0.05 * k),
      y: 2.2 + 0.031 * k,
      z: -ride.s - 12 + (k % 2 ? 1 : -1) * 1.1 * k,
      width: 1.4 + 0.017 * k,
      height: 0.6 + 0.009 * k,
      ...(k % 2 ? { reach: 0.65 + 0.009 * k, hem: 2.73 + 0.003 * k, halfSpan: 2.5 + 0.005 * k } : {}),
      color: (0x30 + 2 * k) * 0x10000 + (0xf0 - 3 * k) * 0x100 + 0x51 + k,
    })
  rig.update(ride)
  return { rig, ride }
}
