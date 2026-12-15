import {
  ADDRESS_CLAMP_TO_EDGE,
  type Application,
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
export function reflections(app: Application, root: Entity) {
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
uniform sampler2D westShops;
uniform sampler2D eastShops;
uniform vec2 storefront;
vec3 surroundings(vec3 p,vec3 r,float rough){
  vec3 dir=normalize(r);
  float side=dir.x<0.?-1.:1.;
  float t=max(.3,(17.4-side*p.x)/max(.001,abs(dir.x)));
  vec2 hit=vec2((p.z-storefront.x+dir.z*t)*side,p.y+dir.y*t);
  vec2 uv=vec2(.5+hit.x/${halfWidth * 2}.,1.-hit.y/${height}.);
  vec3 night=sky(dir)*.67;
  vec3 base=mix(vec3(.021,.027,.039),night,smoothstep(-.17,.13,dir.y));
  float horizon=1.-smoothstep(.0,.32,abs(dir.y));
  base+=horizon*(vec3(.039,.058,.094)+neon(p+dir*16.)*.037);
  float fade=(1.-smoothstep(.37,.5,abs(uv.x-.5)))*(1.-smoothstep(.42,.51,abs(uv.y-.5)));
  float level=clamp(log2(1.+t*13.*rough*rough),.0,7.);
  vec3 shop=side<0.?texture2DLod(westShops,uv,level).rgb:texture2DLod(eastShops,uv,level).rgb;
  float under=viaductCover(-p.z);
  vec3 city=mix(base,shop,fade*(1.-.41*under));
  vec3 high=p+dir*(7.75-p.y)/max(.01,dir.y);
  float section=abs(centre(high.z+(-p.z<2840.?2530.:2890.),8.));
  float gap=1.-smoothstep(.05,.17+rough*3.,section);
  vec3 deck=mix(vec3(.029,.023,.021),vec3(3.9,1.71,.387),gap/(1.+8.*rough));
  city=mix(city,deck,under*smoothstep(.04,.31,dir.y));
  city+=fixtures(p,dir,rough)*(1.-under);
  return mix(city,city*vec3(.681,.756,.817),storefront.y);
}
`
