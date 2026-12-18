// Page-side helpers for the numerical render checks. Installed as an init script so every
// evaluate call shares one implementation.

export interface TargetScan {
  name: string
  format: number
  width: number
  height: number
  values: number
  nonFinite: number
  negative: number
  max: number
  domain: 'radiance' | 'depth' | 'signed'
  /** Up to eight [x, y, channel, value] samples of invalid values, for tracing. */
  samples: number[][]
}

export interface ImageStats {
  width: number
  height: number
  specks: number
  black: number
  lowerMean: number
  hash: string
}

export interface Frame {
  pixels: Uint8ClampedArray
  width: number
  height: number
}

declare global {
  interface Window {
    shaderNumerics?: {
      scanTargets: (filter?: string) => Promise<TargetScan[]>
      /** The canvas at its own resolution: specks, determinism and hashes need every pixel. */
      capture: () => Frame
      /** The canvas scaled to 960 × 540, the resolution of the committed flicker baseline. */
      captureSmall: () => Frame
      stats: (frame: Frame) => ImageStats
      flicker: (frames: Frame[]) => { lower: number; whole: number }
      sceneSize: () => [number, number] | null
      /** FNV-1a of each render target scanTargets checks, to locate a frozen-frame difference. */
      targetHashes: () => Promise<Record<string, string>>
    }
  }
}

// imageStats and flickerScore run in the page, serialized into the init script. They must not
// refer to anything outside their own bodies.

/**
 * A NaN or negative value reaches the display as pure black. Count black pixels whose eight
 * neighbours are bright: the flickering dots seen at MSAA edges on Intel UHD 770.
 */
export function imageStats({ pixels, width, height }: Frame): ImageStats {
  const luma = (i: number) =>
    0.2126 * (pixels[i] ?? 0) + 0.7152 * (pixels[i + 1] ?? 0) + 0.0722 * (pixels[i + 2] ?? 0)
  let specks = 0,
    black = 0,
    lower = 0,
    hash = 2166136261
  for (let i = 0; i < pixels.length; i += 4)
    hash = Math.imul(
      hash ^ (pixels[i] ?? 0) ^ ((pixels[i + 1] ?? 0) << 8) ^ ((pixels[i + 2] ?? 0) << 16),
      16777619,
    )
  const row = width * 4
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = (y * width + x) * 4
      if (y >= height / 2) lower += luma(i)
      if ((pixels[i] ?? 0) + (pixels[i + 1] ?? 0) + (pixels[i + 2] ?? 0) !== 0) continue
      black++
      const sum =
        luma(i - row - 4) +
        luma(i - row) +
        luma(i - row + 4) +
        luma(i - 4) +
        luma(i + 4) +
        luma(i + row - 4) +
        luma(i + row) +
        luma(i + row + 4)
      if (sum / 8 > 40) specks++
    }
  }
  return {
    width,
    height,
    specks,
    black,
    lowerMean: lower / Math.max(1, (width - 2) * (height - 1 - Math.ceil(height / 2))),
    hash: (hash >>> 0).toString(16),
  }
}

/**
 * Mean absolute second difference of luminance over a sequence with a constant sub-pixel step,
 * on every second pixel. Smoothly filtered content moves linearly; aliased detail sparkles.
 */
export function flickerScore(frames: Frame[]) {
  let lower = 0,
    whole = 0,
    count = 0,
    lowerCount = 0
  for (let f = 1; f < frames.length - 1; f++) {
    const a = frames[f - 1],
      b = frames[f],
      c = frames[f + 1]
    if (!a || !b || !c) continue
    if (a.width !== b.width || b.width !== c.width || a.height !== b.height || b.height !== c.height)
      throw new Error('Flicker frames differ in size')
    const { width, height } = b
    const luma = (p: Uint8ClampedArray, i: number) =>
      0.2126 * (p[i] ?? 0) + 0.7152 * (p[i + 1] ?? 0) + 0.0722 * (p[i + 2] ?? 0)
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const i = (y * width + x) * 4
        const d = Math.abs(luma(a.pixels, i) - 2 * luma(b.pixels, i) + luma(c.pixels, i))
        whole += d
        count++
        if (y >= height / 2) {
          lower += d
          lowerCount++
        }
      }
    }
  }
  return { lower: lower / Math.max(1, lowerCount), whole: whole / Math.max(1, count) }
}

/** The init script: installNumerics with the pure helpers passed in. */
export function numericsScript() {
  return `(${installNumerics.toString()})(${imageStats.toString()}, ${flickerScore.toString()})`
}

function installNumerics(stats: typeof imageStats, flicker: typeof flickerScore) {
  if (!isSecureContext) return
  const radiance =
    /^(SceneColor|SceneColorHalf|BloomTexture\d|VolumetricFogTexture|Carriage elevation|West frontage|East frontage|Bangkok light volume)$|PlanarRenderer$/
  const depth = /^SceneLinearDepthTexture$/
  // PlayCanvas PIXELFORMAT ids: RGBA16F 12, RGBA32F 14, R32F 15, R16F 50, RG16F 51.
  const halfFormats = new Set([12, 50, 51])
  const floatFormats = new Set([14, 15])
  // Scratch 2D surfaces, one per size, reused across captures.
  const surfaces = new Map<string, CanvasRenderingContext2D>()
  const surface = (width: number, height: number) => {
    const key = `${width}x${height}`
    let context = surfaces.get(key)
    if (!context) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const created = canvas.getContext('2d', { willReadFrequently: true })
      if (!created) throw new Error('No 2D context')
      context = created
      surfaces.set(key, context)
    }
    return context
  }

  async function scanTargets(filter?: string) {
    const app = window.landscape
    const results: TargetScan[] = []
    const seen = new Set<string>()
    for (const texture of app.graphicsDevice.textures) {
      const name = texture.name
      const domain = radiance.test(name) ? 'radiance' : depth.test(name) ? 'depth' : null
      if (!domain || (filter && !new RegExp(filter).test(name))) continue
      const key = `${name}:${texture.width}x${texture.height}`
      if (seen.has(key) || !texture.impl) continue
      const format = texture.format
      if (!halfFormats.has(format) && !floatFormats.has(format)) continue
      seen.add(key)
      const data: unknown = await texture.read(0, 0, texture.width, texture.height, { immediate: true })
      let nonFinite = 0,
        negative = 0,
        max = 0,
        values = 0
      const samples: number[][] = []
      // Alpha is coverage or a signed weight, never radiance: the light volume stores a
      // signed source balance there. Check the colour channels only.
      const channels = format === 15 || format === 50 ? 1 : format === 51 ? 2 : 4
      const colour = (i: number) => channels !== 4 || i % 4 !== 3
      const note = (i: number, value: number) => {
        if (samples.length < 8) {
          const texel = Math.floor(i / channels)
          samples.push([texel % texture.width, Math.floor(texel / texture.width), i % channels, value])
        }
      }
      const half = (bits: number) => {
        const exponent = (bits >> 10) & 0x1f
        const magnitude = exponent
          ? 2 ** (exponent - 15) * (1 + (bits & 0x3ff) / 1024)
          : (bits & 0x3ff) * 2 ** -24
        return bits & 0x8000 ? -magnitude : magnitude
      }
      if (data instanceof Uint16Array && halfFormats.has(format)) {
        values = data.length
        for (let i = 0; i < data.length; i++) {
          const bits = data[i] ?? 0
          if ((bits & 0x7c00) === 0x7c00) {
            nonFinite++
            note(i, Number.NaN)
          } else if (!colour(i)) continue
          else if (bits & 0x8000 && bits & 0x7fff) {
            negative++
            note(i, half(bits))
          } else max = Math.max(max, half(bits))
        }
      } else if (data instanceof Float32Array) {
        values = data.length
        for (let i = 0; i < data.length; i++) {
          const value = data[i] ?? 0
          if (!Number.isFinite(value)) {
            nonFinite++
            note(i, value)
          } else if (!colour(i)) continue
          else if (value < 0) {
            negative++
            note(i, value)
          } else max = Math.max(max, value)
        }
      } else continue
      results.push({
        name,
        format,
        width: texture.width,
        height: texture.height,
        values,
        nonFinite,
        negative,
        max,
        domain,
        samples,
      })
    }
    return results
  }

  function draw(width: number, height: number) {
    const canvas = document.querySelector('canvas')
    if (!canvas) throw new Error('Missing canvas')
    const context = surface(width, height)
    context.drawImage(canvas, 0, 0, width, height)
    return { pixels: context.getImageData(0, 0, width, height).data, width, height }
  }
  function capture() {
    const canvas = document.querySelector('canvas')
    if (!canvas) throw new Error('Missing canvas')
    return draw(canvas.width, canvas.height)
  }
  const captureSmall = () => draw(960, 540)

  function sceneSize(): [number, number] | null {
    for (const texture of window.landscape.graphicsDevice.textures)
      if (texture.name === 'SceneColor') return [texture.width, texture.height]
    return null
  }

  async function targetHashes() {
    const hashes: Record<string, string> = {}
    // The render targets scanTargets checks; reading every map is far too slow on Windows Firefox.
    for (const texture of window.landscape.graphicsDevice.textures) {
      const name = texture.name
      if (!texture.impl || !(radiance.test(name) || depth.test(name))) continue
      if (!halfFormats.has(texture.format) && !floatFormats.has(texture.format)) continue
      let data: unknown
      try {
        data = await texture.read(0, 0, texture.width, texture.height, { immediate: true })
      } catch {
        continue
      }
      if (!ArrayBuffer.isView(data)) continue
      const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      let hash = 2166136261
      for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ (bytes[i] ?? 0), 16777619)
      hashes[`${texture.name}:${texture.width}x${texture.height}`] = (hash >>> 0).toString(16)
    }
    return hashes
  }

  window.shaderNumerics = { scanTargets, capture, captureSmall, stats, flicker, sceneSize, targetHashes }
}
