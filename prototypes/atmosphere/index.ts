import {
  type Application,
  Color,
  CULLFACE_FRONT,
  Entity,
  type RenderComponent,
  SEMANTIC_POSITION,
  SHADERLANGUAGE_GLSL,
  ShaderMaterial,
  StandardMaterial,
  type Texture,
} from 'playcanvas'
import { motes } from './motes.ts'
import { fragmentGLSL, vertexGLSL } from './sky.ts'
import sunrise from './sunrise.webp?url'
import { declarations, type Surface, shadeEnd } from './surfaces.ts'

function classify(name: string, material: string): Surface {
  if (name === 'Front body' || name === 'Rear body') return 'body'
  if (name === 'Ground') return 'asphalt'
  if (material === 'ground') return 'road'
  if (material === 'foliage' || material === 'canopy') return 'leaves'
  if (material === 'grain' || material === 'cards' || material === 'verge') return 'grain'
  if (name.startsWith('Street') || name === 'Village and church' || name === 'Viaduct') return 'stone'
  return 'solid'
}

export async function atmosphere(
  app: Application,
  camera: Entity,
  sun: Entity,
  city: boolean,
  variants: (enabled: boolean) => void,
) {
  const light = sun.light
  if (!light) throw new Error('Missing directional light')
  const original = {
    rotation: sun.getRotation().clone(),
    intensity: light.intensity,
    color: light.color.clone(),
    ambient: app.scene.ambientLight.clone(),
  }
  const map = await new Promise<Texture>((resolve, reject) => {
    app.assets.loadFromUrl(sunrise, 'texture', (error, asset) => {
      if (error || !asset?.resource) reject(error ?? new Error('Missing sunrise texture'))
      else resolve(asset.resource)
    })
  }).catch((error) => {
    console.warn('Using the original sky because the panorama failed to load', error)
    return null
  })
  if (!map) {
    variants(false)
    document.getElementById('look')?.setAttribute('hidden', '')
    return () => {}
  }
  // Angle from north and elevation, shared by the sky, shadows and mist.
  const azimuth = city ? 0.67 : 0.41,
    altitude = city ? 0.174 : 0.238
  const sunVector = new Float32Array([
    Math.sin(azimuth) * Math.cos(altitude),
    Math.sin(altitude),
    -Math.cos(azimuth) * Math.cos(altitude),
  ])
  const particles = motes(app, sunVector, city)
  const touched = new Set<StandardMaterial>()
  for (const render of app.root.findComponents('render') as RenderComponent[]) {
    if (render.entity.name === 'Active stop') continue
    for (const instance of render.meshInstances) {
      const mat = instance.material
      if (!(mat instanceof StandardMaterial) || touched.has(mat)) continue
      touched.add(mat)
      const kind = classify(render.entity.name, mat.name)
      const chunks = mat.getShaderChunks(SHADERLANGUAGE_GLSL)
      mat.shaderChunksVersion = '2.24'
      chunks.set('litUserDeclarationPS', declarations)
      chunks.set('endPS', shadeEnd(kind, city))
      mat.setParameter('sunVector', sunVector)
      if (kind === 'body') mat.setParameter('dawnMap', map)
      mat.update()
    }
  }
  const sky = new Entity('Golden hour')
  const skyMat = new ShaderMaterial({
    uniqueName: 'GoldenHour',
    attributes: { aPosition: SEMANTIC_POSITION },
    vertexGLSL,
    fragmentGLSL,
  })
  skyMat.cull = CULLFACE_FRONT
  skyMat.depthWrite = false
  skyMat.setParameter('dawnMap', map)
  skyMat.setParameter('sunVector', sunVector)
  skyMat.update()
  sky.addComponent('render', { type: 'sphere', material: skyMat, castShadows: false })
  sky.setLocalScale(400, 400, 400)
  app.root.addChild(sky)
  const button = document.querySelector<HTMLButtonElement>('#look')
  if (!button) throw new Error('Missing style switch')
  const clock = app.graphicsDevice.scope.resolve('dawnTime')
  let enabled = false
  const select = (on: boolean) => {
    enabled = on
    particles.enabled = sky.enabled = on
    variants(on)
    if (on) {
      sun.setEulerAngles(-90 + (altitude * 180) / Math.PI, (-azimuth * 180) / Math.PI, 0)
      light.color = new Color(1, 0.797, 0.565)
      light.intensity = city ? 3.1 : 3.55
      app.scene.ambientLight = city ? new Color(0.59, 0.65, 0.76) : new Color(0.61, 0.65, 0.76)
    } else {
      sun.setRotation(original.rotation)
      light.color = original.color
      light.intensity = original.intensity
      app.scene.ambientLight = original.ambient
    }
    for (const mat of touched) mat.setParameter('dream', Number(on))
    button.textContent = on ? 'Dreamlike' : 'Original'
    button.setAttribute('aria-pressed', String(on))
    document.body.classList.toggle('dreamlike', on)
  }
  select(new URLSearchParams(location.search).get('look') !== 'original')
  button.onclick = () => select(!enabled)
  const onKey = (e: KeyboardEvent) => {
    if (
      e.code === 'KeyV' &&
      !e.repeat &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !document.querySelector('dialog[open]')
    )
      select(!enabled)
  }
  window.addEventListener('keydown', onKey)
  app.on('destroy', () => {
    window.removeEventListener('keydown', onKey)
    button.onclick = null
  })
  let seconds = 0
  return (dt: number) => {
    seconds += dt
    clock.setValue(seconds)
    sky.setPosition(camera.getPosition())
  }
}
