import {
  type AppBase,
  BLEND_NORMAL,
  BoundingBox,
  CULLFACE_NONE,
  Entity,
  Mesh,
  MeshInstance,
  SHADERLANGUAGE_WGSL,
  ShaderChunks,
  StandardMaterial,
  Vec3,
} from 'playcanvas'
import type { View } from '../simulation/harvest.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'

export function chaff(app: AppBase, layer: number) {
  const mesh = new Mesh(app.graphicsDevice)
  const seeds: number[] = [],
    corners: number[] = [],
    indices: number[] = []
  const random = stream(speedrunSeed, 'straw')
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
  const chunks = material.getShaderChunks(SHADERLANGUAGE_WGSL)
  const transform = ShaderChunks.get(app.graphicsDevice, SHADERLANGUAGE_WGSL).get('transformVS')
  if (!transform?.includes('return posW;')) throw new Error('Unsupported chaff transform')
  const varyings = 'varying particleUV: vec2f;\nvarying opacity: f32;\nvarying straw: f32;\n'
  chunks.set(
    'transformVS',
    varyings +
      `
      var<private> particleUV: vec2f;
      var<private> opacity: f32;
      var<private> straw: f32;
      uniform matrix_view: mat4x4f;
      uniform dawnTime: f32;
      uniform amount: f32;
` +
      transform.replace(
        'return posW;',
        `
        let phase = localPos.z * 6.283;
        straw = step(0.24, fract(localPos.x * 23.0));
        let age = fract(localPos.y + uniform.dawnTime * (0.43 + 0.17 * localPos.z + straw * 0.48));
        var p = vec3f((localPos.x - 0.5) * (3.1 + 3.0 * age), 0.74, 5.48 + age * (4.0 + localPos.z));
        p.x += sin(phase + age * 2.7) * age;
        p.y += mix(0.26 + age * (0.13 + 1.6 * localPos.z), age * (1.9 * localPos.z - 2.95 * age), straw);

        particleUV = vertex_color.xy * 2.0 - 1.0;
        let angle = phase + uniform.dawnTime * 3.0;
        let halfSize = mix(vec2f(0.51 + 1.29 * age), vec2f(0.036, 0.008), straw);
        let offset = mat2x2f(cos(angle), sin(angle), -sin(angle), cos(angle)) * (particleUV * halfSize);
        posW = modelMatrix * vec4f(p, 1.0);
        posW = vec4f(posW.xyz + (vec3f(offset, 0.0) * mat3x3f(uniform.matrix_view[0].xyz, uniform.matrix_view[1].xyz, uniform.matrix_view[2].xyz)), posW.w);
        opacity = uniform.amount * smoothstep(0.0, 0.11, age) * (1.0 - smoothstep(0.24, 1.0, age)) * mix(0.054, 0.87, straw);
        return posW;`,
      ),
  )
  chunks.set(
    'litUserMainEndVS',
    'output.particleUV = particleUV; output.opacity = opacity; output.straw = straw;',
  )
  chunks.set('litUserDeclarationPS', varyings)
  chunks.set(
    'opacityPS',
    `
      fn getOpacity() {
        dAlpha = opacity * mix(exp(-dot(particleUV, particleUV) * 4.3), 1.0, straw);
      }`,
  )
  chunks.set(
    'endPS',
    `
    let sun = clamp(dAtten * 4.24, 0.0, 1.0);
    var dust = mix(vec3f(0.104, 0.069, 0.042), vec3f(0.86, 0.43, 0.115), sun);
    dust += straw * vec3f(1.0, 0.616, 0.213) * (0.17 + sun * 1.63);
    output.color = vec4f(gammaCorrectOutput(toneMap(dust)), output.color.a);`,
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
