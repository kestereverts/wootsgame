import {
  type Application,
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
export function motes(
  app: Application,
  sun: Float32Array,
  city: boolean,
  layer?: number,
  display?: string,
) {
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
    vertexGLSL: `
     attribute vec3 aPosition;
     attribute vec2 aCorner;
     uniform mat4 matrix_view;
     uniform mat4 matrix_projection;
     uniform vec3 view_position;
     uniform vec3 sunVector;
     uniform float dawnTime;
     varying vec2 uv;
     varying float glow;
     void main(){
       uv=aCorner;
       vec3 pos=aPosition*26.+vec3(.32*dawnTime,.31*sin(dawnTime+aPosition.x*60.),.14*dawnTime);
       vec3 offset=mod(pos-view_position+13.,26.)-13.;
       float d=length(offset);
       float bright=max(0.,dot(normalize(offset),sunVector));
       glow=(.10+.85*pow(bright,4.))*smoothstep(.8,2.,d)*(1.-smoothstep(8.,13.,d));
       glow*=.7+.3*sin(1.7*dawnTime+pos.x);
       vec4 v=matrix_view*vec4(view_position+offset,1.);
       v.xy+=aCorner*(.005+.023*aPosition.y);
       gl_Position=matrix_projection*v;
     }`,
    fragmentGLSL: `
     ${display ?? ''}
     varying vec2 uv;
     varying float glow;
     void main(){
       float d=dot(uv,uv);
       vec3 light=vec3(1.,.79,.4)*glow*(exp(-10.*d)+.14*exp(-3.*d));
       gl_FragColor=vec4(${display ? 'displayLight(light)' : 'light'},1.);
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
    ...(layer === undefined ? {} : { layers: [layer] }),
  })
  instance.setCustomAabb(new BoundingBox(new Vec3(), new Vec3(600, 600, 600)))
  app.root.addChild(entity)
  app.on('destroy', () => material.destroy())
  return entity
}
