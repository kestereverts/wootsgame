import {
  ADDRESS_CLAMP_TO_EDGE,
  type AppBase,
  Color,
  Entity,
  GAMMA_NONE,
  Layer,
  PIXELFORMAT_RGBA16F,
  PIXELFORMAT_SRGBA8,
  PROJECTION_ORTHOGRAPHIC,
  RENDERTARGET_ORIGIN_TOP,
  type RenderComponent,
  RenderTarget,
  type ShaderMaterial,
  Texture,
  TONEMAP_NONE,
} from 'playcanvas'

// The two sides of the street are nearly planar. Draw each façade strip once
// and intersect the reflected ray with its plane at the shading point.
const halfWidth = 36,
  height = 24,
  pixels = 672
export function reflections(app: AppBase, root: Entity) {
  const layer = new Layer({ name: 'Street reflections' })
  app.scene.layers.insert(layer, 1)
  const device = app.graphicsDevice
  const hdr = device.textureHalfFloatRenderable
  function strip(side: number) {
    const map = new Texture(device, {
      name: side < 0 ? 'West frontage' : 'East frontage',
      width: pixels,
      height: (pixels * height) / (2 * halfWidth),
      addressU: ADDRESS_CLAMP_TO_EDGE,
      addressV: ADDRESS_CLAMP_TO_EDGE,
      format: hdr ? PIXELFORMAT_RGBA16F : PIXELFORMAT_SRGBA8,
      mipmaps: true,
    })
    const target = new RenderTarget({ colorBuffer: map, depth: true, origin: RENDERTARGET_ORIGIN_TOP })
    const camera = new Entity(map.name)
    camera.addComponent('camera', {
      priority: -8,
      layers: [layer.id],
      renderTarget: target,
      projection: PROJECTION_ORTHOGRAPHIC,
      orthoHeight: height * 0.5,
      nearClip: 0.1,
      farClip: 48,
      toneMapping: TONEMAP_NONE,
      clearColor: new Color(0.018, 0.035, 0.065, 1),
    })
    if (camera.camera && hdr) camera.camera.gammaCorrection = GAMMA_NONE
    camera.setLocalEulerAngles(0, -side * 90, 0)
    root.addChild(camera)
    app.on('destroy', () => {
      target.destroy()
      map.destroy()
    })
    return { map, camera }
  }
  const left = strip(-1),
    right = strip(1)
  const centre = new Float32Array(2)
  function collect() {
    for (const c of root.findComponents('render') as RenderComponent[]) {
      if (
        /^(Shop houses|The night market|Festival lanterns|Pratunam · silk arcade) · reflection$|^(Rooftop print|Wat at night|Fried chicken|Chao Phraya · illuminated stays)$/.test(
          c.entity.name,
        )
      )
        c.layers = [...c.layers, layer.id]
    }
  }
  function bind(mat: ShaderMaterial) {
    mat.setParameter('westShops', left.map)
    mat.setParameter('eastShops', right.map)
    mat.setParameter('storefront', centre)
  }
  function update(s: number) {
    const step = pixels / (halfWidth * 2)
    const z = -Math.round(s * step) / step
    centre[0] = z
    centre[1] = Math.min(1, Math.max(0, Math.min((s - 6145) / 32, (6700 - s) / 32)))
    left.camera.setLocalPosition(-9.8, height * 0.5, z)
    right.camera.setLocalPosition(9.8, height * 0.5, z)
  }
  return { collect, bind, update }
}

export const parallax = `
var westShops: texture_2d<f32>;
var westShopsSampler: sampler;
var eastShops: texture_2d<f32>;
var eastShopsSampler: sampler;
uniform storefront: vec2f;
fn surroundings(p: vec3f, r: vec3f, rough: f32) -> vec3f {
  let dir = normalize(r);
  let side = select(1.0, -1.0, dir.x < 0.0);
  let t = max(0.3, (17.4 - side * p.x) / max(0.001, abs(dir.x)));
  let hit = vec2f((p.z - uniform.storefront.x + dir.z * t) * side, p.y + dir.y * t);
  var uv = vec2f(0.5 + hit.x/${halfWidth * 2}.0,1.0-hit.y/${height}.0);
  let night = sky(dir) * 0.67;
  var base = mix(vec3f(0.021, 0.027, 0.039), night, smoothstep(-0.17, 0.13, dir.y));
  let horizon = 1.0 - smoothstep(0.0, 0.32, abs(dir.y));
  base += horizon * (vec3f(0.039, 0.058, 0.094) + neon(p + dir * 16.0) * 0.037);
  let fade = (1.0 - smoothstep(0.37, 0.5, abs(uv.x - 0.5))) * (1.0 - smoothstep(0.42, 0.51, abs(uv.y - 0.5)));
  let level = clamp(log2(1.0 + t * 13.0 * rough * rough), 0.0, 7.0);
  let shop = select(textureSampleLevel(eastShops, eastShopsSampler, uv, level).rgb, textureSampleLevel(westShops, westShopsSampler, uv, level).rgb, side < 0.0);
  let under = viaductCover(-p.z);
  var city = mix(base, shop, fade * (1.0 - 0.41 * under));
  let high = p + dir * (7.75 - p.y) / max(0.01, dir.y);
  let section = abs(centre(high.z + (select(2890.0, 2530.0, -p.z < 2840.0)), 8.0));
  let gap = 1.0 - smoothstep(0.05, 0.17 + rough * 3.0, section);
  let deck = mix(vec3f(0.029, 0.023, 0.021), vec3f(3.9, 1.71, 0.387), gap / (1.0 + 8.0 * rough));
  city = mix(city, deck, under * smoothstep(0.04, 0.31, dir.y));
  city += fixtures(p, dir, rough) * (1.0 - under);
  return mix(city, city * vec3f(0.681, 0.756, 0.817), uniform.storefront.y);
}
`
