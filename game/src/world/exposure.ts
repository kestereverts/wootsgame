import {
  type Application,
  type CameraComponent,
  CameraFrame,
  PIXELFORMAT_RGBA16F,
  TONEMAP_NEUTRAL,
} from 'playcanvas'
import type { Quality } from './light.ts'

const options = import.meta.env.DEV ? new URLSearchParams(location.search) : null
export const enabled = (name: string) => options?.get(name) !== '0'

export const output = `
#include "gammaPS"
#include "tonemappingPS"
vec3 displayLight(vec3 light){
  return gammaCorrectOutput(toneMap(light));
}
`

function supportsSamples(app: Application, samples: number) {
  const gl = app.graphicsDevice.canvas.getContext('webgl2')
  if (!gl) return false
  const counts: unknown = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
  return counts instanceof Int32Array && counts.includes(samples)
}

export function exposure(app: Application, camera: CameraComponent) {
  const device = app.graphicsDevice
  const samples = 4
  const hdr =
    enabled('hdr') &&
    device.getRenderableHdrFormat([PIXELFORMAT_RGBA16F], true, samples) === PIXELFORMAT_RGBA16F &&
    device.maxSamples >= samples &&
    supportsSamples(app, samples)
  const frame = hdr ? new CameraFrame(app, camera) : null
  if (frame) {
    frame.rendering.renderFormats = [PIXELFORMAT_RGBA16F]
    frame.rendering.samples = samples
    frame.rendering.toneMapping = TONEMAP_NEUTRAL
    frame.bloom.blurLevel = 5
    frame.bloom.threshold = 1.16
    frame.grading.enabled = enabled('grade')
    frame.grading.saturation = 1.035
    frame.grading.mixerBlue.set(-0.017, 0.014, 1.025)
    frame.grading.mixerRed.set(1.02, -0.012, 0)
    app.on('destroy', () => frame.destroy())
  }
  return (quality: Quality) => {
    if (!frame) return
    frame.enabled = quality !== 'low'
    frame.bloom.intensity = enabled('grade') ? (quality === 'high' ? 0.039 : 0.023) : 0
    frame.update()
  }
}
