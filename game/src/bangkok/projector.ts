import {
  ADDRESS_CLAMP_TO_EDGE,
  type Application,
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
export function projector(app: Application) {
  const layer = new Layer({ name: 'Dipped beam casters' })
  app.scene.layers.insert(layer, 1)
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
  const target = new RenderTarget({ colorBuffer: map, depth: true })
  const node = new Entity('404 · projector')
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
        /^Traffic · .* · water$|^(Median|Soi junction|Kerb and footpath|Folding barrier|Crossbucks and tracks|Stainless coach)$/.test(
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

export const beamGLSL = `
uniform sampler2D beamDepth;
uniform mat4 beamMatrix;
float beamVisible(vec2 uv,float d){
  vec2 encoded=texture2D(beamDepth,uv).rg;
  return step(d,dot(encoded,vec2(63.75,.25)));
}
float headlight(vec3 p){
  vec4 point=beamMatrix*vec4(p,1.);
  float d=point.w;
  if(d<.09||d>34.)return 0.;
  vec2 q=point.xy/d;
  if(max(abs(q.x),abs(q.y))>=1.)return 0.;
  float x=abs(q.x);
  float core=(1.-smoothstep(.16,.76,x))*(1.-smoothstep(.15,.83,abs(q.y)));
  float dipped=(1.-smoothstep(.161,.389,q.y))*(1.-smoothstep(.49,1.,x))*(1.-smoothstep(.63,1.,-q.y));
  float falloff=smoothstep(.096,.754,d)*(1.-smoothstep(24.,34.,d))/(1.+.0048*d*d);
  vec2 uv=getGrabScreenPos(point);
  float bias=d-.048-.0041*d;
  vec2 s=vec2(.00154,.00309)*(1.+.36*smoothstep(3.,21.,d));
  float visible=.25*(beamVisible(uv-s,bias)+beamVisible(uv+s,bias)+beamVisible(uv+vec2(s.x,-s.y),bias)+beamVisible(uv+vec2(-s.x,s.y),bias));
  return dipped*falloff*(.23+core)*(.046+.954*visible);
}
`
