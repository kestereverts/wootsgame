import {
  type Application,
  BoundingBox,
  CULLFACE_NONE,
  Entity,
  Mesh,
  MeshInstance,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
  Vec3,
} from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { output } from './exposure.ts'

export function discharge(app: Application) {
  const n = 3600
  const mesh = new Mesh(app.graphicsDevice)
  const seeds: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const random = stream(speedrunSeed, 'discharge')
  for (let i = 0; i < n; i++) {
    const a = random(),
      b = random(),
      c = random()
    for (let j = 0; j < 4; j++) seeds.push(a, b, c)
    uv.push(-1, -1, 1, -1, 1, 1, -1, 1)
    const v = i * 4
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3)
  }
  mesh.setPositions(seeds)
  mesh.setUvs(0, uv)
  mesh.setIndices(indices)
  mesh.update()
  const material = new ShaderMaterial({
    uniqueName: 'Discharge',
    attributes: { aPosition: SEMANTIC_POSITION, aCorner: SEMANTIC_TEXCOORD0 },
    vertexGLSL: `
      attribute vec3 aPosition;
      attribute vec2 aCorner;
      uniform mat4 matrix_model;
      uniform mat4 matrix_view;
      uniform mat4 matrix_projection;
      uniform float dawnTime;
      uniform float fall;
      varying vec2 uv;
      varying vec3 tint;
      void main(){
        float phase=aPosition.z*6.283185;
        float age=mod(aPosition.y+.83*dawnTime,1.)*.84;
        float height=.83*age+4.905*age*age;
        float radius=.148*sqrt(aPosition.x)*(1.+age*(aPosition.x-.37));
        vec3 p=vec3(cos(phase)*radius,-height,sin(phase)*radius);
        vec4 v=matrix_view*matrix_model*vec4(p,1.);
        uv=aCorner;
        float angle=phase+dawnTime*4.;
        v.xy+=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*(aCorner*vec2(.02,.029));
        tint=mix(vec3(.71,.403,.108),vec3(1.,.823,.38),aPosition.y)*(.74+.26*sin(phase));
        gl_Position=height<=fall?matrix_projection*v:vec4(0.,2.,0.,1.);
      }`,
    fragmentGLSL: `
      ${output}
      varying vec2 uv;
      varying vec3 tint;
      void main(){
        float r=dot(uv,uv);
        if(r>1.) discard;
        gl_FragColor=vec4(displayLight(tint*tint*(1.64-.48*r+.22*uv.y)),1.);
      }`,
  })
  material.cull = CULLFACE_NONE
  material.update()
  const flow = new Entity('Pouring grain')
  const mi = new MeshInstance(mesh, material)
  mi.setCustomAabb(new BoundingBox(new Vec3(0, -1.7, 0), new Vec3(0.48, 2, 0.48)))
  flow.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false })
  app.root.addChild(flow)
  app.on('destroy', () => material.destroy())
  return (position: Vec3, progress: number, active: boolean, warm: boolean) => {
    flow.enabled = warm || active
    if (!flow.enabled) return
    if (warm) flow.setPosition(19, 2, 43)
    else flow.setPosition(position)
    material.setParameter('fall', warm ? 0 : Math.max(0.1, position.y - 1.11 - 1.47 * progress))
  }
}
