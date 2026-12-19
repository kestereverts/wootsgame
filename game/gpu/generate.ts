// Write the static WGSL for the game. Run with the TypeGPU preload:
//   bun run gpu:generate        (bun --preload ./gpu/preload.ts gpu/generate.ts)
// --check fails if the committed file differs from a fresh generation (CRLF line ends aside).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tgpu } from 'typegpu'
import { compactLocals } from '../compact-wgsl.ts'
import { fresnel, highlight, oneMinus5 } from './brdf.ts'
import {
  cityHaze,
  citySunlight,
  fieldAir,
  fieldHaze,
  heavensColour,
  skyCoordinates,
  sunRays,
} from './daylight.ts'
import { EmitterRecords } from './emitters.ts'
import { gridCoverage, lineCoverage, lineIntegral } from './filtering.ts'
import { isCurrent } from './fresh.ts'
import { recordLayout } from './layout.ts'
import {
  monsoonSkyColour,
  monsoonSkyCoordinates,
  neonTone,
  nightAir,
  nightHaze,
  scatterStep,
} from './night.ts'
import { normalizeOr, painted, painted3, painted4, radiance } from './numerics.ts'
import {
  brushedSpecular,
  fibreSheen,
  filteredRoughness,
  layerFill,
  microShadow,
  normalVariance,
  oilFilm,
  slopeVariance,
  specularVisibility,
  thinScatter,
} from './surfaces.ts'
import { foliageSway, vergeSway } from './sway.ts'
import { waterNormal } from './water-normal.ts'
import { cropElevation, cropMasks, cropRoot, cropSeed, cropSquares, leafReach } from './wheat.ts'
import { grassSway, wheatBend, wheatWind } from './wind.ts'

// Each export resolves its helpers together, so a shared dependency such as dawnWave appears once.
const outputs = [
  {
    file: '../src/shaders/surfaces.generated.ts',
    exports: {
      specularFilterWGSL: { normalVariance, filteredRoughness },
      slopeVarianceWGSL: { slopeVariance },
      surfaceOcclusionWGSL: { specularVisibility, microShadow },
      layersWGSL: { layerFill },
      brushedWGSL: { brushedSpecular },
      fabricWGSL: { fibreSheen, thinScatter },
      oilWGSL: { oilFilm },
    },
    compact: true,
    exactF32: true,
  },
  {
    file: '../src/bangkok/water-normal.generated.ts',
    exports: { waterNormalWGSL: { waterNormal } },
    compact: true,
  },
  {
    file: '../src/bangkok/night.generated.ts',
    exports: {
      nightWGSL: {
        monsoonSkyCoordinates,
        monsoonSkyColour,
        nightAir,
        scatterStep,
        nightHaze,
        neonTone,
      },
    },
    compact: true,
    exactF32: true,
  },
  {
    file: '../src/bangkok/brdf.generated.ts',
    exports: { brdfWGSL: { oneMinus5, fresnel, highlight } },
    compact: true,
  },
  {
    file: '../src/shaders/numerics.generated.ts',
    exports: {
      paintedWGSL: { painted, painted3, painted4 },
      radianceWGSL: { radiance },
      directionsWGSL: { normalizeOr },
    },
  },
  {
    file: '../src/shaders/filtering.generated.ts',
    exports: { linesWGSL: { lineIntegral, lineCoverage, gridCoverage } },
  },
  {
    file: '../src/world/daylight.generated.ts',
    exports: {
      skyWGSL: { skyCoordinates, heavensColour, sunRays },
      fieldAirWGSL: { fieldHaze, fieldAir },
      cityAirWGSL: { cityHaze, citySunlight },
    },
  },
  {
    file: '../src/world/wheat.generated.ts',
    exports: {
      cropSelectionWGSL: { cropMasks, cropSquares, cropElevation, cropSeed, leafReach },
      cropRootWGSL: { cropRoot, leafReach },
    },
  },
  {
    file: '../src/world/sway.generated.ts',
    exports: {
      vergeSwayWGSL: { vergeSway },
      foliageSwayWGSL: { foliageSway },
      grassSwayWGSL: { grassSway },
      wheatWindWGSL: { wheatWind, wheatBend },
    },
  },
] as const

// Bangkok's emitter buffer: one module per record family, imported as a namespace so the
// bundler folds every offset and swizzle into the writer and the WGSL templates.
const layouts = [
  { file: '../src/bangkok/vehicle-light.generated.ts', section: 'vehicles', maxCount: 64 },
  { file: '../src/bangkok/sign-light.generated.ts', section: 'signs', maxCount: 64 },
  { file: '../src/bangkok/train-pane.generated.ts', section: 'panes' },
] as const

type Helper = Parameters<typeof tgpu.resolveWithContext>[0][number]

// Pure helpers: PlayCanvas owns every resource binding of the shaders that call them.
function resolveHelpers(helpers: Record<string, Helper>) {
  const { code, usedBindGroupLayouts, catchall } = tgpu.resolveWithContext(Object.values(helpers), {
    names: 'strict',
  })
  for (const name of Object.keys(helpers)) {
    if (usedBindGroupLayouts.length || catchall) throw new Error(`${name} must not declare resources`)
    if (!new RegExp(`^fn ${name}\\(`, 'm').test(code)) throw new Error(`Missing ${name} in:\n${code}`)
  }
  return code.trim()
}

// The same compaction vite.config.ts applies to Bangkok's template literals. The helpers
// declare no resources, so PlayCanvas's line-based declaration parsing never sees them.
// TypeGPU prints vector constants as the full float64 decimal of their f32 value. Where a
// decimal is exactly an f32, print the shortest decimal that rounds to the same f32. Other
// literals, such as abstract floats, are left alone.
export function shortestF32(literal: string) {
  const value = Number(literal)
  if (Math.fround(value) !== value) return literal
  for (let digits = 1; digits <= 9; digits++) {
    const candidate = Number(value.toPrecision(digits))
    if (Math.fround(candidate) === value) return String(candidate)
  }
  return literal
}

function compact(code: string) {
  return compactLocals(code)
    .replace(/^[ \t]+/gm, '')
    .replace(/ *([,;=()*{}+<>|&]) */g, '$1')
}

export function generate() {
  const shaders = outputs.map(({ file, exports, ...options }) => {
    const lines = Object.entries(exports).map(([name, helpers]) => {
      const helper = resolveHelpers(helpers)
      const compacted = 'compact' in options ? compact(helper) : helper
      const code =
        'exactF32' in options ? compacted.replace(/(?<![\w.])\d+\.\d{7,}(?![\d.e])/g, shortestF32) : compacted
      return `export const ${name} = ${JSON.stringify(`${code}\n`)}`
    })
    const text = `// Generated by gpu/generate.ts with TypeGPU. Do not edit.\n${lines.join('\n')}\n`
    return { path: join(import.meta.dirname, file), text }
  })
  const records = layouts.map(({ file, section, ...options }) => {
    const text = `// Generated by gpu/generate.ts from EmitterRecords.${section} in gpu/emitters.ts with TypeGPU. Do not edit.\n${recordLayout(EmitterRecords, section, options)}`
    return { path: join(import.meta.dirname, file), text }
  })
  return [...shaders, ...records]
}

if (import.meta.main) {
  const files = generate()
  if (process.argv.includes('--check')) {
    const stale = files.filter(
      ({ path, text }) => !isCurrent(existsSync(path) ? readFileSync(path, 'utf8') : null, text),
    )
    for (const { path } of stale) console.error(`${path} is stale. Run bun run gpu:generate.`)
    if (stale.length) process.exit(1)
    console.log('Generated WGSL is current')
  } else for (const { path, text } of files) writeFileSync(path, text)
}
