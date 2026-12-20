import {
  ADDRESS_CLAMP_TO_EDGE,
  type AppBase,
  ASPECT_MANUAL,
  Color,
  Entity,
  FILTER_NEAREST,
  Layer,
  Mat4,
  PIXELFORMAT_RGBA8,
  type RenderComponent,
  RenderTarget,
  type ShaderMaterial,
  Texture,
} from 'playcanvas'
import { rearRadius } from '../simulation/motorcycle.ts'

// The shadow camera lives in the nose of the bike. Store depth in metres
// split over two bytes, including on devices without float render targets.
export function projector(app: AppBase) {
  const layer = new Layer({ name: 'Dipped beam casters' })
  app.scene.layers.insert(layer, 1)
  const node = new Entity('404 · projector')
  if (app.graphicsDevice.isWebGL2) {
    return {
      node,
      layer: layer.id,
      pass: 0,
      bind: () => {},
      fit: (root: Entity) => root.addChild(node),
      update: () => {},
    }
  }
  const map = new Texture(app.graphicsDevice, {
    name: 'Ducatij dipped beam',
    width: 512,
    height: 256,
    format: PIXELFORMAT_RGBA8,
    mipmaps: false,
    minFilter: FILTER_NEAREST,
    magFilter: FILTER_NEAREST,
    addressU: ADDRESS_CLAMP_TO_EDGE,
    addressV: ADDRESS_CLAMP_TO_EDGE,
  })
  const matrix = new Mat4()
  const target = new RenderTarget({ colorBuffer: map, depth: true, transientDepth: true })
  node.addComponent('camera', {
    priority: -10,
    renderTarget: target,
    layers: [layer.id],
    fov: 37,
    aspectRatioMode: ASPECT_MANUAL,
    aspectRatio: 2,
    clearColor: new Color(1, 1, 1, 1),
    nearClip: 0.086,
    farClip: 34,
  })
  const camera = node.camera
  if (!camera) throw new Error('Dipped beam unavailable')
  const pass = camera.setShaderPass('headlamp')
  function fit(root: Entity, body: Entity) {
    body.addChild(node)
    node.setLocalPosition(0, 0.866 - rearRadius, -1.709)
    node.setLocalEulerAngles(-3.1, 0, 0)
    for (const c of root.findComponents('render') as RenderComponent[]) {
      if (
        /^(Soi junction|Kerb and footpath · reflection|Folding barrier|Rail warning|Crossbucks and tracks)$/.test(
          c.entity.name,
        )
      )
        c.layers = [...c.layers, layer.id]
    }
  }
  app.on('destroy', () => {
    target.destroy()
    map.destroy()
  })
  return {
    node,
    pass,
    layer: layer.id,
    fit,
    bind(material: ShaderMaterial) {
      material.setParameter('beamDepth', map)
      material.setParameter('beamMatrix', matrix.data)
    },
    update() {
      matrix.mul2(camera.projectionMatrix, camera.viewMatrix)
    },
  }
}

export const beamWGSL = `
var beamDepth: texture_2d<f32>;
var beamDepthSampler: sampler;
uniform beamMatrix: mat4x4f;
fn beamVisible(uv: vec2f, d: f32) -> f32 {
  let encoded = textureSampleLevel(beamDepth, beamDepthSampler, uv, 0.0).rg;
  return step(d, dot(encoded, vec2f(63.75, 0.25)));
}
fn headlight(p: vec3f) -> f32 {
  let point = uniform.beamMatrix * vec4f(p, 1.0);
  let d = point.w;
  if (d < 0.09 || d > 34.0) { return 0.0; }
  let q = point.xy / d;
  if (max(abs(q.x), abs(q.y)) >= 1.0) { return 0.0; }
  let x = abs(q.x);
  let core = (1.0 - smoothstep(0.16, 0.76, x)) * (1.0 - smoothstep(0.15, 0.83, abs(q.y)));
  let dipped = (1.0 - smoothstep(0.161, 0.389, q.y)) * (1.0 - smoothstep(0.49, 1.0, x)) * (1.0 - smoothstep(0.63, 1.0, -q.y));
  let falloff = smoothstep(0.096, 0.754, d) * (1.0 - smoothstep(24.0, 34.0, d)) / (1.0 + 0.0048 * d * d);
  let uv = q*vec2f(0.5,-0.5)+0.5;
  let bias = d - 0.048 - 0.0041 * d;
  let s = vec2f(0.00154, 0.00309) * (1.0 + 0.36 * smoothstep(3.0, 21.0, d));
  let visible = 0.25 * (beamVisible(uv - s, bias) + beamVisible(uv + s, bias) + beamVisible(uv + vec2f(s.x, -s.y), bias) + beamVisible(uv + vec2f(-s.x, s.y), bias));
  return dipped * falloff * (0.23 + core) * (0.046 + 0.954 * visible);
}
`
