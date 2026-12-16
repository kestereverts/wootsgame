import {
  type AppBase,
  BUFFERUSAGE_COPY_DST,
  type Entity,
  FILTER_LINEAR,
  PIXELFORMAT_RGBA8,
  StorageBuffer,
  Texture,
} from 'playcanvas'
import { hz } from '../simulation/harvest.ts'
import { kernel } from './compute.ts'
import { history, slots } from './wake.ts'

const spacing = 6
const size = 512
const rows = 768
const pitch = 16

// Reconstruct from the last second of actual contact patches. A skipped render
// changes neither the wave age nor the water left by another vehicle.
const scatter = `
var contacts: texture_2d<uff>;
var<storage, read_write> crest: array<atomic<i32>>;
uniform rippleOrigin: vec4f;
fn footprint(t: i32, slot: i32, wheel: i32) -> vec4f {
  let index = vec2i(t % ${history}, 3 * slot);
  let pose = textureLoad(contacts,index,0);
  let depth = textureLoad(contacts,index+vec2i(0,1),0);
  let tyre = textureLoad(contacts,index+vec2i(0,2),0);
  let speed = length(pose.zw);
  let f = pose.zw / max(speed,0.01) * sign(tyre.z);
  let side = vec2f(-f.y,f.x);
  let offset = select(-tyre.y,tyre.y,(wheel & 1) != 0);
  let axle = select(0.0,tyre.x,wheel >= 2);
  let power = smoothstep(0.09,1.05,depth[wheel]) * smoothstep(0.7,14.0,speed);
  return vec4f(pose.xy + side * offset + f * axle, power, tyre.y);
}
@compute @workgroup_size(8,8,1)
fn main(@builtin(workgroup_id) job: vec3u, @builtin(local_invocation_id) lane: vec3u) {
  let now = i32(uniform.rippleOrigin.z);
  let start = (now/${spacing} - i32(job.x)) * ${spacing};
  if (start < 0 || start == now) { return; }
  let end = min(now, start + ${spacing});
  let wheel = i32(job.z);
  let a = footprint(start,i32(job.y),wheel);
  let b = footprint(end,i32(job.y),wheel);
  if ((a.w == 0.0 && (wheel & 1) != 0) || a.z+b.z < 0.01) { return; }
  let u = a.xy - uniform.rippleOrigin.xy;
  let v = b.xy - uniform.rippleOrigin.xy;
  let segment = v-u;
  let d2 = dot(segment,segment);
  if (d2 < 0.00001 || d2 > 12.25) { return; }
  let margin = 0.36 + f32(now-start)/${hz}.0;
  let first = max(vec2i(0),vec2i(floor((min(u,v)-margin) * ${pitch}.0)));
  let last = min(vec2i(${size},${rows}),vec2i(ceil((max(u,v)+margin) * ${pitch}.0)));
  for (var y = first.y+i32(lane.y); y < last.y; y+=8) {
    for (var x = first.x+i32(lane.x); x < last.x; x+=8) {
      let delta = vec2f(f32(x),f32(y))/${pitch}.0-u;
      let t = dot(delta,segment) / d2;
      if (t < 0.0 || t >= 1.0) { continue; }
      let age = (f32(now-start) - t*f32(end-start))/${hz}.0;
      let radius = length(delta-t*segment);
      let front = radius - (0.075 + 0.93*age);
      let envelope = 1.0-smoothstep(0.0,0.232,abs(front));
      let crestHeight = cos(front*23.0)*envelope*mix(a.z,b.z,t)*(1.0 - smoothstep(0.0,1.0,age));
      atomicAdd(&crest[y*${size}+x], i32(crestHeight*4096.0));
    }
  }
}
`

const resolve = `
var<storage, read> crest: array<i32>;
var waves: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) tile: vec3u) {
  let p = vec2i(tile.xy);
  let i = clamp(p.x,1,${size - 2}) + clamp(p.y,1,${rows - 2})*${size};
  let h = f32(crest[i])/4096.0;
  let slope = vec2f(f32(crest[i-1]-crest[i+1]),f32(crest[i+${size}]-crest[i-${size}])) / 4096.0;
  textureStore(waves,p,vec4f(vec2f(128.0/255.0) + slope*0.164,abs(h),max(h,0.0)));
}
`

export const waterSlope = `
uniform rippleOrigin: vec4f;
var wakeSurface: texture_2d<f32>;
var wakeSurfaceSampler: sampler;
fn wheelWaves(p: vec2f) -> vec4f {
  let uv = (p - uniform.rippleOrigin.xy + ${0.5 / pitch}) / vec2f(${size / pitch},${rows / pitch});
  let edge = min(uv, 1.0-uv);
  let strength = smoothstep(0.0,0.09,min(edge.x,edge.y)) * uniform.rippleOrigin.w;
  let sample = textureSampleLevel(wakeSurface,wakeSurfaceSampler,uv,0.0);
  return (sample - vec4f(128.0/255.0,128.0/255.0,0,0))*strength;
}
`

export async function ripples(app: AppBase, root: Entity, contacts: Texture, signal: AbortSignal) {
  const scatterWaves = await kernel(app, signal, 'Tyre wave fronts', scatter)
  const gradient = await kernel(app, signal, 'Water normals', resolve)
  const device = app.graphicsDevice
  const crest = new StorageBuffer(device, size * rows * 4, BUFFERUSAGE_COPY_DST)
  const waves = new Texture(device, {
    name: 'Tyre wave slopes',
    width: size,
    height: rows,
    storage: true,
    format: PIXELFORMAT_RGBA8,
    mipmaps: false,
    minFilter: FILTER_LINEAR,
    magFilter: FILTER_LINEAR,
  })
  const origin = new Float32Array(4)
  scatterWaves.setParameter('crest', crest)
  gradient.setParameter('crest', crest)
  scatterWaves.setParameter('contacts', contacts)
  scatterWaves.setParameter('rippleOrigin', origin)
  scatterWaves.setupDispatch(Math.floor((history - 1) / spacing), slots, 4)
  gradient.setParameter('waves', waves)
  gradient.setupDispatch(size / 8, rows / 8, 1)
  const passes = [scatterWaves, gradient]
  const draw = app.on('prerender', () => {
    if (!root.enabled || !origin[3]) return
    crest.clear()
    device.computeDispatch(passes, 'Water displacement')
  })
  app.on('destroy', () => {
    draw.off()
    crest.destroy()
    waves.destroy()
  })
  function update(s: number, ticks: number, enabled: boolean) {
    origin[0] = -16
    origin[1] = -Math.floor(s) - 32
    origin[2] = ticks
    origin[3] = Number(enabled && ticks > 0)
  }
  return { origin, waves, update }
}
