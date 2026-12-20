import {
  ADDRESS_REPEAT,
  Entity,
  FILTER_LINEAR,
  LAYERID_WORLD,
  PIXELFORMAT_R8,
  SEMANTIC_POSITION,
  ShaderMaterial,
  Texture,
  Vec3,
} from 'playcanvas'
import { PlanarRenderer } from 'playcanvas/scripts/esm/planar-renderer.mjs'
import { deposits, iridescence, occlusion, specularFilter } from '../shaders/surfaces.ts'
import {
  block,
  bridgeEnd,
  bridgeStart,
  finishLine,
  halfMedian,
  junctionHalf,
  kerb,
  laneWidth,
} from '../simulation/avenue.ts'
import { drainage, drainageSize } from '../simulation/water.ts'
import type { Quality } from '../world/light.ts'
import { Batch } from '../world/mesh.ts'
import { projection } from '../world/projection.ts'
import { specular } from './brdf.ts'
import { instance } from './geometry.ts'
import { inlays, ironwork } from './ironwork.ts'
import { common, type Lights, withDepth } from './light.ts'
import { vehicleLights } from './moving-lights.ts'
import { type ripples, waterSlope } from './ripples.ts'
import { apron, spanLength } from './wake.ts'

const vertexWGSL = `
attribute aPosition: vec3f;
${projection}
uniform matrix_model: mat4x4f;
varying fromEye: vec3f;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.fromEye = relativePoint(uniform.matrix_model, aPosition);
  output.position = projectRelative(output.fromEye);
  return output;
}`

const fragmentWGSL =
  common +
  specular +
  specularFilter +
  deposits +
  occlusion +
  iridescence +
  vehicleLights +
  waterSlope +
  inlays +
  `
var fracture: texture_2d<f32>;
var fractureSampler: sampler;
var aggregate: texture_2d<f32>;
var aggregateSampler: sampler;
var asphaltNormal: texture_2d<f32>;
var asphaltNormalSampler: sampler;
var asphaltHeight: texture_2d<f32>;
var asphaltHeightSampler: sampler;
var worn: texture_2d<f32>;
var wornSampler: sampler;
var wearNormal: texture_2d<f32>;
var wearNormalSampler: sampler;
var grading: texture_2d<f32>;
var gradingSampler: sampler;
var tyreWash: texture_2d<f32>;
var tyreWashSampler: sampler;
var wetView: texture_2d<f32>;
var wetViewSampler: sampler;
uniform wetMatrix: mat4x4f;
varying fromEye: vec3f;
fn mark(d: f32, w: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(w - aa, w + aa, abs(d));
}
fn rings(p: vec2f, t: f32) -> vec2f {
  let cell = floor(p);
  let hit = strike(cell, t, false);
  let age = hit.z;
  let local = fract(p) - 0.5 - hit.xy;
  let r = length(local);
  let front = r - 0.277 * age;
  let rip = sin(front * 90.0) * smoothstep(0.0, 0.105, age) * (1.0 - age) * (1.0 - smoothstep(0.008, 0.113, abs(front)));
  return (local / max(r, 0.01)) * rip;
}
fn drainageSample(q: vec2f) -> f32 {
  return textureSampleLevel(grading, gradingSampler, (q + 0.5)/${drainageSize}.0, 0.0).r;
}
fn waterMillimetres(road: vec2f, rut: f32, x: f32, cover: f32) -> f32 {
  let q = vec2f(road.x, -road.y);
  let land = drainageSample(q * vec2f(0.41, 0.117));
  let hollows = drainageSample(q * vec2f(1.35, 0.69) + vec2f(26.0, 0.0));
  let puddle = smoothstep(0.42, 0.825, 0.66 * land + 0.34 * hollows);
  let gutter = smoothstep(${kerb - 1.6},${kerb - 0.16}, x) + (1.0 - smoothstep(${halfMedian + 0.08},${halfMedian + 1.12}, x)) * smoothstep(0.0,${halfMedian}, x);
  return (0.083 + 0.22 * hollows + 0.23 * rut + 0.47 * gutter + 1.16 * puddle) * (1.0 - 0.9 * cover);
}
fn kerbFilm(road: vec2f, noV: f32, water: f32, span: vec2f, distortion: vec2f) -> vec3f {
  let across = ${kerb} - abs(road.x);
  if (water <= 0.001 || across > 2.4 || across < 0.24) { return vec3f(1.0); }
  let along = road.y + gutterShift(road.x) + 1.65;
  let id = floor(along / 53.0 + 0.5);
  let seed = hash(vec2f(id, sign(road.x)));
  let lengthwise = centre(along, 53.0) + (seed - 0.5) * 28.0 * min(abs(id), 1.0);
  if (abs(lengthwise) > 2.0) { return vec3f(1.0); }
  let eddy = noise2d(road * vec2f(3.1, 1.73)) - 0.5;
  let q = vec2f(across - 0.86 - 0.39 * seed, lengthwise) + 0.31 * distortion;
  let radius = length(vec2f(1.76 * q.x + 0.29 * q.y, 0.94 * q.y)) + 0.31 * eddy;
  let film = (1.0 - smoothstep(0.61, 1.14, radius)) * water * (1.0 - smoothstep(0.05, 0.23, span.y));
  let nm = 178.0 + 294.0 * radius + 68.0 * eddy + 57.0 * distortion.y;
  return mix(vec3f(1.0), oilFilm(noV, nm), film);
}
fn reflectedStreet(p: vec3f, r: vec3f, rough: f32, d: f32) -> vec3f {
  let lens = mix(0.72, 2.1, smoothstep(1.0, 11.0, d));
  let projected = uniform.wetMatrix * vec4f(p + r * lens, 1.0);
  var uv = getGrabScreenPos(projected);
  let film = rough * rough;
  let footprint = f32(textureDimensions(wetView, 0).y) * 0.055 * film;
  let level = clamp(log2(max(0.94, footprint)), 0.0, 4.7);
  let blur = 0.00176 + film * 0.235;
  var streak = vec2f(0.02, 1.0) * blur;
  var colour = 0.34 * textureSampleLevel(wetView, wetViewSampler, uv, level).rgb;
  colour += 0.226 * (textureSampleLevel(wetView, wetViewSampler, uv - streak, level).rgb + textureSampleLevel(wetView, wetViewSampler, uv + streak, level).rgb);
  colour += 0.104 * (textureSampleLevel(wetView, wetViewSampler, uv - 2.46 * streak, level + 0.54).rgb + textureSampleLevel(wetView, wetViewSampler, uv + 2.46 * streak, level + 0.54).rgb);
  let fade = smoothstep(0.0, 0.022, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
  return mix(vec3f(0.029, 0.049, 0.067), colour, fade);
}
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let p = uniform.view_position + fromEye;
  var ray = fromEye;
  let d = length(ray);
  ray /= max(0.001, d);
  let x = abs(p.x);
  let channel = x-${halfMedian};
  let lane = centre(channel-${laneWidth / 2},${laneWidth});
  let bridge = -p.z >= ${bridgeStart}.0 && -p.z <= ${bridgeEnd}.0;
  let junction = select(centre(-p.z-${block / 2}.0,${block}.0), 98.0, bridge);
  let road = p.xz;
  let aa = clamp(fwidth(road) * 0.62, vec2f(0.002), vec2f(0.14, 0.41));
  let roadEdge = 1.0 - smoothstep(${kerb - 0.04},${kerb}, x);
  let around = 1.0 - smoothstep(27.0, 29.0, abs(junction));
  let medianEnd = 1.0 - smoothstep(${junctionHalf - 0.1},${junctionHalf}.0, abs(junction));
  var marker = (1.0 - around) * step(0.45, channel) * step(x,${kerb - 0.5}) * mark(abs(lane) - 1.75, 0.066, aa.x);
  marker *= max(mark(centre(p.z, 9.0), 1.79, aa.y), 1.0 - smoothstep(41.0, 55.0, abs(junction)));
  let outer = mark(x-${kerb - 0.28}, 0.066, aa.x) * (1.0 - medianEnd);
  let inner = mark(x-${halfMedian + 0.26}, 0.075, aa.x) * (1.0 - medianEnd);
  var crossing = mark(abs(junction) - 21.0, 2.8, aa.y) * mark(centre(p.x, 1.04), 0.308, aa.x);
  crossing *= step(1.71, x) * step(x, 11.9);
  let stopline = mark(junction * sign(p.x) - 26.4, 0.21, aa.y) * step(1.82, x) * roadEdge;
  let zn = centre(junction * sign(p.x) - 44.0, 300.0);
  let arrow = max(mark(lane, 0.118, aa.x) * mark(zn - 0.8, 1.62, aa.y),
    mark(abs(lane) - 0.451 * (zn + 2.55), 0.137, aa.x) * mark(zn + 1.65, 0.91, aa.y)) * roadEdge * step(0.0, channel);
  let flag = mark(-p.z-${finishLine}.0, 1.02, aa.y) * roadEdge;
  let check = floor(p.x * 2.0) + floor(p.z * 2.0);
  let squares = 2.0 * fract(check * 0.5);
  let white = max(max(marker, outer), max(max(stopline, crossing), max(arrow, flag * squares)));
  let close = 1.0 - smoothstep(8.0, 39.0, d);
  let cover = viaductCover(-p.z);
  let rut = 1.0 - smoothstep(0.07, 0.39, abs(abs(lane) - 0.83));
  var depth = waterMillimetres(road, rut, x, cover);
  var cleared = textureSampleLevel(tyreWash, tyreWashSampler, road / vec2f(${apron}.0,-${spanLength}.0) + vec2f(0.5, 0.0), 0.0).r;
  cleared *= roadEdge * (1.0 - smoothstep(27.0, 49.0, d));
  depth *= 1.0 - cleared * 0.61;
  var uv = road / 4.04;
  let casting = utility(road, x, d, junction, min(0.04, 0.5 * (aa.x + aa.y)));
  let bend = vec2f(drainageSample(road * 0.265), drainageSample(road * 0.65 + 16.0)) - 0.5;
  let fixes = road + vec2f(0.153, 0.187) * bend;
  let cracks = vec2f(textureSampleBias(fracture, fractureSampler, fixes / 3.0, -0.55).r, textureSampleBias(fracture, fractureSampler, (fixes.yx + 1.35) / 3.17, -0.41).r);
  let exposed = smoothstep(0.21, 0.76, drainageSample(road * vec2f(0.394, 0.237) + 0.65));
  var split = (1.0 - smoothstep(0.078, 0.209, mix(cracks.x, cracks.y, smoothstep(0.27, 0.53, bend.x)))) * exposed;
  let roll = 1.0 - smoothstep(0.165, 0.318, abs(abs(lane) - 0.84 + 0.116 * bend.x));
  split *= 1.0 - smoothstep(8.0, 32.0, d);
  let aggregateRGB = textureSampleBias(aggregate, aggregateSampler, uv, -0.41).rgb;
  let h = textureSample(asphaltHeight, asphaltHeightSampler, uv).r;
  let grains = textureSample(asphaltNormal, asphaltNormalSampler, uv).xy * 2.0 - 1.0;
  let dark = textureSampleBias(worn, wornSampler, road * vec2f(0.238, 0.147), -0.34).r;
  let wornN = textureSample(wearNormal, wearNormalSampler, road * vec2f(0.36, 0.241)).xy * 2.0 - 1.0;
  let grit = textureSampleBias(worn, wornSampler, road * 0.97, -0.43).r;
  let flecks = clamp(0.53 + (h - 0.4) * 1.92 + (grit - 0.236) * 1.12 + 0.79 * (cracks.x - 0.349), 0.07, 1.32);
  let broad = noise2d(road * vec2f(1.47, 0.73));
  let wash = (dark - 0.28) * 0.78 + 0.17 * (broad - 0.5);
  let relief = 0.499 + 1.94 * (h - 0.4) + 0.21 * (cracks.y - 0.34);
  var slick = layerFill(depth + wash, relief, 0.375);
  let filler = 1.0 - smoothstep(0.003, 0.026 + aa.x, abs(abs(lane) - 1.75 + 0.071 * (broad - 0.5)));
  let seam = mark(centre(p.z + 0.033 * (dark - 0.2) + step(0.0, lane) * 0.22, 29.3), 0.015, aa.y) * 0.65;
  let service = centre(p.z + floor(channel / 3.5) * 7.91, 41.0);
  let contract = hash(vec2f(floor(channel / 3.5), floor((p.z + floor(channel / 3.5) * 7.91 + 20.5) / 41.0)));
  let band = lane + (contract - 0.49) * 1.6 + 0.069 * (dark - 0.237);
  let lengthOfCut = 1.77 + contract * 1.76;
  let widthOfCut = 0.397 + 0.65 * abs(contract - 0.37);
  let repair = mark(band, widthOfCut, 0.004 + aa.x) * mark(service + grit * 0.036, lengthOfCut, 0.011 + aa.y);
  let edgeTar = mark(abs(band) - widthOfCut, 0.011, aa.x) * mark(service, lengthOfCut, aa.y) + mark(abs(service) - lengthOfCut, 0.012, aa.y) * mark(band, widthOfCut, aa.x);
  let drain = casting.a;
  slick *= 1.0 - 0.49 * repair;
  slick = mix(slick, 0.411 + 0.288 * casting.z, drain);
  var wear = smoothstep(0.122, 0.412, 0.688 * h + grit * 0.413 - 0.089 * rut + 0.266 * (dark - 0.232) + 0.57 * (cracks.y - 0.338) - split * 0.17);
  let pigment = clamp(max(white, inner) * wear * (1.0 - 0.44 * filler), 0.0, 1.0);
  slick *= 1.0 - 0.64 * pigment * (1.0 - layerFill(depth, relief + 0.42, 0.28));
  var bitumen = aggregateRGB * aggregateRGB * vec3f(0.156, 0.164, 0.174);
  bitumen *= mix(0.44, 1.53, flecks) * (1.0 - 0.19 * rut - 0.39 * repair - 0.135 * roll) * (1.0 - 0.57 * max(max(filler, seam), min(1.0, edgeTar)));
  bitumen *= (1.0 - 0.29 * slick) * (1.0 - 0.78 * split);
  let paint = mix(vec3f(0.453, 0.457, 0.411), vec3f(0.692, 0.413, 0.043), inner);
  var base = mix(bitumen, paint * mix(0.562, 1.16, flecks), pigment);
  base = mix(base, vec3f(0.213, 0.182, 0.145) * casting.z * casting.z, drain);
  var impact = vec2f(0);
  if (close > 0.0 && cover < 1.0) {
    impact = rings(road * 2.35, uniform.weather.x) + 0.72 * rings(road * 3.93 + 3.1, uniform.weather.x * 1.41);
    impact *= close * (1.0 - cover) * (1.0 - skytrainRoof(road)) * (1.0 - cleared * 0.73);
  }
  let tilt = vec2f(dark - 0.24, broad - 0.5) * vec2f(0.042, 0.025);
  var slope = (grains * 0.83 + wornN * 0.47) * mix(0.83, 0.065, slick) + tilt;
  var waves = vec4f(0);
  if (d < 30.0 && cover < 1.0) { waves = wheelWaves(road) * (1.0-smoothstep(11.0,30.0,d)) * roadEdge * (1.0-cover); }
  slope += waves.xy * (0.15 + 0.38*slick);
  slope += impact * (0.017 + 0.036 * slick);
  slope = mix(slope, casting.xy * 0.94, drain);
  let n = normalize(vec3f(slope.x, 1.0, -slope.y));
  var diffuseN = normalize(vec3f(grains.x + wornN.x, 1.0, -grains.y - wornN.y));
  var rough = mix(0.431, 0.142, slick) + 0.061 * pigment + 0.147 * (0.54 - flecks) - 0.037 * roll;
  rough = clamp(rough + 0.049 * cover + 0.084 * cleared, 0.085, 0.568);
  rough = mix(rough, 0.362 - 0.148 * casting.z, drain);
  let rock = (1.0 - slick) * (1.0 - drain) * (1.0 - pigment);
  let unresolved = smoothstep(0.002, 0.024, max(aa.x, aa.y));
  rough = filteredRoughness(rough, normalVariance(n) + unresolved * (0.00023 + 0.008 * rock * rock));
  diffuseN = mix(diffuseN, n, drain);
  let cavities = rock * (1.0 - smoothstep(0.235, 0.50, h)) * close;
  let open = 1.0 - cavities * 0.67;
  let noV = saturate(dot(n, -ray));
  let exposure = microShadow(noV, open);
  let litGrain = microShadow(dot(diffuseN, normalize(toLamp(p))), open);
  let passing = movingLight(p, n, -ray, rough);
  let rail = railAt(p);
  let spot = ledWhite * headlight(p) * 2.12;
  let lit = base * (pools(p, diffuseN, rail) * (0.57 + 0.43 * litGrain) + passing.radiance + spot * (1.12 - 0.46 * diffuseN.z));
  let mirrored = reflect(ray, n);
  let reflection = reflectedStreet(p, mirrored, rough, d);
  let grazing = oneMinus5(noV);
  let fresnelWet = mix(0.0204 + 0.9796 * grazing, 0.241 + 0.59 * grazing, drain);
  let reflectivity = fresnelWet * mix(0.36, 0.94, slick) * (1.0 - 0.65 * pigment) * (1.0 - 0.46 * cover);
  let glint = lampGlint(p, n, -ray, mix(vec3f(0.021), vec3f(0.237, 0.215, 0.198), drain), rough);
  let oil = kerbFilm(road, noV, slick * close * (1.0 - pigment) * (1.0 - drain) * (1.0 - cleared), aa, bend);
  let spec = exposure * oil;
  var surface = mix(lit, reflection * oil, reflectivity * exposure) + (glint * litGrain + passing.glitter) * (0.42 + 0.47 * slick) * spec;
  let panels = paneReflection(p, mirrored, rough, 1.0, rail.a);
  let signs = signReflection(p, mirrored, rough);
  surface += (panels * 3.2 + signs * 2.4) * reflectivity * spec;
  surface += reflection * (0.016 + 0.044 * slick) * (0.42 + 0.74 * flecks) * (1.0 - pigment * 0.44) * (1.0 - cover * 0.82) * spec;
  let w = waves.w*waves.w*0.22+waves.z*0.034;
  if (w > 0.0) { surface += w*(passing.radiance + glowAt(p) + 0.23*overhead(p)); }
  surface += impact.y * impact.y * 0.034 * overhead(p);
  surface *= passing.contact * (1.0 - 0.473 * split) * mix(1.0, smoothstep(0.029, 0.296, casting.z), drain);
  var stud = mark(abs(lane) - 1.75, 0.054, aa.x) * mark(centre(p.z + 3.0, 9.0), 0.069, aa.y);
  stud *= (1.0 - around) * step(0.45, channel) * step(x,${kerb - 0.5}) * (1.0 - smoothstep(25.0, 57.0, d));
  if (stud > 0.0001) {
    let lens = mark(abs(centre(p.z + 3.0, 9.0)) - 0.041, 0.014, aa.y);
    surface = mix(surface, vec3f(0.32, 0.33, 0.287) * (0.16 + 0.27 * lens + headlight(p) * lens * 2.7), stud);
  }
  let delta = p.xz - uniform.ridePose.xy;
  let forward = vec2f(sin(uniform.ridePose.z), -cos(uniform.ridePose.z));
  let contact = vec2f(dot(delta, vec2f(-forward.y, forward.x)), -dot(delta, forward));
  let silhouette = contact * vec2f(1.85, 0.89) + vec2f(0.0, 0.61);
  surface *= 1.0 - 0.93 * exp(-dot(silhouette, silhouette) * 1.43);
  let glow = exp(-4.3 * contact.x * contact.x - 0.66 * abs(contact.y - 1.1)) * smoothstep(0.05, 0.81, contact.y);
  surface += brakeRed * (0.018 + 0.099 * uniform.weather.z) * glow * flecks;
  surface *= 1.0 - 0.54 * max(smoothstep(${kerb - 0.58},${kerb}, x), 1.0 - smoothstep(${halfMedian},${halfMedian + 0.46}, x)) * (1.0 - medianEnd) * roadEdge;
  let riverUV = road * vec2f(0.044, 0.094);
  let riverDx = dpdx(riverUV);
  let riverDy = dpdy(riverUV);
  if (bridge && x > 15.5) {
    let shift = vec2f(0.0, uniform.weather.x * 0.071);
    let current = textureSampleGrad(asphaltNormal, asphaltNormalSampler, riverUV + shift, riverDx, riverDy).rg - 0.5;
    let river = getGrabScreenPos(uniform.wetMatrix * vec4f(p, 1.0)) + vec2f(0.053, 0.43) * current;
    surface = vec3f(0.007, 0.021, 0.047) + 0.78 * textureSampleLevel(wetView, wetViewSampler, river, 0.0).rgb;
  }
  output.color = vec4f(displayLight(haze(surface, p, d * 0.79)), 1.0);
  return output;
}`

export function carriageway(
  lights: Lights,
  root: Entity,
  camera: Entity,
  detail: number,
  wiped: Texture | null,
  waves: Awaited<ReturnType<typeof ripples>> | null,
  reflected: number,
) {
  const mat = lights.bind(
    new ShaderMaterial({
      uniqueName: 'Water film',
      ...lights.glsl?.road,
      attributes: { aPosition: SEMANTIC_POSITION },
      vertexWGSL,
      fragmentWGSL: withDepth(fragmentWGSL),
    }),
  )
  const level = new Texture(lights.app.graphicsDevice, {
    name: 'Surface drainage',
    width: drainageSize,
    height: drainageSize,
    levels: [drainage],
    format: PIXELFORMAT_R8,
    addressU: ADDRESS_REPEAT,
    addressV: ADDRESS_REPEAT,
    minFilter: FILTER_LINEAR,
    magFilter: FILTER_LINEAR,
    mipmaps: false,
  })
  lights.app.on('destroy', () => level.destroy())
  mat.setParameter('grading', level)
  const b = new Batch()
  b.face(0xffffff, [-140, 0, -580], [-140, 0, 580], [140, 0, 580], [140, 0, -580])
  const road = instance(root, 'Wet avenue', b.mesh(lights.app, true), mat, detail)
  mat.setParameter('worn', lights.maps.asphalt)
  if (!waves || !wiped || !lights.maps.detail) return (s: number) => road.setLocalPosition(0, 0, -s)
  const mirror = new Entity('Rainwater reflection')
  mirror.addComponent('camera', { priority: -4, layers: [LAYERID_WORLD, reflected] })
  mirror.addComponent('script')
  const planar = mirror.script?.create(PlanarRenderer, {
    properties: {
      sceneCameraEntity: camera,
      planePoint: new Vec3(0, 0, 0),
      planeNormal: new Vec3(0, 1, 0),
      mipmaps: true,
      hdr: true,
      scale: 0.56,
    },
  })
  if (!planar) throw new Error('Missing road reflection')
  root.addChild(mirror)
  mat.setParameter('wetView', lights.maps.sky)
  mat.setParameter('wetMatrix', planar.viewProjectionMatrix.data)
  mat.setParameter('tyreWash', wiped)
  mat.setParameter('rippleOrigin', waves.origin)
  mat.setParameter('wakeSurface', waves.waves)
  mat.setParameter('drains', ironwork(lights.app))
  mat.setParameter('fracture', lights.maps.detail.fracture)
  mat.setParameter('aggregate', lights.maps.detail.aggregate)
  mat.setParameter('asphaltNormal', lights.maps.detail.aggregateNormal)
  mat.setParameter('asphaltHeight', lights.maps.detail.height)
  mat.setParameter('wearNormal', lights.maps.detail.normal)
  return (s: number, q: Quality, scale: number) => {
    road.setLocalPosition(0, 0, -s)
    planar.scale = q === 'low' ? 0.24 : (q === 'medium' ? 0.31 : 0.4375) * scale
    mat.setParameter('wetView', planar.frameUpdate() ?? lights.maps.sky)
  }
}
