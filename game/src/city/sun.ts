import {
  type AppBase,
  BLEND_NORMAL,
  BoundingBox,
  type CameraComponent,
  Color,
  CULLFACE_FRONT,
  CULLFACE_NONE,
  Entity,
  LAYERID_WORLD,
  SEMANTIC_POSITION,
  SHADERLANGUAGE_GLSL,
  SHADERLANGUAGE_WGSL,
  ShaderMaterial,
  StandardMaterial,
  type Texture,
  Vec3,
} from 'playcanvas'
import { lines } from '../shaders/filtering.ts'
import { painted } from '../shaders/numerics.ts'
import { driverFinish, fibres, occlusion, specularFilter } from '../shaders/surfaces.ts'
import type { BusView } from '../simulation/bus.ts'
import { elevation, offset, stops } from '../simulation/streets.ts'
import { cityAirWGSL } from '../world/daylight.generated.ts'
import { enabled, output } from '../world/exposure.ts'
import { attenuateShadows } from '../world/extensions.ts'
import type { Quality, Surfaces } from '../world/light.ts'
import { motes } from '../world/motes.ts'
import { projectFromEye } from '../world/projection.ts'
import { dawnGLSL, declarations, morningGLSL, skyFunctions, vertexWGSL } from '../world/sky.ts'
import { lanternFinish } from './architecture/lantern.ts'
import { altitude, azimuth } from './daylight.ts'
import { coachDeclarations, coachDetails, coachNormals, coachVarying, coachVertex } from './finishes.ts'
import type { CityMaps } from './index.ts'
import { cabin, indirect, shopLight, type volumes } from './indirect.ts'
import { passengerLight } from './passenger-light.ts'

const sunVector = new Float32Array([
  Math.sin(azimuth) * Math.cos(altitude),
  Math.sin(altitude),
  -Math.cos(azimuth) * Math.cos(altitude),
])

const coachContact = `
uniform busPivot: vec4f;
uniform tailDirection: vec2f;
fn contact(delta: vec2f, direction: vec2f, sectionLength: f32) -> f32 {
  let edge = vec2f(abs(dot(delta, vec2f(direction.y, -direction.x))) - 1.04, abs(dot(delta, direction) - sectionLength * 0.5) - sectionLength * 0.48);
  return 1.0 - smoothstep(0.0, 1.16, length(max(edge, vec2f(0.0))));
}
`

const atmosphere = `
let pier = uniform.archStone;
let haze = cityHaze(color, rangeToEye, ray, uniform.sunVector, world.y, pier);
let depth = haze.depth;
let intoSun = haze.intoSun;
color = haze.color;
if (uniform.luxMist > 0.5 && world.y < 6.0 && ray.y< -0.01 && world.x > 5.0 && world.x < 440.0 && world.z < 108.0) {
 // Integrate until the bank or bridge cuts off the sight line. The sun picks out the top of the vapour.
 let begin = max(0.0, (uniform.view_position.y - 4.0)/-ray.y);
 let end = min(rangeToEye, (uniform.view_position.y + 58.0)/-ray.y);
 let stepLength = max(0.0, end - begin) / 12.0;
 var mistDepth = 0.0;
 var scatter = 0.0;
 for (var i = 0;i < 12;i++) {
  var p = uniform.view_position + ray * (begin + (f32(i) + 0.5) * stepLength);
  let q = vec2f(p.x - 0.209 * p.z, p.z + 0.209 * p.x) * 0.034 + vec2f(0.007 * uniform.dawnTime, 0.0);
  let cloud = noiseAt(q) * 0.72 + noiseAt(q * 3.1) * 0.28;
  let cliff = min(min(p.x - 5.0, 338.0 - p.x), min(94.0 - p.z, p.z + 321.0));
  let h = (p.y + 29.0) * 0.052 - 0.65 * sin(p.x * 0.054 - p.z * 0.017) - (cloud - 0.5) * 1.44;
  let reach = smoothstep(0.0, 59.0, cliff);
  let river = abs(p.x - 211.0 - 14.0*sin(p.z*0.056));
  let strip = (p.y+10.0+cloud*14.0)*0.141;
  let curl = smoothstep(0.31,0.72,cloud) * exp(-strip*strip) * (1.0-smoothstep(12.0,103.0,river));
  let haze = reach * (smoothstep(0.04, 0.77, cloud) * exp(-h * h * 1.83) + 1.58*curl);
  mistDepth += haze * stepLength;
  scatter += haze * max(0.0,h+0.62) * stepLength * (1.0-0.61*exp(-abs(p.z+254.0)*0.059));
 }
 let opacity = 1.0 - exp(-mistDepth * 0.0064 * (1.0 - 0.61 * pier));
 color = mix(color, vec3f(0.427, 0.495, 0.623) + vec3f(0.621, 0.354, 0.143) * intoSun * scatter / (0.65 + mistDepth), opacity);
}
let shafts = rays(ray);
var sunPath = 0.48;
#if defined(LIGHT0CASTSHADOW) && defined(LIGHT0SHADOW_PCF)
 if (uniform.luxMist > 0.5 && depth > 3.0 && intoSun > 0.14) {
  let stride = (uniform.light0_shadowMatrix * vec4f(ray * min(78.0, depth) / 7.0, 0.0)).xyz;
  var p = (uniform.light0_shadowMatrix * vec4f(uniform.view_position + ray * 6.0, 1.0)).xyz;
  var sum = 0.0;
  for (var j = 0;j < 7;j++) {
    sum += textureSampleCompareLevel(light0_shadowMap, light0_shadowMapSampler, p.xy, p.z);
    p += stride;
  }
  sunPath = 0.14 + 0.86 * sum / 7.0;
 }
#endif
color = citySunlight(color, ray, uniform.sunVector, intoSun, shafts, depth, sunPath, pier);`

// WebGPU validates every bound texture, even in an unused branch. Only the bus
// can bind these targets. Materials drawn into the reflections must omit them.
const busReflections = `
  var reflectFront: texture_2d<f32>;
  var reflectFrontSampler: sampler;
  var reflectTail: texture_2d<f32>;
  var reflectTailSampler: sampler;
  var reflectEnd: texture_2d<f32>;
  var reflectEndSampler: sampler;
  uniform reflectFrontVP: mat4x4f;
  uniform reflectTailVP: mat4x4f;
  uniform reflectEndVP: mat4x4f;
  uniform reflectionOn: vec4f;
`

function sampledTexture(name: string) {
  return `var ${name}: texture_2d<f32>;\nvar ${name}Sampler: sampler;`
}

const stone = `
var uv = vec2f(dot(world.xz, normalize(dVertexNormalW.zx * vec2f(1.0, -1.0) + 0.00001)), world.y);
let uvSpan = fwidth(uv);
let distanceFade = 1.0 - smoothstep(47.0, 216.0, rangeToEye);
let paint = painted3(vVertexColor.rgb);
let plaster = textureSample(masonry, masonrySampler, uv * 0.238).rgb;
if (abs(normal.y) < 0.45 && paint.r>paint.b * 0.98 && paint.r > 0.072) {
 color *= mix(vec3f(1.0), 0.31 + plaster * vec3f(1.07, 1.255, 1.42), distanceFade);
 let dirt = noiseAt(uv * vec2f(1.18, 0.32));
 color *= 0.76 + 0.346 * dirt + 0.123 * noiseAt(uv * 14.1);
 color *= mix(0.911, 1.0, smoothstep(0.21, 0.57, noiseAt(uv * vec2f(4.29, 0.19))));
 if (paint.r < 0.51 || world.y< -0.5) {
   var courses = uv * vec2f(1.18, 2.4);
   courses.x += fract(floor(courses.y) * 0.5);
   color *= 1.0 - 0.33 * distanceFade * gridCoverage(courses, vec2f(0.05), uvSpan * vec2f(1.18, 2.4));
   color *= 0.85 + 0.28 * speckle(floor(courses));
 }
} else if (paint.b>paint.r * 1.65 && paint.r < 0.058 && abs(normal.y) < 0.3) {
 let reflected = reflect(ray, normalize(dVertexNormalW));
 let opposite = vec2f(uv.x + dot(reflected.xz, vec2f(0.83, 0.57)) * 9.0, uv.y + reflected.y * 12.0);
 let arch = abs(fract(opposite * vec2f(0.291, 0.281)) - 0.5);
 let opening = (1.0 - smoothstep(0.17, 0.22, arch.x)) * (1.0 - smoothstep(0.28, 0.31, arch.y));
 let glint = smoothstep(0.22, 0.77, noiseAt(opposite * 0.151));
 let ghost = mix(vec3f(0.151, 0.107, 0.079), vec3f(0.014, 0.019, 0.02), opening) * (0.28 + 0.85 * glint);
 let lightSky = pow(heavens(reflected), vec3f(2.2));
 color += mix(ghost, 0.34 * lightSky, smoothstep(0.21, 0.6, reflected.y)) * (0.45 + 0.4 * visibility);
 color += vec3f(0.48, 0.27, 0.11) * pow(max(0.0, dot(reflected, uniform.sunVector)), 125.0);
} else if (abs(normal.y) > 0.30 && abs(normal.y) < 0.95) {
 var slate = uv * vec2f(3.9, 5.6);
 slate.x += 0.5 * floor(slate.y);
 let seam = gridCoverage(slate, vec2f(0.09), uvSpan * vec2f(3.9, 5.6));
 color *= 1.0 - distanceFade * (0.29 * seam - 0.25 * speckle(floor(slate)) + 0.089);
}
if (vVertexColor.a < 0.99) {
  let above = painted(vVertexColor.a) * 30.0 - 4.0;
  let base = 1.0 - smoothstep(0.0, 0.92, above);
  let lip = exp(-abs(above - 4.09) * 5.4);
  let windowEdge = abs(fract((above - 6.097) / 3.36 + 0.5) - 0.5) * 3.36;
  let sill = exp(-abs(windowEdge - 1.13) * 6.0) * smoothstep(4.44, 4.85, above);
  color *= 1.0 - distanceFade * (0.47 * base + 0.31 * lip + 0.22 * sill) * (0.48 + 0.52 * (1.0 - visibility));
}
color += (paint + 0.035) * windowLight(world, normal);
color *= shelterShadow(world, normal);
if (uniform.archStone > 0.5) {
 color *= 0.61 + 0.39 * smoothstep(-0.91, 0.16, normal.y);
 color *= select(vec3f(0.871, 0.746, 0.592), vec3f(1.397, 1.28, 1.12), paint.r > 0.851);
}
if (paint.r > 0.89 && paint.g > 0.27 && paint.g < 0.72 && paint.b < 0.235) { color += paint * 1.7; }
`

const road = `
var p = world.xz;
let gravel = textureSampleBias(tarmac, tarmacSampler, p * 0.34, -0.43).rgb;
let patches = textureSampleBias(tarmac, tarmacSampler, vec2f(p.x * 0.752 - p.y * 0.66, p.x * 0.66 + p.y * 0.752) * 0.072, -0.45).rgb;
let fine = dot(gravel, vec3f(0.24, 0.6, 0.16));
var wear = noiseAt(p * 0.56) * 0.56 + noiseAt(p * 2.7) * 0.18 + patches.g * 0.83;
let lane = abs(vUv0.x);
let longWear = noiseAt(vec2f(vUv0.x * 1.63, vUv0.y * 0.12));
let path = (1.0 - smoothstep(0.142, 0.69, abs(abs(lane - 3.0) - 0.96))) * (0.47 + 0.73 * longWear);
let edgeWear = smoothstep(4.58, 6.42, lane);
let stripe = abs(1.48 + noiseAt(vec2f(1.0, vUv0.y * 0.29)) * 0.14 - lane);
var tar = 1.0 - smoothstep(0.116, 0.16, stripe + 0.023 * noiseAt(p * 12.0));
tar *= smoothstep(0.41, 0.47, noiseAt(vec2f(3.28, floor(vUv0.y * 0.112))));
let drips = noiseAt(p * 23.0);
color *= mix(0.34 + 3.86 * fine + 0.53 * wear, 1.0, smoothstep(28.0, 100.0, rangeToEye)) * (1.0 - path * 0.116);
let coarse = textureSampleBias(tarmac, tarmacSampler, p * 0.609, -0.52).g;
let nearRoad = 1.0 - smoothstep(15.0, 56.0, rangeToEye);
let aggregate = textureSampleBias(tarmac, tarmacSampler, p * 0.102, -0.54).rgb;
let chip = dot(aggregate, vec3f(0.212, 0.674, 0.114));
color *= mix(1.0, clamp(0.17 + chip * 3.23 + coarse * 1.05, 0.48, 2.0), nearRoad);
color *= 0.81 + 0.38 * longWear + 0.15 * drips - 0.207 * tar;
color *= 1.0 - edgeWear * 0.19 * wear;
color += vec3f(0.028, 0.021, 0.017) * smoothstep(0.085, 0.18, coarse);
let variance = normalVariance(normal);
let facing = dot(reflect(ray, normal), uniform.sunVector);
let open = 1.0 - 0.53 * nearRoad * (1.0 - smoothstep(0.128, 0.264, 0.71 * fine + 0.29 * coarse));
let shadow = microShadow(dot(normal, uniform.sunVector), open);
let lightFall = filteredGlint(facing, 29.0, variance) * (0.46 + 0.54 * shadow);
color += vec3f(1.0, 0.54, 0.21) * lightFall * (0.08 + 0.92 * visibility) * (0.149 + 0.38 * wear + 0.29 * path + 0.18 * tar) * (0.27 + fine + 0.49 * drips + chip * 2.36);
let sparkle = filteredGlint(facing, 196.0, variance) * shadow;
color += vec3f(1.0, 0.452, 0.138) * sparkle * visibility * nearRoad * (0.23 + smoothstep(0.24, 0.42, chip) * 1.31);
let gutter = smoothstep(5.2, 6.42, lane);
color *= 1.0 - 0.25 * gutter * (1.0 - drips);
let delta = p - uniform.busPivot.xy;
let shade = max(contact(delta, uniform.busPivot.zw, 10.48), contact(delta, uniform.tailDirection, 7.59));
let forward = vec2f(dot(delta, vec2f(uniform.busPivot.w, -uniform.busPivot.z)), dot(delta, uniform.busPivot.zw));
let aft = vec2f(dot(delta, vec2f(uniform.tailDirection.y, -uniform.tailDirection.x)), dot(delta, uniform.tailDirection));
let tyres = min(length(vec2f(abs(forward.x) - 1.12, min(abs(forward.y - 7.5), abs(forward.y - 1.65)))), length(vec2f(abs(aft.x) - 1.12, aft.y - 4.65)));
color *= (1.0 - 0.94 * shade) * (0.18 + 0.82 * smoothstep(0.04, 0.77, tyres));`

const pavement = `
 var p = world.xz;
 let tile = textureSample(masonry, masonrySampler, p * 0.343).rgb;
 color *= 0.28 + 1.04 * tile;
 color *= 0.81 + 0.24 * noiseAt(p * vec2f(2.67, 1.311)) + 0.138 * noiseAt(p * 17.3);
 var g = vUv0 * vec2f(1.62, 1.17);
 g.y += 0.5 * floor(g.x);
 var uv = abs(fract(g) - 0.5);
 let fade = 1.0 - smoothstep(26.0, 76.0, rangeToEye);
 color *= 1.0 - fade * (0.25 * smoothstep(0.455, 0.5, max(uv.x, uv.y)) + 0.16 * speckle(floor(g)));
 if (abs(normal.y) < 0.5) { color *= 0.73; }
 color *= 1.0 - 0.36 * smoothstep(2.64, 3.54, vUv0.x) - 0.21 * exp(-abs(vUv0.x - 0.257) * 8.0);
 color += litArgs_albedo * windowLight(world, normal);
 color *= shelterShadow(world, normal);
`

const leaves = `
if (rangeToEye < 3.6) { discard; }
let specks = noiseAt(world.xz * 1.86 + world.y) + 0.41 * noiseAt(world.xy * 5.7);
let rim = pow(1.0 - abs(dot(normal, ray)), 2.0);
color *= vec3f(0.74, 0.87, 0.61) * (0.46 + 0.76 * specks);
color += vec3f(0.56, 0.292, 0.039) * (0.13 + 0.64 * rim) * specks * sunward * visibility;
color += 0.34 * litArgs_albedo * sunward * (0.31 + 0.69 * visibility);`

const reflectedStreet = `
let bounced = reflect(ray, normal);
let skyColor = pow(heavens(normalize(vec3f(bounced.x, abs(bounced.y) * 0.71, bounced.z))), vec3f(2.2));
let facing = visibility * filteredGlint(dot(bounced, uniform.sunVector), 92.0, normalVariance(normal));
let rim = pow(1.0 - clamp(abs(dot(normal, ray)), 0.0, 1.0), 3.0);
let samplePoint = world + bounced * 15.0;
let facade = vec2f(samplePoint.x + samplePoint.z, samplePoint.y);
let frame = abs(fract(facade / vec2f(2.96, 3.54)) - 0.5);
let pane = (1.0 - smoothstep(0.206, 0.246, frame.x)) * (1.0 - smoothstep(0.305, 0.362, frame.y));
let skyline = 0.26 + 0.26 * noiseAt(facade * 0.067) + 0.1 * noiseAt(facade * 0.74);
let trees = noiseAt(facade * 0.36) + noiseAt(facade * 1.86) * 0.17;
var buildings = mix(vec3f(0.28, 0.183, 0.105), vec3f(0.024, 0.043, 0.049), pane);
buildings = mix(buildings, vec3f(0.036, 0.054, 0.023), smoothstep(0.46, 0.59, trees));
var env = mix(buildings, skyColor * 1.36, smoothstep(skyline - 0.055, skyline + 0.055, bounced.y));
env = mix(vec3f(0.046, 0.036, 0.031), env, smoothstep(-0.28, 0.058, bounced.y));
env += vec3f(1.0, 0.56, 0.18) * facing * 1.29;`
const driver = `
 let width = length(fwidth(vLocal.xy));
 let fibre = (noiseAt(vLocal.xy * 156.0) - 0.5) * (1.0 - smoothstep(0.003, 0.009, width));
 color *= 0.96 + 0.16 * fibre;
 color += driverFinish(vLocal, normal, -ray, uniform.sunVector, visibility, litArgs_albedo) + 0.083 * litArgs_albedo;
`

const body =
  reflectedStreet +
  `
let tag = painted(vVertexColor.a);
let coat = step(0.16,tag);
let enamel = step(0.78, vVertexColor.a);
let spray = (1.0 - smoothstep(0.19, 0.72, vLocal.y)) * (0.31 + 0.69 * noiseAt(vLocal.xz * 17.0 + vLocal.y));
let height = smoothstep(0.03, 2.38, vLocal.y);
let streetShade = mix(0.74, 1.14, height);
let roadSide = 1.0 - smoothstep(-0.16, 0.22, bounced.y);
let band = exp(-abs(bounced.y - 0.19) * 7.0);
let skim = mix(vec3f(0.16, 0.145, 0.154), vec3f(0.59, 0.325, 0.144), visibility);
color *= mix(1.0, streetShade * (1.0 - 0.18 * spray), enamel);
color += litArgs_albedo * enamel * vec3f(0.205, 0.113, 0.074) * (0.61 + 0.39 * height);
${coachDetails}
if (enamel > 0.5 && abs(normal.y) < 0.42 && abs(vLocal.x) > 1.19) {
  let front = vLocal.z < 0.0;
  let activePane = select(uniform.reflectionOn.y, uniform.reflectionOn.x, front);
  if (activePane > 0.5) {
    let samplePos = vec4f(world + bounced * 0.046, 1.0);
    var uv = getGrabScreenPos((select(uniform.reflectTailVP * samplePos, uniform.reflectFrontVP * samplePos, front)));
    let edge = smoothstep(0.0, 0.065, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
    let street = select(textureSampleLevel(reflectTail, reflectTailSampler, uv, 0.0).rgb, textureSampleLevel(reflectFront, reflectFrontSampler, uv, 0.0).rgb, front);
    color += min(street, vec3f(1.7)) * (0.034 + 0.142 * rim) * edge * (1.0 - 0.58 * spray);
  }
}
if (vVertexColor.a > 0.46 && vVertexColor.a < 0.62) { color += litArgs_albedo * (0.51 + uniform.brakeLights * step(litArgs_albedo.g, 0.08) * 1.45); }
if (vVertexColor.a > 0.63 && vVertexColor.a < 0.75) { color += litArgs_albedo * 3.1; }
if (abs(vVertexColor.a - 0.319) < 0.012) {
 var p = vec2f(dot(vLocal, vec3f(0.95, 0.0, 0.313)), dot(vLocal, vec3f(0.146, 0.885, -0.441)));
 let distanceToSymbol = abs(vec2f(abs(p.x) - 0.013, p.y));
 let lamp = select(uniform.doorState.y, uniform.doorState.x, p.x < 0.0);
 if (distanceToSymbol.x < 0.011 && distanceToSymbol.y < 0.018) {
  let edge = distanceToSymbol.x > 0.007 || distanceToSymbol.y > 0.014;
  color = select(select(vec3f(0.018, 0.021, 0.027), vec3f(2.16, 0.83, 0.07), lamp > 0.0 && abs(p.y) < 0.007), vec3f(0.107, 1.67, 0.689), lamp > 2.0 || (lamp > 1.0 && edge));
 }
}
if (abs(vVertexColor.a - 0.38) < 0.012) { color = vec3f(0.186, 0.074, 0.006) + vec3f(2.93, 1.38, 0.128) * uniform.doorState.z; }
`
const glass =
  reflectedStreet +
  `
let filmUV = vec2f(vLocal.x+vLocal.z,vLocal.y);
let span = fwidth(filmUV);
let street = facade * vec2f(0.4, 0.292);
let unit = abs(fract(street) - 0.5);
let paneEdge = smoothstep(0.006, 0.035, abs(unit.x - 0.244));
let shadowLine = mix(0.38, 1.0, smoothstep(0.0, 0.194, bounced.y + 0.132));
let sill = 1.0 - smoothstep(0.035, 0.066, abs(unit.y - 0.318));
let gap = step(0.51, noiseAt(vec2f(floor(street.x * 0.26), 1.0)));
let foliage = noiseAt(facade * 1.713) + 0.48 * noiseAt(facade * 6.45);
var bank = mix(vec3f(0.012, 0.036, 0.048), vec3f(0.397, 0.262, 0.111), smoothstep(0.67, 0.97, foliage));
let crown = smoothstep(0.425, 0.565, trees + 0.125 * foliage);
bank += vec3f(0.624, 0.36, 0.15) * smoothstep(1.05, 1.42, foliage) * max(0.0, bounced.y + 0.45);
var reflectedWall = (mix(vec3f(0.402, 0.251, 0.153), vec3f(0.043, 0.093, 0.132), pane) + vec3f(0.16, 0.103, 0.071) * sill) * (0.58 + 0.42 * paneEdge);
reflectedWall = mix(reflectedWall, bank, crown);
let cut = smoothstep(0.083, 0.136, bounced.y + 0.156 * gap - 0.12 * noiseAt(facade * 0.184));
var lightField = mix(reflectedWall, skyColor * 1.68, cut * (1.0 - crown * (1.0 - smoothstep(0.11, 0.47, bounced.y))));
lightField *= 0.694 + 0.388 * smoothstep(-0.23, 0.16, bounced.y);
color = mix(vec3f(0.005, 0.023, 0.042), lightField * shadowLine, 0.56 + 0.42 * rim) + vec3f(1.0, 0.51, 0.24) * facing * 2.7;
color *= 0.69 + 0.38 * smoothstep(-0.49, 0.18, bounced.y);
let pointOnGlass = vec4f(world + bounced * 0.046, 1.0);
var streetLight: vec3f;
var activeGlass: f32;
if (vVertexColor.a < 0.25) {
 activeGlass = uniform.reflectionOn.z;
 streetLight = textureSampleLevel(reflectEnd, reflectEndSampler, getGrabScreenPos(uniform.reflectEndVP * pointOnGlass), 0.0).rgb;
} else if (vVertexColor.a < 0.725) {
 activeGlass = uniform.reflectionOn.y;
 streetLight = textureSampleLevel(reflectTail, reflectTailSampler, getGrabScreenPos(uniform.reflectTailVP * pointOnGlass), 0.0).rgb;
} else {
 activeGlass = uniform.reflectionOn.x;
 streetLight = textureSampleLevel(reflectFront, reflectFrontSampler, getGrabScreenPos(uniform.reflectFrontVP * pointOnGlass), 0.0).rgb;
}
var coating = vec3f(0.003, 0.011, 0.024) + streetLight * vec3f(0.206, 0.299, 0.332) * (0.58 + rim * 0.83);
coating += vec3f(0.17, 0.089, 0.02) * facing;
color = mix(color, coating, activeGlass * 0.87);
if (uniform.reflectionOn.w > 0.5 && vVertexColor.a > 0.25) {
  color = vec3f(0.008, 0.015, 0.022) + color * (0.14 + 0.46 * rim);
}
if(rangeToEye<14.0) {
  let streak = noiseAt(filmUV*vec2f(37.0,2.0));
  let sweep = length(filmUV-vec2f(0.46,-0.87));
  let scratch = smoothstep(0.83,0.97,noiseAt(vec2f(sweep*174.0,filmUV.x*2.9))) * (1.0-smoothstep(0.0015,0.009,span.x+span.y));
  let film = (0.11*streak*streak+0.23*scratch)*(1.0-smoothstep(3.0,14.0,rangeToEye));
  color = mix(color,color*0.67+vec3f(0.14,0.165,0.19)+vec3f(1.0,0.71,0.48)*facing*0.41,film);
}
`

export function sunlight(
  app: AppBase,
  camera: Entity,
  sky: Texture,
  maps: CityMaps,
  shared: Surfaces,
  layer: number,
  rear: number,
  baked: ReturnType<typeof volumes>,
) {
  const sun = new Entity('Pétrusse · sun')
  const box = new BoundingBox(new Vec3(), new Vec3(94, 57, 94))
  sun.addComponent('light', {
    type: 'directional',
    intensity: 3.88,
    color: new Color(1, 0.795, 0.599),
    shadowBounds: box,
    castShadows: true,
    normalOffsetBias: 0.035,
    shadowBias: 0.18,
  })
  sun.setEulerAngles(-90 + (altitude * 180) / Math.PI, (-azimuth * 180) / Math.PI, 0)
  if (sun.light) sun.light.layers = [LAYERID_WORLD, layer, rear]
  app.root.addChild(sun)
  const dome = new Entity('Luxembourg · morning')
  const cloud = new ShaderMaterial({
    uniqueName: 'PetrusseDawn',
    attributes: { aPosition: SEMANTIC_POSITION },
    ...dawnGLSL,
    vertexWGSL,
    fragmentWGSL: `
 varying ray: vec3f;
${skyFunctions}
 ${output}
 @fragment
 fn fragmentMain(input: FragmentInput) -> FragmentOutput {
   var output: FragmentOutput;
  let d = normalize(ray);
  let r = length(d - uniform.sunVector);
  let sampleDir = normalize(vec3f(d.x, d.y + max(0.0, d.y - uniform.sunVector.y) * 1.56, d.z));
  let c = heavens(sampleDir);
  var color = pow(c, vec3f(2.23)) * vec3f(0.85, 0.89, 1.04) * (0.74 + 1.75 * pow(c.r, 7.0));
  color += vec3f(1.0, 0.56, 0.23) * (0.19 * exp(-r * 4.8) + 1.91 * exp(-r * 26.0) + 0.25 * rays(d));
  color += vec3f(1.0, 0.56, 0.31) * 0.39 * exp(-abs(r - 0.081) * 186.0);
  color += vec3f(14.0, 11.0, 6.0) * (1.0 - smoothstep(0.017, 0.021, r));
  output.color = vec4f(displayLight(color), 1.0);
   return output;
 }`,
  })
  cloud.cull = CULLFACE_FRONT
  cloud.depthWrite = false
  cloud.setParameter('dawnMap', sky)
  cloud.setParameter('sunVector', sunVector)
  cloud.update()
  dome.addComponent('render', { type: 'sphere', material: cloud, castShadows: false })
  dome.setLocalScale(1700, 1700, 1700)
  app.root.addChild(dome)
  const specks = app.graphicsDevice.isWebGL2 ? null : motes(app, sunVector, true, layer, output)
  const pivot = new Float32Array(4),
    tail = new Float32Array(2)
  const bakery = new Float32Array(3)
  const shelter = new Float32Array(3),
    shelterAxis = new Float32Array(2)
  const platforms = stops.map(({ kerb, height }) => {
    const p = offset(kerb, 3.015, 3.54)
    return { origin: [p.x, elevation(p.x, p.z) + height, p.z], axis: [Math.cos(p.h), Math.sin(p.h)] } as const
  })
  const opening = new Float32Array(2)
  const materials: StandardMaterial[] = []
  function material(
    name: string,
    finish = '',
    options: { linear?: boolean; interior?: boolean; textures?: Record<string, Texture> } = {},
  ) {
    const { linear, interior, textures = {} } = options
    const mat = new StandardMaterial()
    mat.name = name
    mat.diffuse.set(1, 1, 1)
    mat.diffuseVertexColor = true
    mat.vertexColorGamma = !linear
    mat.cull = CULLFACE_NONE
    mat.twoSidedLighting = true
    mat.gloss = 0.25
    if (app.graphicsDevice.isWebGL2) {
      mat.shaderChunksVersion = '2.24'
      mat.getShaderChunks(SHADERLANGUAGE_GLSL).set('endPS', morningGLSL)
      materials.push(mat)
      return mat
    }
    projectFromEye(mat, `output.vLocal = vertex_position.xyz;${finish === body ? coachVertex : ''}`)
    const chunks = mat.getShaderChunks(SHADERLANGUAGE_WGSL)
    chunks.set('litUserDeclarationVS', `varying vLocal: vec3f;\n${finish === body ? coachVarying : ''}`)
    if (finish === body) chunks.set('normalMapPS', coachNormals)
    chunks.set(
      'litUserDeclarationPS',
      declarations +
        cityAirWGSL +
        painted +
        lines +
        (finish === road || finish.startsWith(reflectedStreet) ? specularFilter : '') +
        (finish === road ? occlusion : '') +
        (finish === body ? coachDeclarations : '') +
        (finish === driver ? driverFinish : '') +
        (finish === passengerLight ? fibres : '') +
        `
  varying vLocal: vec3f;
  ${finish === body || finish === glass ? busReflections : ''}
  ${coachContact}
  ${Object.keys(textures).map(sampledTexture).join('\n')}
  uniform luxMist: f32;
  uniform archStone: f32;
  ${finish === body ? 'uniform brakeLights: f32;\nuniform doorState: vec3f;' : ''}
  uniform bakery: vec3f;
  var<private> visibility: f32 = 1.0;
  ${finish === stone || finish === pavement ? shopLight : ''}
  ${enabled('indirect') ? indirect : 'fn streetLight(p: vec3f,n: vec3f) -> vec3f {return vec3f(0.0);}'}
  ${interior && enabled('saloon') ? cabin : ''}`,
    )
    chunks.set(
      'ambientPS',
      enabled('indirect')
        ? 'fn addAmbient(n: vec3f) { dDiffuseLight += streetLight(vPositionW+n*1.12,n); }'
        : `
   fn addAmbient(n: vec3f) {
    let sky = 0.5 + 0.5 * n.y;
    dDiffuseLight += mix(vec3f(0.157, 0.11, 0.087), vec3f(0.362, 0.445, 0.618), sky) + vec3f(0.028, 0.029, 0.035);
   }`,
    )
    attenuateShadows(mat, 'visibility = shadow;')
    chunks.set(
      'endPS',
      `
   var color = combineColor(litArgs_albedo, litArgs_sheen_specularity, litArgs_clearcoat_specularity) + litArgs_emission;
   let world = vPositionW;
   let normal = litArgs_worldNormal;
   let ray = normalize(world - uniform.view_position);
   let rangeToEye = length(world - uniform.view_position);
   let sunward = max(0.0, dot(ray, uniform.sunVector));
${interior && enabled('saloon') ? 'color=lightCabin(color,world,normal,litArgs_albedo);' : ''}
   ${finish}
   ${atmosphere}
   output.color = vec4f(gammaCorrectOutput(toneMap(color)), output.color.a);`,
    )
    mat.setParameter('streetLightMap', baked.street)
    mat.setParameter('bakery', bakery)
    mat.setParameter('shelter', shelter)
    mat.setParameter('shelterAxis', shelterAxis)
    if (interior) {
      mat.setParameter('saloonMap', baked.seats)
      mat.setParameter('doorOpening', opening)
    }
    mat.setParameter('sunVector', sunVector)
    mat.setParameter('dawnMap', sky)
    for (const [name, texture] of Object.entries(textures)) mat.setParameter(name, texture)
    mat.setParameter('archStone', 0)
    mat.setParameter('busPivot', pivot)
    mat.setParameter('tailDirection', tail)
    materials.push(mat)
    return mat
  }
  const masonry = material('Luxembourg stone', stone, {
    textures: { masonry: maps.limestone, slopeMap: maps['limestone-normal'] },
  })
  masonry.getShaderChunks(SHADERLANGUAGE_WGSL).set(
    'normalMapPS',
    `
 fn getNormal() {
 let n = normalize(dVertexNormalW);
 let direction = normalize(vec2f(n.z, -n.x) + 0.0001);
 var p = vec2f(dot(vPositionW.xz, direction), vPositionW.y);
 let slope = textureSample(slopeMap, slopeMapSampler, p * 0.238).rg - 0.5;
 let nearWall = 1.0 - smoothstep(14.0, 75.0, distance(vPositionW, uniform.view_position));
 dNormalW = normalize(n + vec3f(direction.x * slope.x, slope.y, direction.y * slope.x) * nearWall * 0.49);
 }`,
  )
  const sidewalk = material('Paving slabs', pavement, { textures: { masonry: maps.limestone } })
  const asphalt = material('Asphalt', road, {
    textures: { tarmac: maps.asphalt, slopeMap: maps['asphalt-normal'] },
  })
  for (const m of [asphalt, sidewalk]) {
    if (app.graphicsDevice.isWebGPU) m.diffuseMap = m === asphalt ? maps.asphalt : maps.limestone
    m.getShaderChunks(SHADERLANGUAGE_WGSL).set(
      'diffusePS',
      `${painted}fn getAlbedo() {dAlbedo=painted3(vVertexColor.rgb);}`,
    )
  }
  asphalt.getShaderChunks(SHADERLANGUAGE_WGSL).set(
    'normalMapPS',
    `
 fn getNormal() {
  let slope = textureSampleBias(slopeMap, slopeMapSampler, vPositionW.xz * 0.34, -0.44).rg - 0.5;
  let fade = 1.0 - smoothstep(12.0, 56.0, distance(vPositionW, uniform.view_position));
  dNormalW = normalize(dVertexNormalW + vec3f(slope.x, 0.0, slope.y) * fade * 0.51);
 }`,
  )
  const gardens = material(
    'Gardens',
    `
 var p = world.xz * 0.19;
 let grass = textureSample(turf, turfSampler, p).rgb;
 let worn = noiseAt(p * 0.87);
 let closeToEye = 1.0 - smoothstep(54.0, 174.0, rangeToEye);
 color *= mix(vec3f(0.83, 0.879, 0.79), mix(grass * 2.7, grass * 1.95, worn), closeToEye);
 color *= 0.69 + 0.38 * noiseAt(p * 0.49);
`,
    { textures: { turf: shared.turf } },
  )
  const foliage = material('Lime canopy', leaves)
  foliage.opacityMap = foliage.diffuseMap = shared.foliage.diffuseMap
  foliage.opacityMapChannel = 'a'
  foliage.alphaTest = 0.5
  foliage.alphaToCoverage = true
  foliage.twoSidedLighting = false
  const bark = material('City bark', 'if (rangeToEye<3.25)  { discard; }')
  bark.diffuseMap = shared.bark.diffuseMap
  const bus = material('317 enamel', body, {
    linear: true,
    interior: true,
    textures: { finishMap: shared.finishMap },
  })
  if (app.graphicsDevice.isWebGL2) {
    const chunks = bus.getShaderChunks(SHADERLANGUAGE_GLSL)
    chunks.set('litUserDeclarationVS', 'varying vec3 vLocal;')
    chunks.set('litUserMainEndVS', 'vLocal = vertex_position.xyz;')
    chunks.set(
      'emissivePS',
      `
      varying vec3 vLocal;
      uniform float brakeLights;
      uniform vec3 doorState;
      void getEmission() {
        dEmission = vec3(0.);
        if (vVertexColor.a > 0.46 && vVertexColor.a < 0.62)
          dEmission = dAlbedo * (0.51 + brakeLights * step(dAlbedo.g,0.08)*1.45);
        if (vVertexColor.a > 0.63 && vVertexColor.a < 0.75) dEmission = dAlbedo*3.1;
        if (abs(vVertexColor.a - 0.319) < 0.012) {
          vec2 p = vec2(dot(vLocal,vec3(0.95,0.,0.313)),dot(vLocal,vec3(0.146,0.885,-0.441)));
          float lamp = p.x < 0. ? doorState.y : doorState.x;
          if (abs(abs(p.x)-0.013)<0.011 && abs(p.y)<0.018 && lamp>0.)
            dEmission = lamp>1. ? vec3(0.107,1.67,0.689) : vec3(2.16,0.83,0.07);
        }
        if (abs(vVertexColor.a - 0.38)<0.012) dEmission = vec3(2.93,1.38,0.128)*doorState.z;
      }`,
    )
  }
  bus.gloss = 0.58
  const panes = material('317 saloon windows', glass, { linear: true })
  const windshield = material('317 windscreen', glass, { linear: true })
  for (const m of [panes, windshield]) {
    m.blendType = BLEND_NORMAL
    m.depthWrite = false
    m.opacity = m === panes ? 0.744 : 0.152
  }
  const operator = material('Morning shift', driver, { linear: true, interior: true })
  const joint = material('Bellows', `color *= 0.93; color += 0.07 * litArgs_albedo;`, { linear: true })
  const traffic = material(
    'Morning service',
    reflectedStreet +
      `
  let pigment = painted3(vVertexColor.rgb);
  if (pigment.b > 0.049 && pigment.b>pigment.r * 3.1 && pigment.g > 0.026 && pigment.r < 0.025) {
    color = env * (0.323 + rim * 0.621) + vec3f(0.014, 0.029, 0.042);
  } else if (pigment.r > 0.827 && pigment.g > 0.246 && pigment.b < 0.57) {
    color += pigment * 2.186;
  } else {
    color += env * (0.047 + rim * 0.29);
    color += pigment * rim * 0.14;
  }
`,
  )
  const paint = material(
    'Thermoplastic road paint',
    `
 var p = world.xz * 0.196;
 let stone = textureSampleBias(tarmac, tarmacSampler, p, -0.3).g;
 let closeToEye = 1.0 - smoothstep(11.0, 52.0, rangeToEye);
 let specks = noiseAt(p * 94.0);
 color *= mix(0.96, 0.61 + stone + 0.284 * specks, closeToEye);
 if (closeToEye > 0.1 && stone > 0.338 && specks < 0.31) { discard; }
 let delta = world.xz - uniform.busPivot.xy;
 let shadow = max(contact(delta, uniform.busPivot.zw, 10.48), contact(delta, uniform.tailDirection, 7.59));
 color *= 1.0 - 0.974 * shadow;
`,
    { textures: { tarmac: maps.asphalt } },
  )
  const passengers = material('Passengers', passengerLight, { interior: true })
  const solid = material('Street furniture', 'if (vVertexColor.a<0.5)  { color+=litArgs_albedo*6.37; }')
  const lantern = material('Opaline glass and cast iron', lanternFinish)
  for (const m of materials) m.update()
  const mist = app.graphicsDevice.scope.resolve('luxMist')
  mist.setValue(0)
  const lamps = new Float32Array(3)
  bus.setParameter('doorState', lamps)
  const brake = app.graphicsDevice.scope.resolve('brakeLights')
  brake.setValue(0)
  const time = app.graphicsDevice.scope.resolve('dawnTime')
  let high = false
  const event = app.scene.on('prerender:layer', (view: CameraComponent) =>
    mist.setValue(high && view === camera.camera ? 1 : 0),
  )
  app.on('destroy', () => {
    event.off()
    for (const mat of materials) mat.destroy()
    cloud.destroy()
  })
  function update(run: BusView, q: Quality) {
    high = q === 'high'
    const b = run.body
    const p = camera.getPosition()
    dome.setPosition(p)
    if (sun.light) {
      sun.light.shadowResolution = q === 'high' ? 3072 : q === 'medium' ? 2048 : 1024
      box.center.set(Math.round(p.x / 12) * 12, Math.round(p.y / 8) * 8, Math.round(p.z / 12) * 12)
      sun.light.shadowBounds = box
    }
    let nearest = Infinity
    for (const platform of platforms) {
      const distance = (platform.origin[0] - p.x) ** 2 + (platform.origin[2] - p.z) ** 2
      if (distance < nearest) {
        nearest = distance
        shelter.set(platform.origin)
        shelterAxis.set(platform.axis)
      }
    }
    pivot[0] = run.x
    pivot[1] = run.z
    pivot[2] = Math.sin(b.h)
    pivot[3] = -Math.cos(b.h)
    tail[0] = -Math.sin(b.tail)
    tail[1] = Math.cos(b.tail)
    for (let i = 0; i < 2; i++) {
      const bit = 1 << i
      opening[i] = run.doors & bit ? run.door : 0
      lamps[i] = run.doors & bit && run.door > 0.2 ? 3 : run.eligible & bit ? 2 : run.aligned & bit ? 1 : 0
    }
    lamps[2] = run.kneel
    brake.setValue(Number(b.braking || run.service !== 'driving'))
    time.setValue(run.ticks / 120)
  }
  return {
    sun,
    bakery,
    passengers,
    operator,
    paint,
    traffic,
    asphalt,
    masonry,
    lantern,
    sidewalk,
    solid,
    gardens,
    foliage,
    bark,
    bus,
    panes,
    windshield,
    joint,
    specks,
    update,
  }
}
export type CityLight = ReturnType<typeof sunlight>
