import {
  SEMANTIC_COLOR,
  SEMANTIC_NORMAL,
  SEMANTIC_POSITION,
  SEMANTIC_TEXCOORD0,
  ShaderMaterial,
} from 'playcanvas'
import { lines } from '../shaders/filtering.ts'
import { brushed, fibres, occlusion, specularFilter } from '../shaders/surfaces.ts'
import { projection } from '../world/projection.ts'
import { specular } from './brdf.ts'
import { bending, flexBit } from './crossing.ts'
import { finish } from './geometry.ts'
import { gutters } from './ironwork.ts'
import { common, type Lights, withDepth } from './light.ts'
import { vehicleLights } from './moving-lights.ts'
import { hedge } from './planting.ts'
import { parallax } from './reflections.ts'

export const attributes = { aPosition: SEMANTIC_POSITION, aNormal: SEMANTIC_NORMAL, aColor: SEMANTIC_COLOR }

export const varying = `
varying fromEye: vec3f;
varying normal: vec3f;
varying paint: vec4f;
`

const vertex =
  bending +
  varying +
  `
attribute aPosition: vec3f;
attribute aNormal: vec3f;
attribute aColor: vec4f;
attribute aUv: vec2f;
uniform matrix_model: mat4x4f;
uniform weather: vec4f;
${projection}
varying uv: vec2f;
varying objectPoint: vec3f;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.objectPoint = aPosition;
  output.fromEye = relativePoint(uniform.matrix_model, aPosition);
  let code = i32(aColor.w * 255.0 + 0.5);
  let kind = code & ${flexBit - 1};
  if (code >= ${flexBit}) {
    output.fromEye += uniform.matrix_model[1].xyz * deflection(aPosition.x);
  }
  if (kind == ${finish.frond} || kind == ${finish.pinna} || kind == ${finish.shrub}) {
    let wind = uniform.weather.x;
    let pos = output.fromEye.z + uniform.view_position.z;
    let gust = sin(1.37*wind + pos*0.52) + 0.43*sin(2.84*wind + pos*0.63 + aUv.y);
    let wave = select(aUv.x * aUv.x * 0.018, 0.034 * (1.0-aUv.y), kind == ${finish.shrub});
    output.fromEye += vec3f(gust, gust*0.41 + 0.19*sin(wind*4.86+pos*2.7), gust*-0.34)*wave;
  }
  output.normal = mat3x3f(uniform.matrix_model[0].xyz, uniform.matrix_model[1].xyz, uniform.matrix_model[2].xyz) * aNormal;
  output.paint = vec4f(aColor.rgb * aColor.rgb, f32(kind));
  output.uv = aUv;
  output.position = projectRelative(output.fromEye);
  return output;
}`

const brushedLamp =
  brushed +
  `
fn brushedLamp(p: vec3f, n: vec3f, v: vec3f, grain: vec3f, rough: f32, strength: f32, f0: vec3f) -> vec3f {
  let light = toLamp(p);
  let r = max(1.0, length(light));
  let l = light / r;
  let shine = brushedSpecular(n, v, l, grain, rough, strength, 0.48 / r);
  let vh = sqrt(saturate(0.5 + 0.5 * dot(v, l)));
  return lampRadiance(p, light, r) * shine * fresnel(f0, vh);
}
`

const fragment =
  lines +
  specularFilter +
  brushedLamp +
  common +
  gutters +
  specular +
  varying +
  `
varying uv: vec2f;
varying objectPoint: vec3f;
var printed: texture_2d<f32>;
var printedSampler: sampler;
var counters: texture_2d<f32>;
var countersSampler: sampler;
var upstairs: texture_2d<f32>;
var upstairsSampler: sampler;
var billboards: texture_2d<f32>;
var billboardsSampler: sampler;
#ifdef GARDEN
  var foliage: texture_2d<f32>;
  var foliageSampler: sampler;
#endif
var formwork: texture_2d<f32>;
var formworkSampler: sampler;
var cementSlope: texture_2d<f32>;
var cementSlopeSampler: sampler;
var spalls: texture_2d<f32>;
var spallsSampler: sampler;

fn facadeNormal(n: vec3f, g: vec2f) -> vec3f {
  let gradient = select(select(vec3f(g, 0.0), vec3f(0.0, g.y, g.x), abs(n.x) > 0.54), vec3f(g.x, 0.0, g.y), abs(n.y) > 0.62);
  return normalize(n + gradient);
}

fn edgeStain(v: f32, size: f32, width: f32, limit: f32) -> f32 {
  let t = abs(centre(v, size));
  return 1.0 - smoothstep(width, width + max(0.003, limit), t);
}

// Fade fine scan lines to their mean as they approach two pixels per cycle.
fn scanContrast(span: f32) -> f32 {
  return 1.0 - smoothstep(1.571, 3.142, span);
}

fn facade(q: vec2f, span: vec2f, p: vec3f, body: vec3f, refl: vec3f) -> vec3f {
  let pane = q * vec2f(0.565, 0.306);
  let grid = fract(pane);
  let edge = min(grid, 1.0 - grid);
  let aa = min(vec2f(0.25), span * vec2f(0.565, 0.306) * 0.54);
  let frame = smoothstep(vec2f(0.055, 0.108) - aa, vec2f(0.055, 0.108) + aa, edge);
  let mask = frame.x * frame.y * smoothstep(0.15, 0.16, grid.y);
  let cell = floor(pane) + floor(p.xz * 0.011) * 17.0;
  let lit = hash(cell);
  let base = hash(vec2f(cell.y, 312.0));
  let room = step(0.57 + base * 0.22, lit);
  let gold = hash(floor(cell * 0.5) + 0.73) > 0.45;
  let tone = select(vec3f(0.422, 0.724, 0.884), vec3f(1.0, 0.562, 0.276), gold);
  let shade = smoothstep(0.46, 0.51, hash(cell + 73.0));
  let blind = mix(0.81, 1.0, smoothstep(0.24, 0.56, fract(grid.y * 13.0 + lit))) * shade;
  let desk = step(0.28 + 0.119 * hash(vec2f(cell.x, floor(grid.x * 5.0))), grid.y);
  let person = 1.0 - 0.77 * step(0.91, hash(cell + 14.2)) * (1.0 - smoothstep(0.052, 0.15, length((grid - vec2f(0.31 + base * 0.3, 0.39)) * vec2f(1.0, 0.56))));
  let lamp = room * tone * mix(0.112, 1.22, hash(cell + 7.0))
    *(0.18 + 0.21 * grid.y + 0.34 * smoothstep(0.79, 0.84, grid.y) + blind * 0.16 + 0.27 * desk) * person;
  let mullion = step(0.04, abs(grid.x - 0.5)) * 0.44 + 0.56;
  return mix(body, vec3f(0.004, 0.009, 0.018) + refl * 0.29 + lamp * mullion, mask * 0.94);
}

fn foliageLight(p:vec3f,n:vec3f,ray:vec3f,albedo:vec3f,light:vec3f,visible:f32)->vec3f {
  let l = toLamp(p);
  let warm = overhead(p);
  let distance2 = dot(l,l);
  let through = max(0.0,dot(ray,normalize(l)));
  let translucency = (0.164+1.69*through*through*through)*69.0/(12.0+distance2)*(1.0-smoothstep(9.0,15.0,abs(l.z)));
  let reflected = reflect(ray,n);
  let wax = min(lampGlint(p,n,-ray,vec3f(0.033),0.295),vec3f(0.447));
  let glancing = oneMinus5(abs(dot(n,ray)));
  let bounce = (sky(reflected)+neon(p)*0.23) * (0.031+0.231*glancing);
  return (albedo*(light+translucency*warm)+wax+bounce) * visible;
}
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let p = uniform.view_position + fromEye;
  var n = normalize(normal);
  var ray = fromEye;
  let dist = length(ray);
  ray /= max(0.001, dist);
  if (dot(n, ray) > 0.0) { n = -n; }
  let reflected = reflect(ray, n);
  let kind = i32(paint.w + 0.5);
  var pigment = paint.rgb;
  let wallUV = select(p.xy, p.zy, abs(n.x) > 0.54);
  let tex = select(wallUV, p.xz, abs(n.y) > 0.62);
  let p2 = select(objectPoint.xy, objectPoint.xz, abs(n.y) > 0.62);
  // Take derivatives before neighbouring pixels select different materials.
  let wallSpan = fwidth(wallUV);
  let scanSpan = fwidth(p.y);
  let foldSpan = fwidth(objectPoint.z) * 13.09;
  let uvDx = dpdx(uv);
  let uvDy = dpdy(uv);
  let texDx = dpdx(tex);
  let texDy = dpdy(tex);
  let panelDx = dpdx(p2);
  let panelDy = dpdy(p2);
  let variance = normalVariance(n);
  let fine = smoothstep(0.003, 0.039, max(length(dpdx(fromEye)), length(dpdy(fromEye))));
  let glow = neon(p);
  let vn = clamp(-dot(n, ray), 0.0, 1.0);
  let rim = oneMinus5(vn);
  let skylight = vec3f(0.063, 0.116, 0.193) * (0.65 + 0.35 * n.y);
  let concrete = kind == ${finish.cement} || kind == ${finish.tile} || kind == ${finish.kerb};
  let lamp = vec3f(0.69, 0.86, 1.0) * headlight(p);
  var key = vec3f(0);
  if (!concrete && kind != ${finish.shrub}) { key = pools(p, n, railAt(p)); }
  var color = (key + lamp + skylight) * pigment;
  if (kind == ${finish.trunk}) {
    let streak = textureSampleGrad(formwork,formworkSampler,tex*vec2f(3.1,0.41),texDx*vec2f(3.1,0.41),texDy*vec2f(3.1,0.41)).r;
    let collar = fract(p.y*7.61+streak*0.74+sin((p.z+p.x)*13.0)*0.171);
    let husk = textureSampleGrad(cementSlope,cementSlopeSampler,tex*vec2f(2.1,0.39),texDx*vec2f(2.1,0.39),texDy*vec2f(2.1,0.39)).xy-0.5;
    color *= (0.41+streak*1.87+husk.x*0.63) * (0.53+0.62*smoothstep(0.0,0.251,collar));
    color += lampGlint(p,facadeNormal(n,husk),-ray,vec3f(0.026),0.44);
  } else if (kind == ${finish.frond} || kind == ${finish.pinna}) {
    let twist = sin(uv.y*139.0+uv.x*3.0)*0.051;
    let oil = textureSampleGrad(formwork,formworkSampler,uv*vec2f(2.4,0.53),uvDx*vec2f(2.4,0.53),uvDy*vec2f(2.4,0.53)).g;
    let variation = clamp(0.29+oil*1.54+twist,0.38,1.35);
    let plant = pigment*mix(vec3f(0.78,0.84,0.78),vec3f(1.13,0.97,0.77),variation);
    color = foliageLight(p,normalize(n+vec3f(twist,oil*0.19,0)),ray,plant*variation,key+skylight+lamp,0.59+0.54*smoothstep(0.21,1.67,length(uv)));
  } else if (kind == ${finish.wire}) {
    color += (glow * 0.034 + overhead(p) * 0.032) * (0.52+0.48*abs(n.y)) + min(vec3f(0.18),lampGlint(p,n,-ray,vec3f(0.028),filteredRoughness(0.39, variance + 0.014 * fine)));
  } else if (concrete) {
    let nearDetail = 1.0 - smoothstep(24.0, 84.0, dist);
    let formUV = tex / 2.0;
    let stone = textureSampleGrad(formwork, formworkSampler, formUV, texDx * 0.5 * exp2(-0.41), texDy * 0.5 * exp2(-0.41)).rgb;
    let slope = textureSampleGrad(cementSlope, cementSlopeSampler, formUV, texDx * 0.5 * exp2(-0.34), texDy * 0.5 * exp2(-0.34)).rg * 2.0 - 1.0;
    var wear = textureSampleGrad(spalls, spallsSampler, tex * 0.86, texDx * 0.86 * exp2(-0.26), texDy * 0.86 * exp2(-0.26)).rgb;
    let draining = textureSampleGrad(formwork, formworkSampler, tex * vec2f(0.63, 0.082), texDx * vec2f(0.63, 0.082), texDy * vec2f(0.63, 0.082)).r;
    let grime = 1.0 - smoothstep(0.21, 0.424, draining);
    let damage = clamp(0.17 + 2.7 * (0.686 - wear.g) + 0.26 * grime, 0.0, 1.0);
    let face = 1.0 - smoothstep(0.14, 0.86, abs(n.y));
    var pool = 1.0 - smoothstep(0.2, 2.4, p.y);
    var panel = edgeStain(tex.x, 2.0, 0.004, max(0.01, (abs(texDx.x) + abs(texDy.x)) * 0.35)) * 0.32;
    panel += edgeStain(tex.y, 1.0, 0.003, 0.009) * 0.19;
    let groundColor = vec3f(0.127, 0.109, 0.089);
    if (kind ==${finish.tile}) {
      let tiles = vec2f(1.72,2.29);
      let grout = gridCoverage(tex * tiles, vec2f(0.039), (abs(texDx) + abs(texDy)) * tiles);
      let damp = smoothstep(0.29,0.62,stone.g+0.21*grime+0.16*grout);
      let salt = 1.0-smoothstep(0.0,0.19,abs(damp-0.37));
      pigment = pigment*(1.0-0.36*damp) + vec3f(0.082,0.066,0.049)*salt*nearDetail;
      pool *= damp;
      panel = 0.64 * grout + 0.12 * hash(floor(tex * tiles));
    } else if (kind ==${finish.kerb}) {
      let crown = select(0.228,0.403,abs(p.x)<2.0);
      let edge = 1.0-smoothstep(0.0,0.065,crown-p.y);
      let grain = textureSampleGrad(spalls,spallsSampler,tex*3.1,texDx*3.1,texDy*3.1).g;
      let seam = abs(centre(p.z,1.0));
      panel = (1.0-smoothstep(0.006,0.022+0.014*grime,seam))*0.85;
      let scrape = 0.68*edge + 0.42*panel + 0.44*(1.0-smoothstep(0.0,0.12,p.y));
      let chip = smoothstep(0.77,0.91,damage*0.47+scrape*0.58+grime*0.19+(0.76-grain)*1.72);
      let variation = hash(vec2f(floor(p.z),sign(p.x)));
      let wet = smoothstep(0.009,0.114,p.y+grain*0.029);
      pigment = mix(pigment*(0.66+0.37*variation), vec3f(0.23,0.199,0.163), chip*nearDetail);
      let mark = smoothstep(0.392,0.634,grain+0.23*grime) * (1.0-smoothstep(0.015,0.048,abs(p.y-0.084+0.013*sin(p.z*4.4))));
      pigment *= (0.46+0.54*wet)*(1.0-mark*0.52*nearDetail);
      if (abs(p.x)>12.0 && p.y<0.17) {
        let drain = abs(drainZ(p.xz));
        let slot = max(drain-0.257,abs(p.y-0.073)-0.043);
        let opening = 1.0-smoothstep(0.0,0.026,slot);
        pigment = mix(pigment,vec3f(0.119,0.097,0.082)*smoothstep(-0.006,0.012,slot),opening*nearDetail);
      }
    }
    let lip = select(0.0,nearDetail*max(0.0,n.y),kind == ${finish.kerb});
    let ns = facadeNormal(n, slope * (0.49-0.22*lip));
    let joint = 1.0 - panel * nearDetail;
    let stain = 0.42 * grime * face + 0.22 * pool;
    let stoneColor = clamp((stone - 0.298) * 3.54 + 0.92, vec3f(0.33), vec3f(1.57));
    var stained = pigment * stoneColor * joint * (1.0 - 0.22 * damage);
    stained = mix(stained, stained * vec3f(0.64, 0.51, 0.38), stain);
    var bounce = vec3f(0.072, 0.086, 0.117) + glow * 0.125 * face;
    let band = 1.0 - smoothstep(0.0, 0.51, abs(p.y - 6.89));
    let deck = 1.0 - smoothstep(2.4, 6.1, abs(p.x));
    bounce += vec3f(0.13, 0.41, 0.62) * band * deck;
    let reflectedSun = lampGlint(p, ns, -ray, vec3f(0.037), 0.49 - 0.21 * pool - 0.104 * lip);
    let diffuse = skylight + pools(p, ns, railAt(p)) + lamp + bounce;
    color = stained * diffuse + reflectedSun * (0.29 + pool * 0.37 + 0.18 * lip) + sky(reflect(ray, ns)) * (0.016 + 0.13 * rim+0.046*lip);
  } else if (kind ==${finish.interior}) {
    let bar = 0.76 + 0.12 * cos(objectPoint.x * 3.1) + 0.09 * sin(objectPoint.z * 3.7);
    let seat = smoothstep(0.86, 2.4, objectPoint.y);
    let tube = vec3f(1.0, 0.823, 0.577) * (0.58 + 0.42 * seat) * (0.79 + 0.49 * n.y) * bar;
    let panel = paneAt(paneIndex(p.x)).rgb;
    color = pigment * (tube * panel * 4.7 + vec3f(0.098,0.112,0.168)) + 0.032 * key;
  } else if (kind ==${finish.rail}) {
    let smudge = textureSampleGrad(formwork, formworkSampler, p2 * vec2f(0.27, 0.53), panelDx * vec2f(0.27, 0.53), panelDy * vec2f(0.27, 0.53)).r;
    let water = textureSampleGrad(formwork, formworkSampler, p2 * vec2f(0.774, 0.093), panelDx * vec2f(0.774, 0.093), panelDy * vec2f(0.774, 0.093)).g;
    var polish = 0.68 + 0.48 * smudge + 0.48 * water;
    let panels = 1.0 - 0.33 * lineCoverage(p2.x / 1.46, 0.008 / 1.46, (abs(panelDx.x) + abs(panelDy.x)) / 1.46);
    let sweep = vec3f(0.176, 0.143, 0.122) * smoothstep(0.76, 2.04, p.y);
    let scale = vec2f(0.14, 8.0);
    let brush = textureSampleGrad(formwork, formworkSampler, p2 * scale, panelDx * scale, panelDy * scale).r - 0.36;
    let satin = smoothstep(0.07, 0.27, min(pigment.r, min(pigment.g, pigment.b))) * (1.0 - fine);
    let texels = vec2f(textureDimensions(formwork, 0)) * scale;
    let lost = slopeVariance(panelDx * texels, panelDy * texels, 0.00010 * satin * satin);
    let rough = filteredRoughness(0.287 + brush * 0.14, variance + 0.006 * fine + lost);
    let ns = normalize(n + vec3f(0.0, brush * 0.16 * satin, 0.0));
    let reflection = brushedReflection(ns, -ray, vec3f(1,0,0), satin * 0.62, rough);
    let glowOnSteel = key * 0.56 + sky(reflection) * 0.59;
    let f0 = 0.053 + 0.136 * pigment;
    let street = brushedLamp(p, ns, -ray, vec3f(1,0,0), rough, satin, f0);
    var lamps = street;
    if (lamp.b > 0.0 && satin > 0.0) {
      let bike = normalize(vec3f(uniform.ridePose.x, 0.88, uniform.ridePose.y) - p);
      lamps += f0 * lamp * satin * brushedSpecular(ns, -ray, bike, vec3f(1,0,0), rough, satin, 0.103);
    }
    color = pigment * (skylight + key + lamp + sweep) * polish * panels;
    color += glowOnSteel * (0.13 + 0.47 * rim) + lamps + (glow + key) * satin * (0.056 + 0.24 * brush);
    color *= 0.25 + 0.75 * smoothstep(0.18, 0.98, p.y);
  } else if (kind ==${finish.metal}) {
    let age = textureSampleGrad(formwork, formworkSampler, tex * vec2f(0.41, 0.168), texDx * vec2f(0.41, 0.168), texDy * vec2f(0.41, 0.168)).r;
    var variation = textureSampleGrad(spalls, spallsSampler, tex * 0.91, texDx * 0.91, texDy * 0.91).rgb;
    let grime = 1.0 - smoothstep(0.2, 0.41, age);
    let texels = vec2f(textureDimensions(spalls, 0)) * 0.91;
    let lost = slopeVariance(texDx * texels, texDy * texels, 0.00056);
    let rough = filteredRoughness(0.256 + grime * 0.23, variance + 0.009 * fine + lost);
    let ns = facadeNormal(n, (variation.rg - 0.6) * 0.11);
    let radiance = sky(reflect(ray, ns)) + 0.28 * key + glow * 0.038;
    let glint = lampGlint(p, ns, -ray, mix(0.32 * pigment, vec3f(0.26), 0.31), rough);
    color = 0.68 * color * (0.81 + 0.38 * variation.r) + glint + radiance * fresnel(0.14 * pigment, vn) * 0.74;
  } else if (kind ==${finish.glass}) {
    let ambient = sky(reflected);
    let flecks = textureSampleGrad(formwork, formworkSampler, tex * vec2f(1.7, 0.6), texDx * vec2f(1.7, 0.6), texDy * vec2f(1.7, 0.6)).rgb;
    color = 0.21 * color + (ambient + glow * 0.19) * (0.104 + 0.55 * rim) * (0.87 + flecks * 0.36) + lampGlint(p, n, -ray, vec3f(0.03), 0.204);
  } else if (kind ==${finish.windows}) {
    color = facade(wallUV, wallSpan, p, color, sky(reflected));
  } else if (kind ==${finish.lamp}) {
    color = pigment * 8.6;
  } else if (kind ==${finish.tube}) {
    color = pigment * 2.31;
    if (abs(p.z - uniform.railway.x) < 0.69 && abs(p.y-3.10) < 0.06) {
      color = paneAt(paneIndex(p.x)).rgb * 7.6;
    }
  } else if (kind ==${finish.print} || kind==${finish.roadSign} || kind==${finish.placard}) {
    let label = textureSampleGrad(printed, printedSampler, uv, uvDx, uvDy).rgb;
    var bright = select(select(1.43, 2.14, kind ==${finish.print}), 0.815, kind==${finish.roadSign});
    let aged = textureSampleGrad(formwork, formworkSampler, tex * vec2f(0.421, 0.23), texDx * vec2f(0.421, 0.23), texDy * vec2f(0.421, 0.23)).g;
    bright *= 0.76 + 0.74 * aged;
    color = pigment * label * bright + key * 0.021;
    if (kind ==${finish.placard}) { color *= 0.93 + 0.07 * sin(p.y * 68.0 - uniform.weather.x * 9.0) * scanContrast(scanSpan * 68.0); }
  } else if (kind ==${finish.poster}) {
    let artwork = textureSampleGrad(billboards, billboardsSampler, uv, uvDx, uvDy).rgb;
    let scan = 0.92 + 0.08 * cos(p.y * 49.0 - uniform.weather.x * 17.0) * scanContrast(scanSpan * 49.0);
    color = artwork * artwork * 1.23 * scan;
  } else if (kind ==${finish.lantern}) {
    let rib = 0.89 + 0.11 * cos(p.y * 64.0)*scanContrast(scanSpan*64.0);
    color = pigment * 2.35 * rib * (0.39 + 0.61 * abs(n.z));
    color += amber * 0.54 * pow(max(0.0, -dot(n, ray)), 2.0);
  #ifdef GARDEN
  } else if (kind ==${finish.shrub}) {
    let leaf = textureSampleGrad(foliage, foliageSampler, uv, uvDx, uvDy);
    if (leaf.a < 0.42) { discard; }
    let tilt = (leaf.xy - vec2f(0.5,0.41)) * 3.4;
    let blade = normalize(n + vec3f(-n.z*tilt.x,tilt.y,n.x*tilt.x));
    let green = mix(vec3f(0.012,0.027,0.018),vec3f(0.232,0.364,0.091),pow(leaf.b,1.45)*2.0)*pigment;
    let petal = mix(vec3f(0.64,0.048,0.013),vec3f(1,0.321,0.084),smoothstep(0.83,1.,leaf.b));
    let leafColor = mix(green,petal,smoothstep(0.69,0.81,leaf.b));
    let ao = smoothstep(0.392,0.993,p.y);
    let lit = pools(p,blade,railAt(p));
    color=foliageLight(p,blade,ray,leafColor,lit+skylight+lamp,0.28+0.87*ao);
  #endif
  } else if (kind ==${finish.enamel}) {
    let label = textureSampleGrad(printed, printedSampler, uv, uvDx, uvDy).rgb;
    let weathered = textureSampleGrad(formwork, formworkSampler, tex * 0.43, texDx * 0.43, texDy * 0.43).r;
    let wet = textureSampleGrad(spalls, spallsSampler, tex * vec2f(0.844, 0.42), texDx * vec2f(0.844, 0.42), texDy * vec2f(0.844, 0.42)).g;
    let faded = mix(label, vec3f(0.434, 0.419, 0.319), smoothstep(0.68, 0.84, wet) * 0.117);
    let diffuse = key + vec3f(0.58, 0.467, 0.327) * (0.69 + 0.52 * weathered);
    color = faded * pigment * diffuse + sky(reflected) * (0.043 + 0.189 * rim) + lampGlint(p, n, -ray, vec3f(0.04), 0.413);
  } else if (kind ==${finish.canvas}) {
    let weave = textureSampleGrad(formwork, formworkSampler, tex * vec2f(0.9, 0.56), texDx * vec2f(0.9, 0.56), texDy * vec2f(0.9, 0.56)).rg;
    let phase = objectPoint.z * 13.09;
    let folds = mix(0.112, smoothstep(0.87, 1.0, cos(phase)), 1.0 - smoothstep(0.26, 1.03, foldSpan));
    color = (color + glow * 0.021) * (0.24 + 1.47 * weave.x) * (0.711 + 0.19 * folds);
    color += key * 0.041 * folds;
  } else if (kind ==${finish.shop}) {
    let counter = textureSampleGrad(counters, countersSampler, uv, uvDx, uvDy).rgb;
    let pool = smoothstep(0.17, 1.41, p.y);
    let glass = sky(reflected) * (0.021 + 0.39 * rim);
    color = counter * counter * pigment * (0.72 + 0.77 * pool) + key * 0.023 + glass;
  } else if (kind ==${finish.home}) {
    let face = textureSampleGrad(upstairs, upstairsSampler, uv, uvDx, uvDy).rgb;
    let recess = 0.58 + 0.42 * smoothstep(0.01, 0.32, fract(p.y * 0.287));
    color = face * face * (0.68 + key * 1.38) * recess + lamp * face + key * 0.012;
  } else if (kind >= ${finish.crossing} && kind <= ${finish.rightLens}) {
    let coat = textureSampleGrad(printed, printedSampler, uv, uvDx, uvDy).rgb;
    if (kind == ${finish.crossing}) {
      color = coat * pigment * (key + 0.47 + 1.53 * lamp) + lampGlint(p,n,-ray,vec3f(0.047),0.29) + sky(reflected) * (0.084 + 0.31*rim);
    } else {
      let on = uniform.railway.w == select(-1.0,1.0,kind == ${finish.rightLens});
      let glass = coat * vec3f(0.091,0.059,0.048) + sky(reflected) * (0.08 + 0.52 * rim);
      color = glass + select(vec3f(0),coat * coat * vec3f(5.5,2.4,1.3),on);
    }
  } else if (kind ==${finish.beacon}) {
    color = pigment * (0.26 + 5.0 * step(0.38, fract(uniform.weather.x * 0.83 + p.x * 0.03)));
  } else if (kind ==${finish.curtain}) {
    let grid = fract(wallUV * vec2f(0.57, 0.286));
    let edge = min(grid, 1.0 - grid);
    let frames = smoothstep(0.016, 0.047, min(edge.x, edge.y));
    let offices = facade(wallUV, wallSpan, p, color * 0.18, sky(reflected));
    color = mix(color * 0.27, offices * 0.88 + pigment * (0.11 + 0.081 * grid.y) + glow * 0.018, frames);
  } else if (kind ==${finish.train}) {
    color = pigment * (0.28 + 0.57 * smoothstep(0.7, 1.6, p.y)) + key * 0.091 + glow * rim * 0.073;
  }
  color *= mix(0.48, 1.0, smoothstep(0.04, 1.0, p.y));
  output.color = vec4f(displayLight(haze(color, p, dist)), 1.0);
  return output;
}`

const leaves = `
varying paint: vec4f;
varying uv: vec2f;
var foliage: texture_2d<f32>;
var foliageSampler: sampler;
fn cutout() {
  let alpha = textureSample(foliage, foliageSampler, uv).a;
  if (i32(paint.w + 0.5) ==${finish.shrub} && alpha < 0.42) { discard; }
}`

// Only the planted median needs cutouts. A discard anywhere in the shared
// shader can force the GPU to shade hidden buildings and traffic as well.
export function cityPaint(lights: Lights, garden = false, signs = lights.maps.signs) {
  const mat = lights.bind(
    new ShaderMaterial({
      uniqueName: garden ? 'Median garden' : 'Neon on the avenue',
      ...lights.glsl?.streets(garden),
      attributes: { ...attributes, aUv: SEMANTIC_TEXCOORD0 },
      vertexWGSL: vertex,
      fragmentWGSL: garden ? withDepth(`#define GARDEN\n${fragment}`, leaves) : withDepth(fragment),
    }),
  )
  if (garden) mat.setParameter('foliage', hedge(lights.app))
  mat.setParameter('printed', signs)
  mat.setParameter('billboards', lights.maps.posters)
  if (lights.maps.detail) {
    mat.setParameter('formwork', lights.maps.detail.cement)
    mat.setParameter('cementSlope', lights.maps.detail.cementNormal)
    mat.setParameter('spalls', lights.maps.detail.plaster)
  }
  mat.setParameter('counters', lights.maps.shops)
  mat.setParameter('upstairs', lights.maps.flats)
  return mat
}

export const vehicleResponse =
  specularFilter +
  occlusion +
  fibres +
  brushedLamp +
  specular +
  vehicleLights +
  parallax +
  `
var coachMap: texture_2d<f32>;
var coachMapSampler: sampler;
uniform coachSide: vec2f;
fn lampSheen(p: vec3f, n: vec3f, eye: vec3f, rough: f32) -> vec3f {
  let light = toLamp(p);
  let r = max(1.0, length(light));
  return lampRadiance(p, light, r) * fibreSheen(n, eye, light / r, rough);
}
fn coachReflection(p: vec3f, r: vec3f, rough: f32, railVis: f32) -> vec4f {
  let side = uniform.coachSide.x;
  if (side*r.z >= -0.035 || rough > 0.44) { return vec4f(0); }
  let t = (uniform.railway.x + side*paneZ - p.z)/r.z;
  if (t <= 0.0 || t >= 36.0) { return vec4f(0); }
  let hit = p.xy + r.xy*t;
  let uv = vec2f(0.5 + hit.x*side/48.0,1.0-hit.y/5.0);
  let edge = min(uv, 1.0-uv);
  if (any(edge <= vec2f(0))) { return vec4f(0); }
  let blur = min(5.3,log2(1.0+9.0*t*rough*rough));
  let sample = textureSampleLevel(coachMap,coachMapSampler,uv,blur);
  if (sample.a <= 0.0) { return vec4f(0); }
  let weight = uniform.coachSide.y * smoothstep(0.0,0.07,min(edge.x,edge.y)) *
      (1.0-smoothstep(0.24,0.44,rough)) * (1.0-smoothstep(22.0,36.0,t));
  var exposed = railVis;
  if (exposed < 0.0) { exposed = irradiance(p, 1.0).a; }
  return sample * weight * crossingVisibility(p,hit.x) * exposed;
}
fn vehicleLight(p: vec3f, n: vec3f, ray: vec3f, base: vec3f, rough: f32, metal: f32, pilot: f32, visible: f32, grain: vec3f) -> vec3f {
  let satin = dot(grain, grain) > 0.001;
  var reflected = reflect(ray, n);
  if (satin) { reflected = brushedReflection(n, -ray, grain, 0.58, rough); }
  let vn = max(0.0, dot(-ray, n));
  let f0 = mix(vec3f(0.041), base, metal);
  let shelter = viaductCover(-p.z);
  let passing = movingLight(p, n, -ray, rough);
  let rail = railAt(p);
  var light = pools(p, n, rail);
  let facing = vec3f(uniform.ridePose.x, 0.88, uniform.ridePose.y) - p;
  let facingBike = max(0.0, dot(n, normalize(facing)));
  let dipped = headlight(p) * (1.0 - pilot);
  light += ledWhite * dipped * (0.07 + 0.91 * facingBike);
  light += passing.radiance;
  let environment = surroundings(p, reflected, rough);
  let energy = fresnel(f0, vn) * (1.0 - 0.73 * rough * rough);
  let panels = paneReflection(p, reflected, rough, 0.0, rail.a);
  let signs = signReflection(p, reflected, rough);
  let train = coachReflection(p, reflected, rough, rail.a);
  let facingStreet = (environment * (1.34 + 0.42 * pilot) + signs * 1.7) * (1.0 - 0.92 * train.w);
  var gloss = energy * (facingStreet + panels * (4.7 - 3.2 * train.w) + train.rgb * 2.5);
  let metalFill = mix(vec3f(0.073, 0.092, 0.13), vec3f(0.18, 0.205, 0.251), 0.5 + 0.5 * n.y) * metal;
  var key = passing.glitter * (1.0 - rough);
  if (satin) {
    key += brushedLamp(p, n, -ray, grain, rough, 0.87, f0);
  } else {
    key += lampGlint(p, n, -ray, f0, rough);
  }
  let hemi = 0.58 + 0.42 * n.y;
  let ambient = vec3f(0.118, 0.193, 0.31) * (0.56 + 0.44 * hemi);
  let shop = surroundings(p, n, 0.65);
  light += mix(ambient, vec3f(0.115, 0.073, 0.051), shelter) + shop * 0.25;
  let headlamp = highlight(n, -ray, normalize(facing), f0, rough, 0.105) * ledWhite * dipped;
  light += 0.17 * pilot * mix(vec3f(0.34, 0.51, 0.73), vec3f(0.81, 0.8, 0.94), hemi);
  let diffuse = base * ((1.0 - metal * 0.8) * light * (1.0 - energy) + metalFill);
  var bounce = mix(0.26, 1.0, smoothstep(0.0, 0.48, p.y));
  let shaded = diffuse * (0.24 + 0.76 * visible) + gloss * specularVisibility(vn, visible, rough) + (key + headlamp) * visible;
  return shaded * bounce;
}

fn beadSlope(q: vec2f, radius: f32) -> vec3f {
  let id = floor(q);
  let r = vec2f(hash(id), hash(id + 7.13));
  let p = fract(q) - 0.5 - (r - 0.5) * 0.49;
  let mask = step(0.51, r.x);
  let cover = mask * (1.0 - smoothstep(0.62 * radius, radius, length(p)));
  return vec3f(cover * p / radius, cover);
}
// Screen derivatives change handedness with the render target.
uniform tbnBasis: f32;
fn surfaceBasis(n: vec3f, pos: vec3f, uv: vec2f) -> mat2x3f {
  let x = dpdx(pos);
  let y = dpdy(pos);
  let a = dpdx(uv);
  let b = dpdy(uv);
  let s = cross(y, n);
  let t = cross(n, x);
  let u = s * a.x + t * b.x;
  let v = s * a.y + t * b.y;
  let scale = inverseSqrt(max(1.e-16, max(dot(u, u), dot(v, v))));
  return mat2x3f(u, v) * (uniform.tbnBasis * scale);
}
`

// Keep the bike's existing material entry point and joint-local finish inputs.
export const paintResponse =
  vehicleResponse +
  `
fn bodyLight(p: vec3f, n: vec3f, ray: vec3f, base: vec3f, rough: f32, metal: f32, pilot: f32, visible: f32) -> vec3f {
  let span = min(length(dpdx(fromEye)), length(dpdy(fromEye)));
  let width = filteredRoughness(rough, normalVariance(n) + metal * 0.007 * smoothstep(0.0015, 0.012, span));
  let kind = i32(finishCode + 0.5);
  let axis = surfaceBasis(n, fromEye, vec2f(local.z + 0.42 * local.y, local.y - 0.42 * local.z))[0];
  let exhaust = kind == 8 && local.x > 0.11 && local.z > -0.32;
  var light = vehicleLight(p, n, ray, base, width, metal, pilot, visible, select(vec3f(0), axis, exhaust));
  if (kind == 4) {
    let sheen = lampSheen(p, n, -ray, 0.57);
    let edge = oneMinus5(dot(n, -ray));
    let cloth = (0.055 + sqrt(max(base, vec3f(0.0)))) * visible;
    light += cloth * (sheen * 0.74 + (glowAt(p) + vec3f(0.19, 0.25, 0.36)) * (0.47 * edge));
  }
  return light;
}
`
