import type { GraphicsDevice, Texture } from 'playcanvas'

/** What the WebGL2 device adds to PlayCanvas's. Kept apart from it, so WebGPU players never load it. */
export interface Compatibility {
  /** Fill the first rows of a data texture. */
  uploadRows(texture: Texture, data: Float32Array | Uint32Array, rows: number): void
  /** While set, draws whose shader is still linking are skipped instead of blocking the frame. */
  preparing: boolean
  setAlphaToCoverage(state: boolean): void
  /** Whether every shader skipped so far has finished linking. */
  linked(): boolean
}

export const isCompatible = (device: GraphicsDevice): device is GraphicsDevice & Compatibility =>
  'uploadRows' in device

/** Safari ends its GPU process at about 300 MB on many iPhones. Desktop WebGL2 has room for every job. */
export const limitedMemory = (device: GraphicsDevice) =>
  isCompatible(device) && matchMedia('(pointer: coarse)').matches
