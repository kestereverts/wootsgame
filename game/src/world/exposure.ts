import {
  type AppBase,
  type CameraComponent,
  CameraFrame,
  CameraFrameEffect,
  COMPOSESLOT_SCENE,
  PIXELFORMAT_RGBA16F,
  SSAOTYPE_COMBINE,
  SSAOTYPE_NONE,
  TONEMAP_NEUTRAL,
} from 'playcanvas'
import type { Quality } from './light.ts'
import { type FrameQueue, SceneResolution } from './resolution.ts'

// Bun 1.5 also sets DEV in unit tests, which have no address.
const options = import.meta.env.DEV && 'location' in globalThis ? new URLSearchParams(location.search) : null
export const enabled = (name: string) => options?.get(name) !== '0'

export const output = `
#include "gammaPS"
#include "tonemappingPS"
fn displayLight(light: vec3f) -> vec3f {
  return gammaCorrectOutput(toneMap(light));
}
`

export type Lighting = 'field' | 'city' | 'night'

export function exposure(app: AppBase, camera: CameraComponent) {
  const { destroy, ...lens } = createExposure(app, camera)
  app.on('destroy', destroy)
  return lens
}

export function createExposure(app: AppBase, camera: CameraComponent) {
  const device = app.graphicsDevice
  const samples = 4
  const hdr =
    enabled('hdr') &&
    device.getRenderableHdrFormat([PIXELFORMAT_RGBA16F], true, samples) === PIXELFORMAT_RGBA16F &&
    device.maxSamples >= samples
  const frame = hdr ? new CameraFrame(app, camera) : null
  const resolution = new SceneResolution()
  const adaptive = enabled('adaptive')
  // Keep the built-in contrast-adaptive filter in the same compose pipeline
  // so the first reduction in resolution cannot trigger shader compilation.
  const cas = frame?.getEffect('cas')
  const sharpen = cas
    ? new CameraFrameEffect(device, 'upscale', {
        slot: COMPOSESLOT_SCENE,
        glsl:
          cas.glsl +
          `
        vec4 applyUpscale(vec4 c, vec2 uv) {
          return sharpness == 0.0 ? c : applyCas(c, uv);
        }`,
        wgsl:
          cas.wgsl +
          `
        fn applyUpscale(c: vec4f, uv: vec2f) -> vec4f {
          if (uniform.sharpness == 0.0) { return c; }
          return applyCas(c, uv);
        }`,
      })
    : null
  if (frame && sharpen) {
    sharpen.enabled = false
    sharpen.setDefine('CAS_HDR', true)
    frame.addEffect(sharpen)
  }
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
    frame.ssao.scale = 0.5
    const rain = frame.volumetricFog
    rain.localSpotLights = true
    rain.density = 0.0058
    rain.maxDistance = 102
    rain.heightBase = 1.07
    rain.heightFalloff = 0.116
    rain.ambientColor.set(0.47, 0.67, 0.91)
    rain.ambientIntensity = 0.086
    rain.localIntensity = 31
    rain.anisotropy = 0.53
    rain.extinction = 0.79
    rain.steps = 11
  }
  function destroy() {
    frame?.destroy()
    sharpen?.destroy()
  }
  function setExposure(quality: Quality, lighting: Lighting) {
    const night = lighting === 'night'
    const city = lighting === 'city' && enabled('cityGrade')
    if (!frame) return
    resolution.reset()
    frame.rendering.renderTargetScale = 1
    if (sharpen) {
      sharpen.enabled = night
      sharpen.setUniform('sharpness', 0)
    }
    frame.enabled = quality !== 'low'
    const lens = frame.getEffect('visor')
    if (lens) lens.enabled = night
    frame.rendering.sceneDepthMap = night && quality !== 'low'
    frame.ssao.type = night && quality === 'high' && enabled('occlusion') ? SSAOTYPE_COMBINE : SSAOTYPE_NONE
    frame.volumetricFog.enabled = night && quality !== 'low' && enabled('scattering')
    frame.volumetricFog.scale = quality === 'high' ? 0.375 : 0.25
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
  function pace(ms: number, view: 'photo' | 'crossing' | 'road') {
    if (!frame?.enabled || !adaptive) return
    const scale =
      view === 'photo' ? 1 : resolution.observe(ms, device.width * device.height, view === 'crossing')
    if (frame.rendering.renderTargetScale !== scale) {
      frame.rendering.renderTargetScale = scale
      sharpen?.setUniform('sharpness', scale === 1 ? 0 : -0.085 - (1 - scale) * 0.16)
      frame.update()
    }
  }
  const probe = (gpu: FrameQueue) => {
    if (adaptive && frame?.enabled) resolution.probe(gpu)
  }
  return { setExposure, frame, pace, probe, destroy }
}
