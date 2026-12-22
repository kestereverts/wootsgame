import { type GraphicsDevice, WebgpuGraphicsDevice } from 'playcanvas'
import type { Reason } from './renderer-choice.ts'

const software = /swiftshader|llvmpipe|softpipe|software|basic render/i

function webglName(gl: WebGL2RenderingContext) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}

function adapter(device: WebgpuGraphicsDevice) {
  // Private in the PlayCanvas types. Set when the device was created.
  const value: unknown = Reflect.get(device, 'gpuAdapter')
  return value instanceof GPUAdapter ? value.info : undefined
}

export function graphicsCard(device: GraphicsDevice): { name: string; software: boolean } {
  if (device instanceof WebgpuGraphicsDevice) {
    const info = adapter(device)
    const name = [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' ') || 'unnamed'
    return { name, software: info?.isFallbackAdapter === true || software.test(name) }
  }
  const gl = device.canvas.getContext('webgl2')
  const name = gl ? webglName(gl) : 'unavailable'
  return { name, software: software.test(name) }
}

// When neither renderer starts, a spare canvas still tells which card the browser refused.
function probe() {
  const gl = document.createElement('canvas').getContext('webgl2')
  return gl ? webglName(gl) : 'no WebGL2 context'
}

interface State {
  device: GraphicsDevice | undefined
  reason: Reason
  quality: string
  job: string
  error: string
}

/** Plain text for a player to paste into chat. The game never sends it anywhere. */
export function graphicsReport({ device, reason, quality, job, error }: State) {
  const lines = [
    `woot's game · ${new Date().toISOString()}`,
    `Browser: ${navigator.userAgent}`,
    `Screen: ${innerWidth} × ${innerHeight} at ${devicePixelRatio}, touch points ${navigator.maxTouchPoints}`,
    `WebGPU in browser: ${navigator.gpu ? 'yes' : 'no'}, secure page: ${isSecureContext ? 'yes' : 'no'}`,
  ]
  if (device) {
    const card = graphicsCard(device)
    const mib = (bytes: number) => Math.round(bytes / 1048576)
    const { _vram: vram } = device
    lines.push(
      `Renderer: ${device.deviceType} (${reason})`,
      `Card: ${card.name}${card.software ? ' · SOFTWARE RENDERING' : ''}`,
      `Drawing: ${device.width} × ${device.height}, ${quality}, ${job}`,
      `Limits: ${device.maxTextureSize} px textures, ${device.maxSamples} samples`,
      `Float targets: half ${device.textureHalfFloatRenderable}, full ${device.textureFloatRenderable}`,
      `Tracked memory: ${mib(vram.tex)} MiB textures, ${mib(vram.vb + vram.ib + vram.ub + vram.sb)} MiB buffers`,
      `Lost: ${device.contextLost}`,
    )
  } else lines.push(`Renderer: none (${reason})`, `Card: ${probe()}`)
  if (error) lines.push(`Error: ${error}`)
  return lines.join('\n')
}
