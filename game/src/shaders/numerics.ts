// Numerical domains shared by the WGSL of every job. Each helper names the domain it
// protects and is only correct for values defined in that domain. See docs/SHADERS.md.
// The functions are authored in TypeGPU (gpu/numerics.ts) and generated at build time.
import { directionsWGSL, paintedWGSL, radianceWGSL } from './numerics.generated.ts'

// Guards let several chunks of one shader include the same helpers. Plain template literals,
// not calls, so the bundler drops the library-only helpers from production.

/**
 * Values painted per vertex in [0, 1]: vertex colours, occlusion and masks. With MSAA a
 * fragment can be shaded at its pixel centre while only a sample inside the triangle is
 * covered, so the interpolant is extrapolated beyond the painted range. PlayCanvas
 * saturates vertex colour in its own diffuse chunk. Custom chunks must use these.
 */
export const painted = `
#ifndef WOOT_PAINTED
#define WOOT_PAINTED
${paintedWGSL}#endif
`

/**
 * Light that a model may predict as negative, such as a fitted lobe or a subtracted bounce,
 * before it enters a linear HDR target. Radiance is never negative. A negative value turns
 * black or NaN in tone mapping and spreads through bloom and sharpening. Library only.
 */
export const radiance = `
#ifndef WOOT_RADIANCE
#define WOOT_RADIANCE
${radianceWGSL}#endif
`

/** Unit vectors that can degenerate, such as a reflected ray at a grazing angle. Library only. */
export const directions = `
#ifndef WOOT_DIRECTIONS
#define WOOT_DIRECTIONS
${directionsWGSL}#endif
`
