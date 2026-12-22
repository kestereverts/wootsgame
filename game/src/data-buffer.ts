import {
  ADDRESS_CLAMP_TO_EDGE,
  BUFFERUSAGE_COPY_DST,
  FILTER_NEAREST,
  type GraphicsDevice,
  PIXELFORMAT_R32U,
  PIXELFORMAT_RGBA32F,
  PIXELFORMAT_RGBA32U,
  StorageBuffer,
  Texture,
} from 'playcanvas'
import { isCompatible } from './compatibility.ts'
import { dataWidthBits } from './shaders/data-width.ts'

const formats = {
  'array<u32>': { format: PIXELFORMAT_R32U, components: 1 },
  'array<vec4f>': { format: PIXELFORMAT_RGBA32F, components: 4 },
  'array<vec4u>': { format: PIXELFORMAT_RGBA32U, components: 4 },
}

/**
 * Read-only shader data. WebGPU binds a storage buffer. WebGL2 reads the same WGSL declaration
 * through a texture, one element per texel (shaders/glsl.ts).
 */
export class DataBuffer {
  readonly resource: StorageBuffer | Texture
  readonly data: Float32Array | Uint32Array
  private readonly rowLength: number
  private readonly upload: (count: number) => void

  constructor(
    device: GraphicsDevice,
    name: string,
    type: keyof typeof formats,
    data: Float32Array | Uint32Array,
  ) {
    this.data = data
    const { format, components } = formats[type]
    const width = 1 << dataWidthBits
    this.rowLength = width * components
    if (!isCompatible(device)) {
      const buffer = new StorageBuffer(device, data.byteLength, BUFFERUSAGE_COPY_DST)
      this.resource = buffer
      this.upload = (count) => buffer.write(0, data, 0, count)
      return
    }
    if (data.length % this.rowLength) throw new Error(`${name} must fill whole rows`)
    const texture = new Texture(device, {
      name,
      width,
      height: data.length / this.rowLength,
      format,
      mipmaps: false,
      minFilter: FILTER_NEAREST,
      magFilter: FILTER_NEAREST,
      addressU: ADDRESS_CLAMP_TO_EDGE,
      addressV: ADDRESS_CLAMP_TO_EDGE,
    })
    this.resource = texture
    this.upload = (count) => {
      const rows = Math.ceil(count / this.rowLength)
      if (rows) device.uploadRows(texture, data, rows)
    }
  }

  /** Mesh instances can only override textures. */
  get texture() {
    if (this.resource instanceof Texture) return this.resource
    throw new Error('Storage buffers belong to a material')
  }
  /** Copy the first count values to the GPU. */
  write(count = this.data.length) {
    this.upload(count)
  }
  destroy() {
    this.resource.destroy()
  }
}

/** Round a length up to complete data texture rows. */
export function wholeRows(length: number, components = 1) {
  const row = components << dataWidthBits
  return Math.ceil(length / row) * row
}
