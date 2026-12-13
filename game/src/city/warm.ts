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
  TONEMAP_NEUTRAL,
  TONEMAP_NONE,
} from 'playcanvas'

// Gutland and the city use the same directional shadow pass. Request each distinct shader on the
// actual mesh format, including things well beyond the first view. Binding a new program immediately can stall WebGL until it links.
export function warm(app: Application, root: Entity, hdr: boolean) {
  const layer = app.scene.layers.getLayerById(LAYERID_WORLD)
  if (!layer) return
  const scene = app.scene,
    device = app.graphicsDevice
  const lights = layer.getLightList(scene.clusteredLightingEnabled)
  const sun = lights.directional[0]
  if (!sun) return
  const shadows = app.renderer.shadowRenderer
  const shadow = shadows.getShadowPass(sun)
  const format = app.renderer.getViewUniformFormat(scene.clusteredLightingEnabled, lights)
  const unlit = new Layer().getLightList()
  const view = new Camera(device),
    caster = new Camera(device)
  const eye = view.shaderParams,
    depth = caster.shaderParams
  eye.toneMapping = hdr ? TONEMAP_NONE : TONEMAP_NEUTRAL
  if (hdr) eye.gammaCorrection = GAMMA_NONE
  depth.toneMapping = TONEMAP_NONE
  const programs = new Set<string>()
  const samples: MeshInstance[] = []
  for (const render of root.findComponents('render') as RenderComponent[]) {
    if (!render.enabled) continue
    for (const sample of render.meshInstances) {
      if (!sample.material || !sample.mesh) continue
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
  function stop() {
    view.destroy()
    caster.destroy()
    app.off('update', advance)
    app.off('destroy', stop)
  }
  function advance() {
    const item = samples[index++]
    if (!item) {
      stop()
      return
    }
    item.material?.prepareForRender(device, scene)
    item.getShaderInstance(SHADER_FORWARD, lights, scene, eye, format)
    if (item.castShadows) item.getShaderInstance(shadow, unlit, scene, depth, shadows.viewUniformFormat)
  }
  app.on('update', advance)
  app.on('destroy', stop)
}
