import {
  type Application,
  type CameraComponent,
  CameraFrame,
  PIXELFORMAT_RGBA16F,
  SSAOTYPE_COMBINE,
  SSAOTYPE_NONE,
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

export type Lighting = 'field' | 'city' | 'night'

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
    frame.ssao.radius = 0.69
    frame.ssao.intensity = 0.33
    frame.ssao.samples = 12
    frame.ssao.power = 3.63
    frame.ssao.scale = 0.72
    const rain = frame.volumetricFog
    rain.localSpotLights = true
    rain.density = 0.0058
    rain.maxDistance = 102
    rain.heightBase = 1.07
    rain.heightFalloff = 0.116
    rain.ambientColor.set(0.47, 0.67, 0.91)
    rain.ambientIntensity = 0.086
    rain.localIntensity = 23.8
    rain.anisotropy = 0.53
    rain.extinction = 0.79
    rain.steps = 11
    app.on('destroy', () => frame.destroy())
  }
  function setExposure(quality: Quality, lighting: Lighting) {
    const night = lighting === 'night'
    const city = lighting === 'city' && enabled('cityGrade')
    if (!frame) return
    frame.enabled = quality !== 'low'
    const lens = frame.getEffect('visor')
    if (lens) lens.enabled = night
    frame.rendering.sceneDepthMap = night && quality !== 'low'
    frame.ssao.type = night && quality === 'high' && enabled('occlusion') ? SSAOTYPE_COMBINE : SSAOTYPE_NONE
    frame.volumetricFog.enabled = night && quality !== 'low' && enabled('scattering')
    frame.volumetricFog.scale = quality === 'high' ? 0.5 : 0.31
    frame.volumetricFog.localSteps = quality === 'high' ? 10 : 6
    frame.bloom.threshold = night ? 0.94 : city ? 1.09 : 1.16
    frame.grading.saturation = night ? 0.943 : city ? 0.976 : 1.035
    frame.grading.mixerBlue.set(night ? -0.003 : -0.017, night ? 0.002 : 0.014, night ? 0.985 : 1.025)
    frame.grading.mixerRed.set(night ? 1.008 : 1.02, night ? 0.002 : -0.012, 0)
    if (city) {
      frame.grading.mixerBlue.set(-0.034, 0.016, 1.063)
      frame.grading.mixerRed.set(1.042, -0.014, -0.016)
    }
    frame.bloom.intensity = enabled('grade') ? (night ? 0.083 : quality === 'high' ? 0.039 : 0.023) : 0
    frame.update()
  }
  return { setExposure, frame }
}
