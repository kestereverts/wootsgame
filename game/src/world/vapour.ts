import {
  type AppBase,
  BLEND_NORMAL,
  CULLFACE_NONE,
  type Entity,
  Mesh,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
} from 'playcanvas'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { output } from './exposure.ts'
import { draw, only, type Point } from './mesh.ts'
import { projection } from './projection.ts'

export function vapour(
  app: AppBase,
  parent: Entity,
  layer: number,
  sources: Point[],
  flow: Point,
  tint: Point,
  steam = false,
) {
  if (app.graphicsDevice.isWebGL2) return () => {}
  const mesh = new Mesh(app.graphicsDevice)
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const random = stream(speedrunSeed, 'condensation')
  for (const source of sources) {
    for (let i = 0; i < 16; i++) {
      const offset = xyz.length / 3,
        phase = (i + random()) / 16,
        curl = random()
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        xyz.push(...source)
        uv.push(x, y, phase, curl)
      }
      indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
    }
  }
  mesh.setPositions(xyz)
  mesh.setUvs(0, uv, 4)
  mesh.setIndices(indices)
  mesh.update()
  mesh.aabb.halfExtents.addScalar(steam ? 5 : 3)
  const material = new ShaderMaterial({
    uniqueName: 'Condensation',
    attributes: { origin: SEMANTIC_POSITION, seed: SEMANTIC_TEXCOORD0 },
    vertexWGSL:
      projection +
      `
    attribute origin: vec3f;
    attribute seed: vec4f;
    uniform matrix_model: mat4x4f;
    uniform flow: vec3f;
    uniform vapourClock: vec2f;
    varying veil: vec4f;
    @vertex
    fn vertexMain(input: VertexInput) -> VertexOutput {
      var output: VertexOutput;
      let t = uniform.vapourClock.x;
      let age = fract(t*(0.51+0.19*seed.w)+seed.z);
      let phase = seed.w*6.283 + age*4.4;
      let drift = age*vec3f(sin(phase+t),0.42*seed.w,cos(phase-0.8*t));
      var local = origin+age*uniform.flow+drift*(0.13+0.27*age);
      ${
        steam
          ? `let roll = smoothstep(0.08,0.93,age);
      local.x -= sign(origin.x)*roll*(1.82+0.42*sin(phase+t));
      local.z += roll*0.41*cos(phase+1.4*t);`
          : ''
      }
      let offset = relativePoint(uniform.matrix_model,local);
      let size = ${steam ? 1.78 : 1.0} * (0.093 + age*0.52)*(0.73+0.54*seed.w);
      let view = uniform.matrix_view3*offset+vec3f(seed.xy*size*vec2f(1,1.31),0);
      output.position = uniform.matrix_projection * vec4f(view,1);
      let fade = smoothstep(0.0,0.12,age)*(1.0-smoothstep(0.28,1.0,age));
      output.veil = vec4f(seed.xy,phase,fade*uniform.vapourClock.y*(1.0-smoothstep(${steam ? '35.0,85.0' : '23.0,59.0'},length(offset))));
      return output;
    }`,
    fragmentWGSL:
      output +
      `
    uniform tint: vec3f;
    varying veil: vec4f;
    @fragment
    fn fragmentMain(input: FragmentInput) -> FragmentOutput {
      var output: FragmentOutput;
      let q = veil.xy+vec2f(0.15*sin(veil.z+5.0*veil.y),0.12*cos(4.0*veil.x-veil.z));
      let puff = max(0.0,1.0-dot(q,q));
      output.color=vec4f(displayLight(uniform.tint),puff*puff*veil.w);
      return output;
    }`,
  })
  const clock = new Float32Array(2)
  material.setParameter('flow', flow)
  material.setParameter('tint', tint)
  material.setParameter('vapourClock', clock)
  material.cull = CULLFACE_NONE
  material.blendType = BLEND_NORMAL
  material.depthWrite = false
  material.update()
  const entity = draw(app, 'Condensation', mesh, material, false)
  only(entity, layer)
  entity.reparent(parent)
  app.on('destroy', () => material.destroy())
  return (time: number, strength: number) => {
    entity.enabled = strength > 0
    clock[0] = time
    clock[1] = strength
  }
}
