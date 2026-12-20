import {
  type AppBase,
  BLEND_NORMAL,
  BoundingBox,
  CULLFACE_NONE,
  Entity,
  Mesh,
  MeshInstance,
  SHADERLANGUAGE_WGSL,
  StandardMaterial,
  type Texture,
  Vec3,
} from 'playcanvas'
import { hz, type View } from '../simulation/harvest.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { cloudField } from './daylight.ts'
import { displaceWorldPosition } from './extensions.ts'

const step = 4,
  samples = 64

// A puff must keep the position of its release when the driver steers away.
export class DischargeTrail {
  readonly poses = new Float32Array(samples * 4)
  private recovery = 0
  private resetTick = 0
  private last = -Infinity

  clear() {
    this.poses.fill(0)
    this.last = -Infinity
    this.resetTick = this.recovery = 0
  }

  trace(run: View) {
    if (run.recoveries !== this.recovery) {
      this.clear()
      this.recovery = run.recoveries
      this.resetTick = run.ticks
    }
    if (!run.ticks || run.ticks % step) return
    const slot = ((run.ticks / step) % samples) * 4
    if (run.lastCut <= this.resetTick || run.ticks - run.lastCut >= 20) {
      this.poses[slot + 3] = 0
      return
    }
    this.last = run.ticks
    this.poses[slot] = run.x
    this.poses[slot + 1] = run.z
    this.poses[slot + 2] = run.heading
    this.poses[slot + 3] = 1 + run.suspension.lift - 3.7 * run.suspension.pitch
  }

  active(ticks: number) {
    return ticks - this.last < samples * step
  }
}

export function chaff(app: AppBase, layer: number, clouds: Texture, sun: Float32Array) {
  if (app.graphicsDevice.isWebGL2) return { trail: new DischargeTrail(), update: () => {} }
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
  const varyings = 'varying particleUV: vec2f;\nvarying opacity: f32;\nvarying straw: f32;\n'
  displaceWorldPosition(
    material,
    varyings +
      `
      var<private> particleUV: vec2f;
      var<private> opacity: f32;
      var<private> straw: f32;
      #ifndef VIEWMATRIX
      #define VIEWMATRIX
      uniform matrix_view: mat4x4f;
      #endif
      uniform dischargeTick: f32;
      uniform discharges: array<vec4f,${samples}>;
      uniform openingShot: f32;
`,
    `
        let phase = localPos.z * 6.283;
        straw = step(0.24, fract(localPos.x * 23.0));
        let period = mix(239.0-48.0*localPos.z,114.0-26.0*localPos.z,straw);
        let age = fract(localPos.y+uniform.dischargeTick/period);
        let emission = floor((uniform.dischargeTick-age*period)/${step}.0);
        let source = uniform.discharges[u32(emission+${samples}.0)%${samples}u];
        let time = uniform.dischargeTick/${hz}.0;
        let s = sin(source.z);
        let c = cos(source.z);
        let drift = age*(1.0-straw);
        let sweep = sin(phase+age*3.2);
        let x = (localPos.x-0.5)*(2.91+3.3*age)+sweep*age;
        let z = 5.48+age*(1.84+localPos.z*1.6);
        var centre = source.xy+vec2f(c*x-s*z,s*x+c*z);
        var lift = source.w;
        if(uniform.openingShot>0.5) {
          centre = modelMatrix[3].xz+vec2f(x,z+age*2.7);
          lift = modelMatrix[3].y+1.0;
        }
        let spin = sin(phase+age*5.2+localPos.x*1.8);
        centre += vec2f(1.71+0.69*spin,0.86+0.46*sweep)*drift;
        let elevation = lift+mix(age*(0.39+1.45*localPos.z)+0.29*drift*spin,-0.26+age*(1.9*localPos.z-2.95*age),straw);
        particleUV = vertex_color.xy * 2.0 - 1.0;
        let angle = phase+time*(2.2+4.4*straw);
        let halfSize = mix(vec2f(0.46+1.52*age,0.31+1.25*age),vec2f(0.034,0.007),straw);
        let offset = mat2x2f(cos(angle), sin(angle), -sin(angle), cos(angle)) * (particleUV * halfSize);
        posW = vec4f(centre.x,elevation,centre.y,1.0);
        posW = vec4f(posW.xyz + (vec3f(offset, 0.0) * mat3x3f(uniform.matrix_view[0].xyz, uniform.matrix_view[1].xyz, uniform.matrix_view[2].xyz)), posW.w);
        opacity = step(0.001,lift)*smoothstep(0.0,0.105,age)*(1.0-smoothstep(0.22,1.0,age))*mix(0.107,0.89,straw);
        opacity *= 1.0-0.56*uniform.openingShot;
`,
  )
  chunks.set(
    'litUserMainEndVS',
    'output.particleUV = particleUV; output.opacity = opacity; output.straw = straw;',
  )
  chunks.set('litUserDeclarationPS', `${varyings}uniform sunVector: vec3f;\n${cloudField}`)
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
    let sun = clamp(dAtten * 4.24, 0.0, 1.0)*(0.29+0.71*opening(vPositionW));
    let sight = uniform.view_position-vPositionW;
    let flash = clamp(dot(sight,uniform.sunVector)*inverseSqrt(max(0.001,dot(sight,sight))),-1.0,1.0);
    var dust = mix(vec3f(0.104, 0.069, 0.042), vec3f(0.86, 0.43, 0.115), sun);
    let grazing = pow(max(-flash,0.0),5.0);
    dust += vec3f(1.0,0.66,0.26)*(sun*grazing*0.94 + straw*(0.17+sun*(1.72+grazing*1.68)));
    output.color = vec4f(gammaCorrectOutput(toneMap(dust)), output.color.a);`,
  )
  material.cull = CULLFACE_NONE
  material.blendType = BLEND_NORMAL
  material.depthWrite = false
  const trail = new DischargeTrail()
  material.setParameter('discharges[0]', trail.poses)
  material.setParameter('cloudLight', clouds)
  material.setParameter('sunVector', sun)
  material.update()
  const entity = new Entity('Chaff')
  const mi = new MeshInstance(mesh, material)
  mi.setCustomAabb(new BoundingBox(new Vec3(0, 1.3, 0), new Vec3(32, 6, 32)))
  entity.addComponent('render', {
    meshInstances: [mi],
    layers: [layer],
    castShadows: false,
    receiveShadows: true,
  })
  app.root.addChild(entity)
  app.on('destroy', () => material.destroy())
  function update(run: View, weatherTime: number, menu: boolean) {
    entity.enabled = menu || trail.active(run.ticks)
    entity.setPosition(run.x, run.suspension.lift - 3.7 * run.suspension.pitch, run.z)
    material.setParameter('openingShot', Number(menu))
    material.setParameter('dischargeTick', menu ? weatherTime * hz : run.ticks)
  }
  return { trail, update }
}
