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

const saloon = `
  if (aPosition.z < 0.39) {
    var section = uniform.frontFrame;
    if (aPosition.z>0.195) { section = uniform.tailFrame; }
    let station = fract(aPosition.z/0.195);
    let z = select(-9.85+station*9.24,0.5+station*6.4,aPosition.z>0.195);
    let p = vec3f(1.95*aPosition.x-0.975+0.12*sin(pos.z),0.67+1.31*aPosition.y+0.09*sin(pos.x),z);
    offset = (section*vec4f(p,1.0)).xyz-uniform.view_position;
    let across = dot(uniform.sunVector,section[0].xyz);
    let path = (1.24-sign(across)*p.x)/max(abs(across),0.08);
    let above = p.y+dot(uniform.sunVector,section[1].xyz)*path;
    let pane = smoothstep(0.73,1.08,above)*(1.0-smoothstep(1.72,2.1,above));
    strength = (0.08+pane*1.83)*smoothstep(0.16,0.56,abs(across));
    size = 0.002+0.004*aPosition.y;
  }
`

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
     ${city ? 'uniform frontFrame: mat4x4f;\nuniform tailFrame: mat4x4f;' : ''}
     varying uv: vec2f;
     varying glow: f32;
     @vertex
     fn vertexMain(input: VertexInput) -> VertexOutput {
       var output: VertexOutput;
       output.uv = aCorner;
       let pos = aPosition * 26.0 + vec3f(0.32 * uniform.dawnTime, 0.31 * sin(uniform.dawnTime + aPosition.x * 60.0), 0.14 * uniform.dawnTime);
       var offset = (fract((pos - uniform.view_position + 13.0) / 26.0) * 26.0) - 13.0;
       var size = 0.005 + 0.023*aPosition.y;
       var strength = 1.0;
       ${city ? saloon : ''}
       let d = length(offset);
       let bright = max(0.0, dot(offset/max(0.001,d), uniform.sunVector));
       output.glow = (0.10 + 0.85 * pow(bright, 4.0)) * smoothstep(0.8, 2.0, d) * (1.0 - smoothstep(8.0, 13.0, d));
       output.glow *= strength*(0.7 + 0.3 * sin(1.7 * uniform.dawnTime + pos.x));
       var v = uniform.matrix_view * vec4f(uniform.view_position + offset, 1.0);
       v = vec4f(v.xy + (aCorner * size), v.zw);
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
  instance.setCustomAabb(new BoundingBox(new Vec3(), new Vec3(1000, 600, 600)))
  app.root.addChild(entity)
  app.on('destroy', () => material.destroy())
  return material
}
