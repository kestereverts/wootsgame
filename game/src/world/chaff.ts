import {
  type Application,
  BLEND_NORMAL,
  BoundingBox,
  CULLFACE_NONE,
  Entity,
  Mesh,
  MeshInstance,
  SHADERLANGUAGE_GLSL,
  ShaderChunks,
  StandardMaterial,
  Vec3,
} from 'playcanvas'
import type { View } from '../simulation/harvest.ts'
import { campaignSeed, stream } from '../simulation/random.ts'

export function chaff(app: Application, layer: number) {
  const mesh = new Mesh(app.graphicsDevice)
  const seeds: number[] = [],
    corners: number[] = [],
    indices: number[] = []
  const random = stream(campaignSeed, 'straw')
  for (let i = 0; i < 320; i++) {
    const a = random(),
      b = random(),
      c = random()
    for (let j = 0; j < 4; j++) seeds.push(a, b, c)
    corners.push(0, 0, 0, 255, 255, 0, 0, 255, 255, 255, 0, 255, 0, 255, 0, 255)
    const v = i * 4
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3)
  }
  mesh.setPositions(seeds)
  mesh.setIndices(indices)
  mesh.setNormals(seeds.map((_, i) => (i % 3 === 1 ? 1 : 0)))
  mesh.setColors32(corners)
  mesh.update()
  const material = new StandardMaterial()
  material.name = 'Chaff'
  material.diffuseVertexColor = true
  material.twoSidedLighting = false
  material.shaderChunksVersion = '2.24'
  const chunks = material.getShaderChunks(SHADERLANGUAGE_GLSL)
  const transform = ShaderChunks.get(app.graphicsDevice, SHADERLANGUAGE_GLSL).get('transformVS')
  if (!transform?.includes('return posW;')) throw new Error('Unsupported chaff transform')
  const varyings = 'varying vec2 particleUV; varying float opacity; varying float straw;'
  chunks.set(
    'transformVS',
    varyings +
      `
      uniform mat4 matrix_view;
      uniform float dawnTime;
      uniform float amount;
  ` +
      transform.replace(
        'return posW;',
        `
        float phase=localPos.z*6.283;
        straw=step(.24,fract(localPos.x*23.));
        float age=fract(localPos.y+dawnTime*(.43+.17*localPos.z+straw*.48));
        vec3 p=vec3((localPos.x-.5)*(3.1+3.*age),.74,5.48+age*(4.+localPos.z));
        p.x+=sin(phase+age*2.7)*age;
        p.y+=mix(.26+age*(.13+1.6*localPos.z),age*(1.9*localPos.z-2.95*age),straw);

        particleUV=vertex_color.xy*2.-1.;
        float angle=phase+dawnTime*3.;
        vec2 halfSize=mix(vec2(.51+1.29*age),vec2(.036,.008),straw);
        vec2 offset=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*(particleUV*halfSize);
        posW=modelMatrix*vec4(p,1.);
        posW.xyz+=vec3(offset,0.)*mat3(matrix_view);
        opacity=amount*smoothstep(0.,.11,age)*(1.-smoothstep(.24,1.,age))*mix(.054,.87,straw);
        return posW;`,
      ),
  )
  chunks.set('litUserDeclarationPS', varyings)
  chunks.set(
    'opacityPS',
    `
      void getOpacity(){
        dAlpha=opacity*mix(exp(-dot(particleUV,particleUV)*4.3),1.,straw);
      }`,
  )
  chunks.set(
    'endPS',
    `
    float sun=clamp(dAtten*4.24,0.,1.);
    vec3 dust=mix(vec3(.104,.069,.042),vec3(.86,.43,.115),sun);
    dust+=straw*vec3(1.,.616,.213)*(.17+sun*1.63);
    gl_FragColor.rgb=gammaCorrectOutput(toneMap(dust));`,
  )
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
    receiveShadows: true,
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
