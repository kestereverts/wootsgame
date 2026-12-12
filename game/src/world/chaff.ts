import {
  type Application,
  BLEND_NORMAL,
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
import type { View } from '../simulation/harvest.ts'
import { campaignSeed, stream } from '../simulation/random.ts'

export function chaff(app: Application, layer: number) {
  const mesh = new Mesh(app.graphicsDevice)
  const seeds: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const random = stream(campaignSeed, 'straw')
  for (let i = 0; i < 320; i++) {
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
    uniqueName: 'HarvestDust',
    attributes: { aPosition: SEMANTIC_POSITION, aCorner: SEMANTIC_TEXCOORD0 },
    vertexGLSL: `
      attribute vec3 aPosition;
      attribute vec2 aCorner;
      uniform mat4 matrix_model;
      uniform mat4 matrix_view;
      uniform mat4 matrix_projection;
      uniform float dawnTime;
      uniform float amount;
      varying vec2 uv;
      varying float opacity;
      varying float straw;
      void main(){
        float phase=aPosition.z*6.283;
        straw=step(.24,fract(aPosition.x*23.));
        float age=fract(aPosition.y+dawnTime*(.43+.17*aPosition.z+straw*.48));
        vec3 p=vec3((aPosition.x-.5)*(3.1+3.*age),.74,5.48+age*(4.+aPosition.z));
        p.x+=sin(phase+age*2.7)*age;
        p.y+=mix(.26+age*(.13+1.6*aPosition.z),age*(1.9*aPosition.z-2.95*age),straw);
        vec4 v=matrix_view*matrix_model*vec4(p,1.);
        uv=aCorner;
        float angle=phase+dawnTime*3.;
        vec2 halfSize=mix(vec2(.63+1.74*age),vec2(.036,.008),straw);
        v.xy+=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*(aCorner*halfSize);
        opacity=amount*smoothstep(0.,.11,age)*(1.-smoothstep(.24,1.,age))*mix(.088,.77,straw);
        gl_Position=matrix_projection*v;
      }`,
    fragmentGLSL: `
      varying vec2 uv;
      varying float opacity;
      varying float straw;
      void main(){
        float alpha=opacity*mix(exp(-dot(uv,uv)*3.3),1.,straw);
        gl_FragColor=vec4(vec3(1.,.809,.443),alpha);
      }`,
  })
  material.cull = CULLFACE_NONE
  material.blendType = BLEND_NORMAL
  material.depthWrite = false
  material.update()
  const entity = new Entity('Chaff')
  const mi = new MeshInstance(mesh, material)
  mi.setCustomAabb(new BoundingBox(new Vec3(0, 1.3, 8), new Vec3(8, 5, 6)))
  entity.addComponent('render', {
    meshInstances: [mi],
    layers: [layer],
    castShadows: false,
    receiveShadows: false,
  })
  app.root.addChild(entity)
  app.on('destroy', () => material.destroy())
  let amount = 0
  return (run: View, dt: number, menu: boolean) => {
    if (run.phase === 'ready') amount = 0
    const emitting = run.lastCut > 0 && run.ticks - run.lastCut < 20
    const target = menu ? 0.46 : emitting ? 1 : 0
    amount += (target - amount) * (1 - Math.exp(-dt * 4))
    entity.enabled = amount > 0.002
    entity.setPosition(run.x, run.suspension.lift - 3.7 * run.suspension.pitch, run.z)
    entity.setEulerAngles(0, (-run.heading * 180) / Math.PI, 0)
    material.setParameter('amount', amount)
  }
}
