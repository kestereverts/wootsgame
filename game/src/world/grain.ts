import {
  type AppBase,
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

export function discharge(app: AppBase) {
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

      varying vec2 uv;
      varying vec3 tint;
      void main(){
        float r=dot(uv,uv);
        if(r>1.) discard;
        gl_FragColor=vec4(tint*(1.17-.24*r+.11*uv.y),1.);
      }`,
    vertexWGSL: `
      attribute aPosition: vec3f;
      attribute aCorner: vec2f;
      uniform matrix_model: mat4x4f;
      uniform matrix_view: mat4x4f;
      uniform matrix_projection: mat4x4f;
      uniform dawnTime: f32;
      uniform fall: f32;
      varying uv: vec2f;
      varying tint: vec3f;
      @vertex
      fn vertexMain(input: VertexInput) -> VertexOutput {
        var output: VertexOutput;
        let phase = aPosition.z * 6.283185;
        let age = fract(aPosition.y + 0.83 * uniform.dawnTime) * 0.84;
        let height = 0.83 * age + 4.905 * age * age;
        let radius = 0.148 * sqrt(aPosition.x) * (1.0 + age * (aPosition.x - 0.37));
        let p = vec3f(cos(phase) * radius, -height, sin(phase) * radius);
        var v = uniform.matrix_view * uniform.matrix_model * vec4f(p, 1.0);
        output.uv = aCorner;
        let angle = phase + uniform.dawnTime * 4.0;
        v = vec4f(v.xy + (mat2x2f(cos(angle), sin(angle), -sin(angle), cos(angle)) * (aCorner * vec2f(0.02, 0.029))), v.zw);
        output.tint = mix(vec3f(0.71, 0.403, 0.108), vec3f(1.0, 0.823, 0.38), aPosition.y) * (0.74 + 0.26 * sin(phase));
        output.position = select(vec4f(0.0, 2.0, 0.0, 1.0), uniform.matrix_projection * v, height <= uniform.fall);
        return output;
      }`,
    fragmentWGSL: `
      ${output}
      varying uv: vec2f;
      varying tint: vec3f;
      @fragment
      fn fragmentMain(input: FragmentInput) -> FragmentOutput {
        var output: FragmentOutput;
        let r = dot(uv, uv);
        if (r > 1.0) { discard; }
        output.color = vec4f(displayLight(tint * tint * (1.64 - 0.48 * r + 0.22 * uv.y)), 1.0);
        return output;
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
