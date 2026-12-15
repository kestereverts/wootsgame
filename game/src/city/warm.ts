import {
  type Application,
  Camera,
  type Entity,
  GAMMA_NONE,
  LAYERID_WORLD,
  Layer,
  type MeshInstance,
  type RenderComponent,
  SHADER_FORWARD,
  SHADER_PREPASS,
  TONEMAP_NEUTRAL,
  TONEMAP_NONE,
} from 'playcanvas'

// Gutland and the city use the same directional shadow pass. Request each distinct shader on the
// actual mesh format, including things well beyond the first view. Binding a new program immediately can stall WebGL until it links.
export function warm(
  app: Application,
  root: Entity,
  hdr: boolean,
  secondary: { pass: number; layer: number } | { rear: number },
) {
  const headlights = 'pass' in secondary ? secondary : undefined
  const daylight = !headlights
  const layer = app.scene.layers.getLayerById(LAYERID_WORLD)
  if (!layer) return
  const scene = app.scene,
    device = app.graphicsDevice
  const unlit = new Layer().getLightList(scene.clusteredLightingEnabled)
  const lights = daylight ? layer.getLightList(scene.clusteredLightingEnabled) : unlit
  const sun = lights.directional[0]
  if (daylight && !sun) return
  const shadows = app.renderer.shadowRenderer
  const shadow = sun ? shadows.getShadowPass(sun) : undefined
  const format = app.renderer.getViewUniformFormat(scene.clusteredLightingEnabled, lights)
  const view = new Camera(device),
    caster = new Camera(device)
  const eye = view.shaderParams,
    depth = caster.shaderParams
  eye.toneMapping = hdr ? TONEMAP_NONE : TONEMAP_NEUTRAL
  if (hdr) eye.gammaCorrection = GAMMA_NONE
  depth.toneMapping = daylight ? TONEMAP_NONE : TONEMAP_NEUTRAL
  const projector = headlights ? new Camera(device) : null
  // The Low player view tone maps directly, but the three cab mirrors still write linear light to sRGB.
  const mirrors = daylight && !hdr ? new Camera(device) : null
  if (mirrors) {
    mirrors.shaderParams.toneMapping = TONEMAP_NONE
    mirrors.shaderParams.srgbRenderTarget = true
  }
  const mirrored = new Set<number>()
  const occluders = new Set<number>()
  const programs = new Set<string>()
  const samples: MeshInstance[] = []
  for (const render of root.findComponents('render') as RenderComponent[]) {
    if (!render.enabled) continue
    for (const sample of render.meshInstances) {
      if (!sample.material || !sample.mesh) continue
      if (headlights && render.layers.includes(headlights.layer)) occluders.add(sample.material.id)
      if (
        mirrors &&
        'rear' in secondary &&
        (render.layers.includes(LAYERID_WORLD) || render.layers.includes(secondary.rear))
      )
        mirrored.add(sample.material.id)
      const key = [
        sample.material.id,
        sample.instancingCount > 0,
        !!sample.morphInstance,
        sample.castShadows,
      ].join(' ')
      if (programs.has(key)) continue
      programs.add(key)
      samples.push(sample)
    }
  }
  let index = 0
  let main = false
  function stop() {
    view.destroy()
    caster.destroy()
    mirrors?.destroy()
    projector?.destroy()
    app.off('update', advance)
    app.off('destroy', stop)
  }
  function advance() {
    // The mirror and side views use the regular colour pass. The player
    // also needs linear depth variants for mist, occlusion and soft spray.
    if (index === samples.length && headlights && !main) {
      main = true
      index = 0
      eye.sceneDepthMapLinear = depth.sceneDepthMapLinear = hdr
      eye.sceneDepthMapPacked = depth.sceneDepthMapPacked = hdr && !device.textureFloatRenderable
    }
    const item = samples[index++]
    if (!item) {
      stop()
      return
    }
    item.material?.prepareForRender(device, scene)
    item.getShaderInstance(SHADER_FORWARD, lights, scene, eye, format)
    if (mirrors && item.material && mirrored.has(item.material.id))
      item.getShaderInstance(SHADER_FORWARD, lights, scene, mirrors.shaderParams, format)
    if (main && hdr && item.material?.depthWrite)
      item.getShaderInstance(SHADER_PREPASS, unlit, scene, depth, format)
    if (main && headlights && projector && item.material && occluders.has(item.material.id))
      item.getShaderInstance(headlights.pass, unlit, scene, projector.shaderParams, format)
    if (item.castShadows && shadow !== undefined)
      item.getShaderInstance(shadow, unlit, scene, depth, shadows.viewUniformFormat)
  }
  app.on('update', advance)
  app.on('destroy', stop)
}
