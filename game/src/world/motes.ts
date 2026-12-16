import {
  type AppBase,
  BLEND_ADDITIVE,
  BoundingBox,
  Entity,
  Mesh,
  MeshInstance,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
  Vec3,
} from 'playcanvas'

// One batch of depth-tested pollen. Wrap a stationary volume around the camera
// in world space so the specks have parallax without following the screen.
export function motes(app: AppBase, sun: Float32Array, city: boolean, layer: number, display: string) {
  const mesh = new Mesh(app.graphicsDevice)
  const points: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  let seed = 127
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < (city ? 400 : 900); i++) {
    const x = rnd(),
      y = rnd(),
      z = rnd()
    for (let j = 0; j < 4; j++) points.push(x, y, z)
    uv.push(-1, -1, 1, -1, 1, 1, -1, 1)
    const a = i * 4
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
  }
  mesh.setPositions(points)
  mesh.setUvs(0, uv)
  mesh.setIndices(indices)
  mesh.update()
  const material = new ShaderMaterial({
    uniqueName: 'Pollen',
    attributes: { aPosition: SEMANTIC_POSITION, aCorner: SEMANTIC_TEXCOORD0 },
    vertexWGSL: `
     attribute aPosition: vec3f;
     attribute aCorner: vec2f;
     uniform matrix_view: mat4x4f;
     uniform matrix_projection: mat4x4f;
     uniform view_position: vec3f;
     uniform sunVector: vec3f;
     uniform dawnTime: f32;
     varying uv: vec2f;
     varying glow: f32;
     @vertex
     fn vertexMain(input: VertexInput) -> VertexOutput {
       var output: VertexOutput;
       output.uv = aCorner;
       let pos = aPosition * 26.0 + vec3f(0.32 * uniform.dawnTime, 0.31 * sin(uniform.dawnTime + aPosition.x * 60.0), 0.14 * uniform.dawnTime);
       let offset = (fract((pos - uniform.view_position + 13.0) / 26.0) * 26.0) - 13.0;
       let d = length(offset);
       let bright = max(0.0, dot(normalize(offset), uniform.sunVector));
       output.glow = (0.10 + 0.85 * pow(bright, 4.0)) * smoothstep(0.8, 2.0, d) * (1.0 - smoothstep(8.0, 13.0, d));
       output.glow *= 0.7 + 0.3 * sin(1.7 * uniform.dawnTime + pos.x);
       var v = uniform.matrix_view * vec4f(uniform.view_position + offset, 1.0);
       v = vec4f(v.xy + (aCorner * (0.005 + 0.023 * aPosition.y)), v.zw);
       output.position = uniform.matrix_projection * v;
       return output;
     }`,
    fragmentWGSL: `
     ${display}
     varying uv: vec2f;
     varying glow: f32;
     @fragment
     fn fragmentMain(input: FragmentInput) -> FragmentOutput {
       var output: FragmentOutput;
       let d = dot(uv, uv);
       var light = vec3f(1.0, 0.79, 0.4) * glow * (exp(-10.0 * d) + 0.14 * exp(-3.0 * d));
       output.color = vec4f(displayLight(light), 1.0);
       return output;
     }`,
  })
  material.blendType = BLEND_ADDITIVE
  material.depthWrite = false
  material.setParameter('sunVector', sun)
  material.update()
  const entity = new Entity('Pollen')
  const instance = new MeshInstance(mesh, material)
  entity.addComponent('render', {
    meshInstances: [instance],
    castShadows: false,
    receiveShadows: false,
    layers: [layer],
  })
  instance.setCustomAabb(new BoundingBox(new Vec3(), new Vec3(600, 600, 600)))
  app.root.addChild(entity)
  app.on('destroy', () => material.destroy())
  return entity
}
