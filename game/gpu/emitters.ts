import { d } from 'typegpu'

// Records of the Bangkok emitter buffer, read on the GPU as array<vec4f>. Each record is made
// of 16-byte words. gpu/layout.ts derives the offsets the CPU writer and the shaders use.

/** Each family has two 32-bit masks per light cell. */
export const capacity = 64
/** Four coaches of 13 windows. tests/emitters.test.ts checks this against the train. */
export const paneCount = 52

export const VehicleLight = d.struct({
  place: d.struct({
    /** World x and z (= -s) of the vehicle centre. */
    x: d.f32,
    z: d.f32,
    /** Unit heading: world x, then along +s, which is world -z. */
    headingX: d.f32,
    headingS: d.f32,
  }),
  lamps: d.struct({
    halfLength: d.f32,
    /** Lateral offset of the lamps; 0 for a scooter's single lamp. */
    offset: d.f32,
    brake: d.f32,
    /** Fades the vehicle in at the edge of the lit range. */
    power: d.f32,
  }),
  body: d.struct({
    width: d.f32,
    height: d.f32,
    /** Stable simulation id. */
    id: d.f32,
    /** 0xRRGGBB paint, exact in f32. */
    paint: d.f32,
  }),
})

export const SignLight = d.struct({
  panel: d.struct({ position: d.vec3f, halfWidth: d.f32 }),
  glow: d.struct({ radiance: d.vec3f, halfHeight: d.f32 }),
  source: d.struct({
    frontage: d.f32,
    /** Awning edge relative to the sign face, hem above the street and half span, in metres. */
    reach: d.f32,
    hem: d.f32,
    halfSpan: d.f32,
  }),
})

export const TrainPane = d.struct({
  pane: d.struct({ radiance: d.vec3f, halfWidth: d.f32 }),
})

export const EmitterRecords = d.struct({
  vehicles: d.arrayOf(VehicleLight, capacity),
  signs: d.arrayOf(SignLight, capacity),
  panes: d.arrayOf(TrainPane, paneCount),
})
