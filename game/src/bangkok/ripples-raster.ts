import {
  type AppBase,
  BLENDEQUATION_ADD,
  BLENDMODE_ONE,
  BlendState,
  Color,
  type Entity,
  FILTER_LINEAR,
  FILTER_NEAREST,
  PIXELFORMAT_R16F,
  PIXELFORMAT_RGBA8,
  Texture,
} from 'playcanvas'
import { rasterPass } from '../raster-pass.ts'
import { pitch, rows, segments, size, waveFronts } from './ripples.ts'
import { slots } from './wake.ts'
import { waterNormalWGSL } from './water-normal.generated.ts'

const front = `
varying path: vec4f;
varying power: vec2f;
varying timing: vec3f;
`
// One quad per wave front, sized like the compute version's texel bounds.
const vertex = `
attribute aPosition: vec2f;
${front}
${waveFronts}
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  let i = i32(input.instanceIndex);
  let front = waveFront(vec3i(i % ${segments}, (i / ${segments}) % ${slots}, i / ${segments * slots}));
  output.path = vec4f(front.u,front.along);
  output.power = front.power;
  output.timing = vec3f(front.age,front.ticks,front.margin);
  output.position = vec4f(2.0,2.0,2.0,1.0);
  if (front.margin == 0.0) { return output; }
  let v = front.u + front.along;
  let corner = select(min(front.u,v)-front.margin,max(front.u,v)+front.margin,aPosition > vec2f(0.0));
  output.position = vec4f(corner * ${pitch}.0 / vec2f(${size}.0,${rows}.0) * 2.0 - 1.0,0.0,1.0);
  return output;
}`
const crests = `
${front}
${waveFronts}
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let wave = Front(path.xy,path.zw,power,timing.x,timing.y,timing.z);
  output.color = vec4f(crestHeight(wave,floor(pcPosition.xy)));
  return output;
}`
const slopes = `
var crest: texture_2d<uff>;
${waterNormalWGSL}
fn height(p: vec2i) -> i32 { return i32(textureLoad(crest,p,0).r * 4096.0); }
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let p = clamp(vec2i(pcPosition.xy),vec2i(1),vec2i(${size - 2},${rows - 2}));
  output.color = waterNormal(height(p),height(p-vec2i(1,0)),height(p+vec2i(1,0)),height(p-vec2i(0,1)),height(p+vec2i(0,1)));
  return output;
}`

/** Add the wave fronts by blending, then store their slopes like the compute passes do. */
export function drawRipples(app: AppBase, root: Entity, contacts: Texture, origin: Float32Array) {
  const device = app.graphicsDevice
  const image = (name: string, format: number, filter: number) =>
    new Texture(device, {
      name,
      width: size,
      height: rows,
      format,
      mipmaps: false,
      minFilter: filter,
      magFilter: filter,
    })
  const crest = image('Tyre wave crests', PIXELFORMAT_R16F, FILTER_NEAREST)
  const waves = image('Tyre wave slopes', PIXELFORMAT_RGBA8, FILTER_LINEAR)
  const add = rasterPass(device, 'Tyre wave fronts', crest, {
    vertex,
    fragment: crests,
    blend: new BlendState(true, BLENDEQUATION_ADD, BLENDMODE_ONE, BLENDMODE_ONE),
    instances: segments * slots * 4,
  })
  add.pass.setClearColor(new Color(0, 0, 0, 0))
  const gradient = rasterPass(device, 'Water normals', waves, { fragment: slopes })
  const draw = app.on('prerender', () => {
    if (!root.enabled || !origin[3]) return
    device.scope.resolve('contacts').setValue(contacts)
    device.scope.resolve('rippleOrigin').setValue(origin)
    add.pass.render()
    device.scope.resolve('crest').setValue(crest)
    gradient.pass.render()
  })
  app.on('destroy', () => {
    draw.off()
    add.destroy()
    gradient.destroy()
  })
  return waves
}
