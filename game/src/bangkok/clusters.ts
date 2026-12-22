import {
  type AppBase,
  BUFFERUSAGE_COPY_DST,
  BUFFERUSAGE_COPY_SRC,
  type Entity,
  FILTER_LINEAR,
  PIXELFORMAT_RGBA16F,
  type ShaderMaterial,
  StorageBuffer,
  Texture,
} from 'playcanvas'
import { crossingSetback } from '../simulation/avenue.ts'
import type { RideView } from '../simulation/bangkok.ts'
import type { Kernel } from './compute.ts'
import { armLength, bending, gateX, lampOffset, lampY, lampZ, mastInset, pivotY } from './crossing.ts'
import {
  coachLength,
  Emitters,
  glassZ,
  pitch,
  windowStart,
  windows,
  windowsPerCoach,
  windowY,
} from './emitters.ts'
import * as sign from './sign-light.generated.ts'
import * as pane from './train-pane.generated.ts'
import * as vehicle from './vehicle-light.generated.ts'

const inputs = `
uniform lightGrid: vec4f;
var<storage, read> emitters: array<vec4f>;
`

// All views use the same metre-aligned cells, including reflected and off-screen sources.
const build =
  inputs +
  `
var<storage, read_write> lightCells: array<vec4u>;
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec3f(id.xzy) * 4.0 + vec3f(-30, 2, uniform.lightGrid.x - 126.0);
  var mask = vec4u(0);
  for (var i = 0u; i < u32(uniform.lightGrid.y); i++) {
    let a = emitters[${vehicle.start + vehicle.place}u+${vehicle.stride}u*i];
    let d = p.xz - a.${vehicle.placeX}${vehicle.placeZ};
    if (abs(dot(d, vec2f(a.${vehicle.placeHeadingS},a.${vehicle.placeHeadingX}))) < 9.0 && abs(dot(d,vec2f(a.${vehicle.placeHeadingX},-a.${vehicle.placeHeadingS}))) < 27.0 && p.y < 9.0) {
      mask[i >> 5u] |= 1u << (i & 31u);
    }
  }
  for (var i = 0u; i < u32(uniform.lightGrid.z); i++) {
    let d = p - emitters[${sign.start + sign.panel}u + ${sign.stride}u*i].${sign.panelPosition};
    if (abs(d.z) < 18.0 && abs(d.x) < 25.0 && abs(d.y) < 13.0) {
      mask[2u + (i >> 5u)] |= 1u << (i & 31u);
    }
  }
  lightCells[id.x + id.y*16u + id.z*1024u] = mask;
}
`

export const gridWGSL =
  inputs +
  `
var<storage, read> lightCells: array<vec4u>;
fn cellLights(p: vec3f) -> vec4u {
  let local = p.xzy - vec3f(-32, uniform.lightGrid.x - 128.0, 0);
  let cell = vec3i(floor(local * 0.25));
  if (any(cell.xy < vec2i(0)) || any(cell >= vec3i(16, 64, 3))) { return vec4u(0); }
  return lightCells[cell.x + 16 * cell.y + 1024 * max(0, cell.z)];
}
uniform railway: vec4f;
fn toBeacon(p: vec3f) -> vec3f {
  let shift = uniform.railway.w * ${lampOffset};
  let mast = select(-${gateX},${gateX},p.x >= shift);
  return vec3f(mast+shift,${lampY},uniform.railway.x+${lampZ}) - p;
}
const paneZ = ${glassZ};
const paneY = ${windowY};
fn underAwning(p:vec3f, lamp:vec3f, edge:vec4f) -> f32 {
  // A stall lamp hangs below its cover. Confine it to the counter and pavement.
  if(lamp.y<edge.${sign.sourceHem}) { return 1.0-smoothstep(2.5,7.0,distance(lamp.xz,p.xz)); }
  let t = min(1.0,edge.${sign.sourceReach}/max(0.01,abs(p.x-lamp.x)));
  let hem=mix(lamp.y,p.y,t)-edge.${sign.sourceHem};
  let ends=abs(p.z-lamp.z)*t-edge.${sign.sourceHalfSpan};
  return smoothstep(-0.25,0.25,max(hem,ends));
}
fn paneX(i: i32) -> f32 {
  return uniform.railway.y - uniform.railway.z * (f32(i / ${windowsPerCoach}) * ${coachLength}.0 + ${windowStart} + f32(i % ${windowsPerCoach}) * ${pitch});
}
fn paneIndex(x: f32) -> i32 {
  let d = (uniform.railway.y - x) * uniform.railway.z;
  let car = floor(d / ${coachLength}.0);
  return i32(car)*${windowsPerCoach} + i32(round((d - car*${coachLength}.0 - ${windowStart}) / ${pitch}));
}
// Radiance and half width of window i.
fn paneAt(i: i32) -> vec4f {
  if (i < 0 || i >= ${pane.count}) { return vec4f(0); }
  let w = emitters[${pane.start + pane.pane} + ${pane.stride}*i];
  return vec4f(w.${pane.paneRadiance},w.${pane.paneHalfWidth});
}
`

// The pole and boom are evaluated along the light path, even when outside the view.
export const visibility =
  bending +
  `
fn crossingVisibility(p: vec3f, lightX: f32) -> f32 {
  let z = p.z - uniform.railway.x;
  if (z <= ${crossingSetback - mastInset}) { return 1.0; }
  let atPost = (z - ${crossingSetback - mastInset}) / (z - paneZ);
  let dx = ${gateX} - abs(mix(p.x, lightX, atPost));
  let soft = 0.022+0.39*atPost;
  let pole = smoothstep(0.074-soft,0.108+soft,abs(dx));
  if (z <= ${crossingSetback}) { return pole; }
  let fraction = (z - ${crossingSetback}) / (z - paneZ);
  let point = mix(p.xy, vec2f(lightX,paneY), fraction);
  let offset = ${gateX} - abs(point.x);
  let edge = 0.022 + 0.39 * fraction;
  let angle = uniform.lightGrid.w;
  let axis = vec2f(cos(angle),sin(angle));
  let arm = vec2f(offset,point.y - ${pivotY});
  let end = clamp(dot(arm,axis),0.0,${armLength});
  let gap = length(arm - end * axis - deflection(end) * vec2f(-axis.y, axis.x));
  return pole * smoothstep(0.066-edge,0.095+edge,gap);
}
`

// Four height slices at 25 cm horizontal pitch. Each slice packs three
// adjacent images for signs, rail light with transmittance, and airborne light.
export const fluxWGSL =
  gridWGSL +
  visibility +
  `
struct Flux { spill: vec4f, rail: vec4f, fog: vec4f }
fn trafficShade(p: vec3f, sourcePoint: vec3f, cars: vec2u) -> f32 {
  var shade = 1.0;
  let path = sourcePoint - p;
  for (var k = 0u; k < 2u; k++) {
    var bits = cars[k];
    while (bits != 0u) {
      let i = ${vehicle.start}u + ${vehicle.stride}u * (32u*k + firstTrailingBit(bits));
      bits &= bits - 1u;
      let a = emitters[i+${vehicle.place}u];
      let size = emitters[i+${vehicle.body}u];
      let delta = a.${vehicle.placeX}${vehicle.placeZ} - p.xz;
      let extent = emitters[i+${vehicle.lamps}u].${vehicle.lampsHalfLength};
      let t = clamp(dot(delta, path.xz) / max(0.01,dot(path.xz,path.xz)),0.0,1.0);
      if (t <= 0.0 || t >= 1.0) { continue; }
      let basis = mat2x2f(a.${vehicle.placeHeadingS}${vehicle.placeHeadingX},vec2f(a.${vehicle.placeHeadingX},-a.${vehicle.placeHeadingS}));
      let hit = (path.xz * t - delta) * basis;
      let edge = 0.12 + 0.48 * t;
      let behind = abs(hit.y) - extent * 0.81;
      let gap = max(max(abs(hit.x) - size.${vehicle.bodyWidth} * 0.93, behind), p.y + path.y * t - size.${vehicle.bodyHeight});
      let bodySpace = delta * basis;
      let bodyGap = max(abs(bodySpace.x) - size.${vehicle.bodyWidth}, abs(bodySpace.y) - extent);
      let outside = select(smoothstep(-0.15,0.25,bodyGap),1.0,p.y < 0.35);
      shade *= 1.0 - 0.92 * outside * (1.0 - smoothstep(-edge,edge,gap));
    }
  }
  return shade;
}
// A fragment pass fills one image at a time and skips the light the others need.
fn fluxAt(id: vec3u, image: u32) -> Flux {
  let p = vec3f(f32(id.x)*0.25-20.0,f32(id.z)*1.3,uniform.lightGrid.x + 28.0 - f32(id.y)*0.25);
  let masks = cellLights(p);
  var result = Flux(vec4f(0.0),vec4f(0.0),vec4f(0.0));
  var spill = vec3f(0);
  var weight = 0.0;
  var rain = 1.0;
  if (image != 1u) {
    for (var k = 0u; k < 2u; k++) {
      var bits = masks[k+2u];
      while(bits != 0u) {
        let j = ${sign.start}u + ${sign.stride}u * (32u*k + firstTrailingBit(bits));
        bits &= bits - 1u;
        let a = emitters[j+${sign.panel}u];
        let b = emitters[j+${sign.glow}u];
        let delta = p - a.${sign.panelPosition};
        // A suspended row has no wall normal. Evaluate the nearest paper globe on the sagging cable.
        if(a.${sign.panelPositionX}==0.0) {
          let x=clamp(round(p.x/2.56)*2.56,-a.${sign.panelHalfWidth},a.${sign.panelHalfWidth});
          let d=delta-vec3f(x,2.245*x*x/196.0,0);
          spill+=b.${sign.glowRadiance}*(12.4/(8.0+dot(d,d)))*(1.0-smoothstep(0.0,7.0,abs(d.z)));
          continue;
        }
        let edge = emitters[j+${sign.source}u];
        let across = -sign(a.${sign.panelPositionX})*delta.x;
        let outside = max(0.0,abs(delta.z)-a.${sign.panelHalfWidth});
        let radius = dot(delta.xy,delta.xy) + outside * outside;
        var power = smoothstep(-0.62,1.1,across)*(1.0-smoothstep(121.0,225.0,radius));
        if(edge.${sign.sourceReach}>0.0) {
          let covered = max(across-edge.${sign.sourceReach},abs(delta.z)-edge.${sign.sourceHalfSpan});
          rain=min(rain,smoothstep(-0.13,0.13,max(covered,p.y-edge.${sign.sourceHem})));
          power*=underAwning(p,a.${sign.panelPosition},edge);
        }
        if(power<=0.0 || b.${sign.glowHalfHeight}==0.0){continue;}
        if(p.y<1.6 && outside<5.0 && across>1.0) {
          power*=mix(1.0,trafficShade(p,a.${sign.panelPosition},masks.xy),1.0-smoothstep(3.0,5.0,outside));
        }
        let energy = power * (4.8 * b.${sign.glowHalfHeight} * a.${sign.panelHalfWidth}) / (5.0 + radius);
        spill += b.${sign.glowRadiance} * energy;
        weight += energy * sign(a.${sign.panelPositionX});
      }
    }
  }
  result.spill = vec4f(spill,weight);
  if (image == 0u) { return result; }
  var light = vec3f(0);
  var exposed = 1.0;
  let along = p.z - uniform.railway.x;
  let dz = abs(along) - paneZ;
  if (dz > 0.0 && dz < 24.0) {
    let nearest = paneIndex(p.x);
    let fade = (1.0 - smoothstep(14.0,24.0,dz)) * smoothstep(0.0,0.75,dz);
    let depth = dz * dz + (p.y-paneY)*(p.y-paneY);
    for (var i = max(0,nearest-7); i <= min(${windows - 1},nearest+7); i++) {
      let pane = paneAt(i);
      let x = paneX(i);
      let dx = x - p.x;
      let aperture = 1.0 - smoothstep(6.7,10.0,abs(dx));
      let r2 = depth + dx*dx + 1.0;
      let power = aperture * pane.w * dz * inverseSqrt(r2) / r2;
      light += pane.rgb * (power * crossingVisibility(p,x));
    }
    let tail = paneX(${windows - 1});
    let x = clamp(p.x, min(paneX(0),tail), max(paneX(0),tail));
    let sourcePoint = vec3f(x,paneY,uniform.railway.x + sign(along)*paneZ);
    exposed = trafficShade(p,sourcePoint,masks.xy);
    light *= 18.0 * fade * exposed;
  }
  result.rail = vec4f(light,exposed);
  if (image == 1u) { return result; }
  var fog = spill*1.14+light;
  var wake=0.0;
  let beacon = toBeacon(p);
  fog += vec3f(1,0.008,0.002) * abs(uniform.railway.w) * (4.8 / (1.0+dot(beacon,beacon)));
  for (var k = 0u; k<2u; k++) {
    var bits = masks[k];
    while (bits != 0u) {
      let i = ${vehicle.start}u + ${vehicle.stride}u * (32u*k + firstTrailingBit(bits));
      bits &= bits-1u;
      let a = emitters[i+${vehicle.place}u];
      let b = emitters[i+${vehicle.lamps}u];
      let d = p.xz - a.${vehicle.placeX}${vehicle.placeZ};
      let f = dot(d,vec2f(a.${vehicle.placeHeadingX},-a.${vehicle.placeHeadingS}));
      let q = vec3f(abs(dot(d,a.${vehicle.placeHeadingS}${vehicle.placeHeadingX}))-b.${vehicle.lampsOffset},p.y-select(0.91,0.69,b.${vehicle.lampsOffset}>0.1),abs(f)-b.${vehicle.lampsHalfLength});
      let range = dot(q,q);
      let eddy = max(abs(q.x),abs(f+3.1));
      wake = max(wake,1.0-smoothstep(0.1,2.8,eddy));
      if (range > 36.0 || q.z < -0.5) { continue; }
      let cone = dot(q.xy,q.xy) / (0.32 + 0.16 * q.z * q.z);
      let hue = select(vec3f(1.0,0.013,0.002)*b.${vehicle.lampsBrake},vec3f(0.37,0.62,0.87),f>0.0);
      fog += hue*b.${vehicle.lampsPower}*(1.0-smoothstep(4.0,36.0,range))*smoothstep(-0.5,0.0,q.z) /
             ((1.0+cone)*(1.0+0.12*range));
    }
  }
  fog*=1.0+0.38*wake*(1.0-smoothstep(0.35,2.0,p.y));
  result.fog = vec4f(fog,rain);
  return result;
}
`

const volume =
  fluxWGSL +
  `
var lightVolume: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let flux = fluxAt(id, 3u);
  let texel = vec2i(i32(id.x), i32(id.y + 320u*id.z));
  textureStore(lightVolume, texel, flux.spill);
  textureStore(lightVolume,texel+vec2i(160,0),flux.rail);
  textureStore(lightVolume,texel+vec2i(320,0),flux.fog);
}
`

export const volumeWGSL = `
var streetFlux: texture_2d<f32>;
var streetFluxSampler: sampler;
fn irradiance(p: vec3f, side: f32) -> vec4f {
  let reach = abs(uniform.ridePose.y-p.z-12.0);
  let outside=vec4f(0,0,0,min(side,1.0));
  if (abs(p.x) >= 19.5 || reach >= 35.0 || p.y >= 5.1) { return outside; }
  let q = vec2f(p.x+20.0, uniform.lightGrid.x+28.0-p.z) * 4.0;
  let fade = (1.0-smoothstep(12.0,19.5,abs(p.x))) * (1.0-smoothstep(24.0,35.0,reach)) * (1.0-smoothstep(3.2,5.1,p.y));
  let y = clamp(p.y/1.3,0.0,2.999);
  let fy = fract(y);
  let uv = (q + vec2f(160.0*side,320.0*floor(y)) + 0.5) / vec2f(480,1280);
  var s = textureSampleLevel(streetFlux,streetFluxSampler,uv,0.0);
  if (fy > 0.0) { s = mix(s, textureSampleLevel(streetFlux,streetFluxSampler,uv+vec2f(0.0,0.25),0.0), fy); }
  var result=mix(outside,s,fade);
  if(side>1.5) { result.a=mix(s.a,1.0,max(smoothstep(18.5,19.5,abs(p.x)),smoothstep(24.0,35.0,reach))); }
  return result;
}
fn glowAt(p: vec3f) -> vec3f {
  return irradiance(p,2.0).rgb;
}
`

export interface LightVolume {
  emitters: StorageBuffer | Texture
  cells: StorageBuffer | Texture
  flux: Texture
  draw: () => void
  destroy: () => void
}

async function computeVolume(app: AppBase, scene: Emitters, kernel: Kernel): Promise<LightVolume> {
  const gather = await kernel('Street light clusters', build)
  const shade = await kernel('Street light volume', volume)
  const device = app.graphicsDevice
  const records = new StorageBuffer(
    device,
    scene.data.byteLength,
    BUFFERUSAGE_COPY_DST | BUFFERUSAGE_COPY_SRC,
  )
  const cells = new StorageBuffer(device, 16 * 64 * 3 * 16, BUFFERUSAGE_COPY_SRC)
  const flux = new Texture(device, {
    name: 'Bangkok light volume',
    width: 480,
    height: 1280,
    format: PIXELFORMAT_RGBA16F,
    storage: true,
    mipmaps: false,
    minFilter: FILTER_LINEAR,
    magFilter: FILTER_LINEAR,
  })
  const passes = [gather, shade]
  for (const compute of passes) {
    compute.setParameter('lightGrid', scene.grid)
    compute.setParameter('emitters', records)
    compute.setParameter('lightCells', cells)
  }
  gather.setupDispatch(2, 8, 3)
  shade.setParameter('railway', scene.railway)
  shade.setParameter('armCurve', scene.curve)
  shade.setParameter('lightVolume', flux)
  shade.setupDispatch(20, 40, 4)
  return {
    emitters: records,
    cells,
    flux,
    draw() {
      records.write(0, scene.data)
      device.computeDispatch(passes, 'Bangkok lighting')
    },
    destroy() {
      records.destroy()
      cells.destroy()
      flux.destroy()
    },
  }
}

export async function clusters(app: AppBase, root: Entity, kernel: Kernel) {
  const scene = new Emitters()
  const volume = app.graphicsDevice.supportsCompute
    ? await computeVolume(app, scene, kernel)
    : (await import('./clusters-raster.ts')).drawVolume(app, scene)
  function bind(mat: ShaderMaterial) {
    mat.setParameter('lightGrid', scene.grid)
    mat.setParameter('railway', scene.railway)
    mat.setParameter('armCurve', scene.curve)
    mat.setParameter('emitters', volume.emitters)
    mat.setParameter('lightCells', volume.cells)
    mat.setParameter('streetFlux', volume.flux)
  }
  let dirty = false
  function update(run: RideView) {
    scene.update(run)
    dirty = true
  }
  const render = app.on('prerender', () => {
    if (!dirty || !root.enabled) return
    volume.draw()
    dirty = false
  })
  app.on('destroy', () => {
    render.off()
    volume.destroy()
  })
  return { bind, update, shops: scene.shops, track: scene.railway }
}
