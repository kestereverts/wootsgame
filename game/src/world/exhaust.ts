import {
  type AppBase,
  BLEND_PREMULTIPLIED,
  BoundingBox,
  BoxGeometry,
  Entity,
  Mesh,
  MeshInstance,
  SEMANTIC_POSITION,
  ShaderMaterial,
  Vec3,
} from 'playcanvas'
import { hz, type View } from '../simulation/harvest.ts'
import { output } from './exposure.ts'

// March in stack space so the shock cells and flame tips retain their depth
// from the chase camera, which looks almost straight down the exhaust.
const vertex = `
  attribute aPosition: vec3f;
  uniform matrix_model: mat4x4f;
  uniform matrix_viewProjection: mat4x4f;
  uniform view_position: vec3f;
  varying entryPoint: vec3f;
  varying fromEye: vec3f;
  @vertex
  fn vertexMain(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;
    let p = aPosition + vec3f(0.0, 0.0, 2.9);
    let model = uniform.matrix_model;
    let world = model * vec4f(p, 1.0);
    let rotation = mat3x3f(model[0].xyz, model[1].xyz, model[2].xyz);
    output.entryPoint = p;
    output.fromEye = transpose(rotation) * (world.xyz - uniform.view_position);
    output.position = uniform.matrix_viewProjection * world;
    return output;
  }
`

const fragment = `
  ${output}
  varying entryPoint: vec3f;
  varying fromEye: vec3f;
  uniform jetParams: vec4f;

  fn fire(p: vec3f) -> vec4f {
    let time = uniform.jetParams.x;
    let z = p.z;
    let t = z / uniform.jetParams.y;
    let phase = z * 5.3 - time * 29.0;
    let eddy = sin(phase + 2.2 * p.x) + 0.48 * sin(phase * 2.31 + p.y * 6.0);
    let twist = vec2f(sin(phase * 0.72), cos(phase * 0.83 + eddy * 0.47));
    let bend = vec2f(uniform.jetParams.w * t * t, z * (0.057 * z - 0.25));
    let q = p.xy - bend - t * (0.055 + 0.19 * t) * twist;
    let flare = 1.0 + 0.38 * uniform.jetParams.z;
    let width = (0.108 + 0.39 * (1.0 - exp(-2.2 * z))) * flare;
    let shear = sin(11.0 * q.x + phase) * sin(9.0 * q.y - 0.61 * phase);
    let fringe = t + 0.093 * shear * t + 0.067 * eddy * t;
    let taper = 1.0 - 0.78 * smoothstep(0.34, 1.03, fringe);
    let r = length(q) / (width * taper);
    let cell = 0.5 + 0.5 * cos(10.3 * z - 0.66 * z * z + 0.34 * eddy);
    let heat = (1.0 - smoothstep(0.47, 1.04, fringe)) * (1.0 - smoothstep(0.9, 1.0, t));
    let edge = r + (0.21 * shear + 0.12 * eddy) * smoothstep(0.0, 0.4, t);
    let shell = (1.0 - smoothstep(0.55, 1.22, edge)) * heat;
    let inner = exp(-4.3 * r * r) * (1.0 - smoothstep(0.19, 0.78, t));
    let diamond = max(0.0, cell - 1.45 * r);
    let white = (inner * 0.7 + diamond * 2.5) * (1.0 - smoothstep(0.09, 0.59, t));
    let fork = length(q - width * vec2f(0.83 * eddy, 0.55 * twist.x)) / width;
    let tongue = (1.0 - smoothstep(0.035, 0.36, fork)) * smoothstep(0.22, 0.55, t) * heat;
    let glow = exp(-1.28 * r * r) * heat;
    let rim = glow * smoothstep(0.62, 1.13, edge);
    let light = vec3f(0.012, 0.095, 1.75) * (shell + 0.52 * glow)
              + vec3f(0.018, 1.04, 2.15) * (inner + 0.88 * tongue)
              + vec3f(0.49, 0.016, 1.1) * rim
              + vec3f(2.8, 3.65, 4.3) * white;
    return vec4f(light, shell + 0.56 * tongue);
  }

  @fragment
  fn fragmentMain(input: FragmentInput) -> FragmentOutput {
    var output: FragmentOutput;
    let ray = normalize(fromEye);
    let inv = select(vec3f(-1.0), vec3f(1.0), ray >= vec3f(0.0)) / max(abs(ray), vec3f(0.000001));
    let low = (vec3f(-1.5, -1.5, 0.0) - entryPoint) * inv;
    let high = (vec3f(1.5, 1.5, uniform.jetParams.y) - entryPoint) * inv;
    let farHit = max(low, high);
    let start = max(0.0, min(low.z, high.z));
    let end = min(farHit.x, min(farHit.y, farHit.z));
    if (end <= start || uniform.jetParams.x < 0.0) { discard; }
    let transverse = ray.xy;
    let nearest = clamp(-dot(entryPoint.xy, transverse) / max(0.000001, dot(transverse, transverse)), start, end);
    if (length(entryPoint.xy + nearest * transverse) > 1.48) { discard; }
    let stepSize = (end - start) / 36.0;
    var integrated = vec4f(0.0);
    for (var i = 0; i < 36; i++) {
      let p = entryPoint + ray * (start + (f32(i) + 0.5) * stepSize);
      integrated += fire(p);
    }
    let energy = integrated * stepSize;
    let alpha = 1.0 - exp(-2.7 * energy.w);
    let light = energy.rgb * (1.75 + uniform.jetParams.z) / (1.0 + 0.76 * energy.w);
    output.color = vec4f(displayLight(light), alpha);
    return output;
  }
`

export function exhaust(app: AppBase, mounts: Entity) {
  const half = new Vec3(1.5, 1.5, 3.2)
  const mesh = Mesh.fromGeometry(app.graphicsDevice, new BoxGeometry({ halfExtents: half }))
  const material = new ShaderMaterial({
    uniqueName: 'Nitros exhaust',
    attributes: { aPosition: SEMANTIC_POSITION },
    vertexWGSL: vertex,
    fragmentWGSL: fragment,
  })
  const params = new Float32Array([-1, 1, 0, 0])
  material.blendType = BLEND_PREMULTIPLIED
  material.depthWrite = false
  material.setParameter('jetParams', params)
  material.update()
  const jet = new Entity('NITROS exhaust')
  const instance = new MeshInstance(mesh, material)
  instance.setCustomAabb(new BoundingBox(new Vec3(0, 0, 2.9), half))
  jet.addComponent('render', { meshInstances: [instance], castShadows: false, receiveShadows: false })
  mounts.addChild(jet)
  // End of the black elbow in assets/scripts/machinery.py, in chassis coordinates.
  jet.setLocalPosition(1.243, 4.358, 3.224)
  jet.setLocalEulerAngles(-30, 0, 0)
  instance.cull = false
  app.once('frameend', () => {
    instance.cull = true
  })
  app.on('destroy', () => material.destroy())
  const spill = app.graphicsDevice.scope.resolve('nitrosLight')
  const source = new Float32Array(4)
  const hot = new Vec3(0, -0.29, 2.9),
    world = new Vec3()
  let ignition = -1
  return (run: View, priming: boolean) => {
    jet.enabled = priming || run.boosting
    if (run.boosting) {
      if (ignition < 0) ignition = run.ticks
      const time = run.ticks / hz
      const kick = Math.exp((-12 * (run.ticks - ignition)) / hz)
      const pulse = 0.28 * Math.sin(time * 23) + 0.19 * Math.sin(time * 41)
      params[0] = time
      params[1] = 4.55 + pulse + 0.93 * kick + 0.06 * Math.min(7.5, run.speed)
      params[2] = kick
      params[3] = 0.32 - 0.63 * run.steer
      jet.getWorldTransform().transformPoint(hot, world)
      source[0] = world.x
      source[1] = world.y
      source[2] = world.z
      source[3] = 1.0 + pulse * 0.46 + kick
      material.setParameter('jetParams', params)
    } else {
      ignition = -1
      source[3] = 0
    }
    spill.setValue(source)
  }
}
