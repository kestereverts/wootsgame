import {
  type AppBase,
  BLEND_NORMAL,
  BoundingBox,
  CULLFACE_NONE,
  Mesh,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
  Vec3,
} from 'playcanvas'
import { elevation } from '../simulation/streets.ts'
import { draw, only } from '../world/mesh.ts'
import { projection } from '../world/projection.ts'

const limit = 30 * 2 + 11 + 9
export function contacts(app: AppBase, detail: number) {
  const material = new ShaderMaterial({
    uniqueName: 'KerbContact',
    attributes: { position: SEMANTIC_POSITION, footprint: SEMANTIC_TEXCOORD0 },
    vertexGLSL: `
   attribute vec3 position;
   attribute vec3 footprint;
   uniform mat4 matrix_viewProjection;
   varying vec3 v;
   void main(){
    gl_Position=matrix_viewProjection * vec4(position,1.);
    v=footprint;
   }`,
    fragmentGLSL: `
   varying vec3 v;
   void main(){
    float distance=length(v.xy);
    float wheel=length(max(abs(v.xy)-vec2(.31,.56),0.)*vec2(1.46,2.28));
    float opacity=v.z>0.?v.z*(1.-smoothstep(.0,1.,distance)):-v.z*(1.-smoothstep(.0,1.,wheel));
    gl_FragColor=vec4(.003,.004,.008,opacity);
   }`,
    vertexWGSL: `
   attribute position: vec3f;
   attribute footprint: vec3f;
${projection}
   varying v: vec3f;
   @vertex
   fn vertexMain(input: VertexInput) -> VertexOutput {
     var output: VertexOutput;
    output.position = projectRelative(position - uniform.view_position);
    output.v = footprint;
     return output;
   }`,
    fragmentWGSL: `
   varying v: vec3f;
   @fragment
   fn fragmentMain(input: FragmentInput) -> FragmentOutput {
     var output: FragmentOutput;
    let distance = length(v.xy);
    let wheel = length(max(abs(v.xy) - vec2f(0.31, 0.56), vec2f(0.0)) * vec2f(1.46, 2.28));
    let opacity = select(-v.z * (1.0 - smoothstep(0.0, 1.0, wheel)), v.z * (1.0 - smoothstep(0.0, 1.0, distance)), v.z > 0.0);
    output.color = vec4f(0.003, 0.004, 0.008, opacity);
     return output;
   }`,
  })
  material.blendType = BLEND_NORMAL
  material.depthWrite = false
  material.cull = CULLFACE_NONE
  material.update()
  const vertices = new Float32Array(limit * 12)
  const uv = new Float32Array(limit * 12)
  const indices: number[] = []
  for (let i = 0; i < limit * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  const mesh = new Mesh(app.graphicsDevice)
  mesh.clear(true, false)
  mesh.setPositions(vertices)
  mesh.setUvs(0, uv, 3)
  mesh.setIndices(indices)
  mesh.update()
  const group = draw(app, 'Contact under feet and axles', mesh, material, false)
  only(group, detail)
  const item = group.render?.meshInstances[0]
  if (!item) throw new Error('Empty contact buffer')
  item.cull = false
  item.setCustomAabb(new BoundingBox(new Vec3(320, 2, 43), new Vec3(509, 82, 482)))
  app.on('destroy', () => material.destroy())
  let cursor = 0
  function place(
    x: number,
    y: number,
    z: number,
    h: number,
    w: number,
    d: number,
    alpha: number,
    normal?: Vec3,
  ) {
    const c = Math.cos(h),
      s = Math.sin(h)
    for (let i = 0; i < 4; i++) {
      const u = i < 2 ? 1 : -1,
        v = i === 0 || i === 3 ? 1 : -1
      const px = x + w * c * u - d * s * v,
        pz = z + w * s * u + d * c * v
      vertices[cursor] = px
      uv[cursor++] = u
      const rise = normal ? ((x - px) * normal.x + (z - pz) * normal.z) / normal.y : 0
      vertices[cursor] = y + (alpha > 0 ? rise : elevation(px, pz))
      uv[cursor++] = v
      vertices[cursor] = pz
      uv[cursor++] = alpha
    }
  }
  function submit() {
    if (cursor > vertices.length) throw new Error('Contact batch overflow')
    group.enabled = cursor > 0
    if (cursor) {
      mesh.setPositions(vertices)
      mesh.setUvs(0, uv, 3)
      mesh.update(undefined, false)
      const range = mesh.primitive[0]
      if (range) range.count = cursor / 2
    }
    cursor = 0
  }
  return { place, submit }
}
export type Contacts = ReturnType<typeof contacts>
