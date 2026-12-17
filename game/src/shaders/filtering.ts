// Box-filtered periodic lines for joints, grout and seams. The coverage integrates exactly
// over the pixel footprint, so thin lines fade to their average density with distance
// instead of breaking into dots. See docs/SHADERS.md for the tested properties.
// The functions are authored in TypeGPU (gpu/filtering.ts) and generated at build time.
//
// lineCoverage(x, width, footprint): lines of period 1 and the given width (a fraction of the
// period) centred on integer x. footprint is the pixel's extent in the same units, usually
// fwidth(x) or abs(dpdx(x)) + abs(dpdy(x)). Returns the mean coverage over the footprint.
import { linesWGSL } from './filtering.generated.ts'

export const lines = `
#ifndef WOOT_LINES
#define WOOT_LINES
${linesWGSL}#endif
`
