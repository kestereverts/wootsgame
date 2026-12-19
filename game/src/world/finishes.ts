import {
  ADDRESS_REPEAT,
  type AppBase,
  PIXELFORMAT_RGBA8,
  SHADERLANGUAGE_WGSL,
  type StandardMaterial,
  Texture,
} from 'playcanvas'
import { brushed, deposits, driverFinish, occlusion, specularFilter } from '../shaders/surfaces.ts'
import { speedrunSeed, stream } from '../simulation/random.ts'
import { declarations, vehicleAmbient } from './daylight.ts'
import { enabled } from './exposure.ts'
import { panelFrame } from './finish-detail.ts'

function weathering(app: AppBase) {
  const size = 512
  const texture = new Texture(app.graphicsDevice, {
    name: 'Dust, streaks and mottling',
    width: size,
    height: size,
    format: PIXELFORMAT_RGBA8,
    mipmaps: true,
    addressU: ADDRESS_REPEAT,
    addressV: ADDRESS_REPEAT,
  })
  const bytes = texture.lock() as Uint8Array
  const random = stream(speedrunSeed, 'deposits')
  const noise = Float32Array.from({ length: size * size }, () => random() - 0.5)
  function sample(x: number, y: number, n: number) {
    const u = (x * n) / size,
      v = (y * n) / size
    const a = Math.floor(u),
      b = Math.floor(v)
    const fx = u - a,
      fy = v - b
    const dx = fx * fx * (3 - 2 * fx),
      dy = fy * fy * (3 - 2 * fy)
    const i = b * n,
      j = ((b + 1) % n) * n,
      r = (a + 1) % n
    return (
      ((noise[i + a] ?? 0) * (1 - dx) + (noise[i + r] ?? 0) * dx) * (1 - dy) +
      ((noise[j + a] ?? 0) * (1 - dx) + (noise[j + r] ?? 0) * dx) * dy
    )
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let total = 0
      for (let n = 4; n < size; n *= 2) total += sample(x, y, n) * (2 / Math.sqrt(n))
      const offset = 4 * (y * size + x)
      bytes[offset] = Math.min(255, Math.max(0, 128 + total * 144))
      bytes[offset + 1] = Math.min(255, Math.max(0, 128 + 166 * sample(x, y, 128) + 94 * sample(x, y, 256)))
      bytes[offset + 2] = random() * 255
      bytes[offset + 3] = 255
    }
  texture.unlock()
  app.on('destroy', () => texture.destroy())
  return texture
}

function mould(app: AppBase) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 64
  const c = canvas.getContext('2d')
  if (!c) throw new Error('Missing tyre mould')
  c.fillStyle = 'white'
  c.font = '900 41px sans-serif'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillText('G U T L A N D    •    A G R I   6 8', 256, 32)
  c.fillText('R A D I A L    /    W G   1 0', 768, 32)
  const texture = new Texture(app.graphicsDevice, {
    name: 'Moulded rubber',
    width: 1024,
    height: 64,
    mipmaps: true,
  })
  texture.setSource(canvas)
  app.on('destroy', () => texture.destroy())
  return texture
}

const workshop = `
${panelFrame}
${specularFilter}
${deposits}
varying vWorkshop: vec3f;
uniform nitrosLight: vec4f;
var deposits: texture_2d<f32>;
var depositsSampler: sampler;
var finishMap: texture_2d<f32>;
var finishMapSampler: sampler;
var horizonMap: texture_2d<f32>;
var horizonMapSampler: sampler;
uniform harvestDust: f32;
var<private> panel: vec2f;
var<private> variation: vec3f;
var<private> fleck: vec3f;
var<private> streak: vec3f;
var<private> dust: f32;
var<private> wear: f32;
var<private> surfaceGloss: f32;
var<private> steel: f32;
var<private> brushAxis: vec3f;
var<private> brushedMetal: f32;
var<private> archOpen: f32;
var<private> noise: f32;
`

function patina(wheel: boolean, glazing: boolean, cloth: boolean) {
  return `
${
  wheel
    ? `var mouldMap: texture_2d<f32>;
var mouldMapSampler: sampler;
uniform wheelRadius: f32;`
    : ''
}
fn getNormal() {
  let frame = panelFrame(vWorkshop, vPositionW, dVertexNormalW);
  panel = frame.uv;
  brushAxis = frame.v;
  archOpen = 1.0;
  brushedMetal = 0.0;
  variation = textureSample(deposits, depositsSampler, panel * 0.71).rgb;
  fleck = textureSample(deposits, depositsSampler, panel * 1.6).rgb;
  streak = textureSample(deposits, depositsSampler, panel * vec2f(2.4, 0.225)).rgb;
  noise = variation.b - 0.5;
  let up = max(0.0, dVertexNormalW.y);
  let exposed = smoothstep(0.018, 0.28, fwidth(dVertexNormalW.x) + fwidth(dVertexNormalW.z));
  let dark = 1.0 - smoothstep(0.043, 0.13, litArgs_albedo.r);
  let finish = textureSample(finishMap, finishMapSampler, panel * mix(3.72, 2.03, dark));
  let crumbs = textureSample(finishMap, finishMapSampler, panel * 0.91);
  let pits = 0.19 * finish.b + 0.32 * fleck.g + 0.31 * variation.g + 0.18 * streak.r;
  var mud = 0.0;
  var chaff = 0.0;
  let runoff = smoothstep(0.61, 0.91, streak.g * 0.63 + variation.g * 0.37);
  let spray = 1.0 - smoothstep(0.39, 1.96, vPositionW.y);
  let pocket = 1.0 - smoothstep(0.04, 0.31, variation.r);
  dust = clamp(0.17 + 0.49 * variation.r + 0.36 * streak.g + noise * 0.22 - fleck.r * 0.19, 0.0, 1.0);
  wear = smoothstep(0.63, 0.91, variation.r * 0.62 + fleck.g * 0.31 + noise * 0.25);
  var chips = wear * (0.016 + 0.63 * exposed);
  var powder = 0.0;
  var residue = dust * (0.023 + 0.18 * spray + 0.19 * up + 0.15 * pocket + 0.083 * runoff);
  var polish = 0.41 + 0.28 * smoothstep(0.06, 0.3, litArgs_albedo.r) + 0.09 * exposed;
  steel = clamp(0.095 + 0.48 * dark + chips, 0.0, 0.77);
${
  wheel
    ? `
    let radius = length(vWorkshop.yz);
    let lug = smoothstep(0.64, 0.97, radius / max(0.6, uniform.wheelRadius));
    if (uniform.wheelRadius > 0.0) {
      let t = radius / uniform.wheelRadius;
      archOpen = 1.0 - 0.77 * smoothstep(0.26, 0.97, vAxle.y / uniform.wheelRadius)
                         * (1.0 - 0.52 * saturate(abs(vAxle.x)));
      let valley = 1.0 - smoothstep(0.89, 0.97, t);
      let dirtLine = 0.13 + 0.32 * dust + 0.13 * valley + 0.091 * uniform.harvestDust;
      mud = dark * lug * layerFill(dirtLine, pits, 0.12);
      chaff = crumbs.a * mud * (0.43 + 0.57 * uniform.harvestDust);
      let arc = atan2(vWorkshop.z * sign(vWorkshop.x), vWorkshop.y) * 0.15915494;
      var uv = vec2f(0.25 - arc, 1.0 - (t - 0.63) * 7.6);
      let sidewall = step(0.63, t) * step(t, 0.76) * step(0.39, abs(vWorkshop.x));
      let relief = textureSample(mouldMap, mouldMapSampler, uv).a;
      let edge = textureSample(mouldMap, mouldMapSampler, uv + vec2f(0.001, 0.043)).a;
      litArgs_albedo += vec3f(0.039, 0.035, 0.027) * sidewall * max(0.0, 1.61 * relief - edge);
    }
    let tooth = smoothstep(3.79,3.95,-vWorkshop.z) * step(0.10,litArgs_albedo.r)
              * (1.0 - step(0.5, uniform.wheelRadius)) * (1.0 - step(4.86, abs(vWorkshop.x)));
    residue = dark * (0.053 + 0.26 * lug) * dust * dust;
    polish = mix(0.69, 0.21 + 0.16 * lug, dark);
    steel = 0.49 * (1.0 - dark) + 0.38 * tooth;
    brushedMetal = tooth;
    chaff += tooth * crumbs.a * uniform.harvestDust;
    polish += 0.25 * tooth;
    litArgs_albedo = mix(litArgs_albedo,vec3f(0.58,0.54,0.44),tooth*0.68);
    chips = 0.0;`
    : glazing
      ? `
    residue = 0.032 * runoff;
    polish = 0.93;
    steel = 0.06;
    chips = 0.0;`
      : cloth
        ? `
    residue = 0.0;
    steel = 0.0;
    polish = 0.18;
    chips = 0.0;`
        : `
    let part = vWorkshop;
    let back = step(5.2, part.z) * step(1.63, part.y) * step(part.y, 3.54) * step(abs(part.x), 1.71);
    let seam = 1.0 - smoothstep(0.002, 0.021, abs(abs(part.x) - 1.256));
    let louvre = 1.0 - smoothstep(0.98, 1.065, abs(part.x));
    let inset = step(2.07, part.y) * step(part.y, 3.218) * louvre;
    let grille = back * inset * (1.0 - smoothstep(0.073, 0.135, part.z - 5.599 + (part.y - 1.689) * 0.178));
    litArgs_albedo *= 1.0 - back * 0.4 * seam;
    litArgs_albedo *= 1.0 - 0.71 * grille;
    let drift = smoothstep(0.13,0.84,0.61*variation.r+0.29*streak.g+0.23*fleck.g);
    let lip = back*(1.0-smoothstep(0.015,0.17,abs(part.y-2.03)));
    let ledge = 0.78*up*up + 0.52*seam + 0.53*back + 0.42*lip + 0.17*spray;
    powder = min(0.93,uniform.harvestDust*(0.21+ledge)*(0.23+1.09*drift+0.21*dust));
    powder *= (1.0-0.8*grille)*(1.0-0.62*dark);
    powder *= 0.39 + 0.61 * layerFill(0.29 + powder * 0.6, pits, 0.15);
    chaff = crumbs.a * min(1.0, uniform.harvestDust * (up + lip + 0.48 * back + seam)) * (1.0 - grille);
    residue += back*(runoff*0.094+0.075*seam);
    let edge = exposed*smoothstep(0.45,0.74,variation.g+0.22*noise);
    chips += edge*(0.42+0.55*wear);
    let metal = (1.0-dark)*(1.0-smoothstep(0.018,0.13,abs(litArgs_albedo.r-litArgs_albedo.b)));
    let brush = textureSample(deposits,depositsSampler,panel*vec2f(0.14,3.9)).g-0.5;
    let stack = (1.0 - smoothstep(0.14, 0.21, length(part.xz - vec2f(1.243, 2.931)))) * smoothstep(3.26, 3.55, part.y);
    brushedMetal = max(0.68 * metal, stack);
    brushAxis = mix(frame.u, frame.v, stack);
    polish = mix(polish, 0.68 + 0.19 * brush, stack);
    steel = mix(steel, 0.78, stack);
    litArgs_albedo += stack * vec3f(0.085, 0.082, 0.077);
    polish += metal*(0.17+brush*0.22);
    steel = max(steel,0.81*metal+0.1*brush);
    litArgs_albedo *= 1.0+metal*brush*0.21;
    polish = mix(polish, 0.21, grille);
    steel *= 1.0 - grille;
    let pane = step(litArgs_albedo.r * 1.72, litArgs_albedo.b) * step(0.039, litArgs_albedo.b);
    polish = mix(polish, 0.912, pane);
    residue *= 1.0 - pane;
    powder *= 1.0 - pane;`
}
  let gloss = clamp(polish - 0.57 * residue - 0.49 * powder + 0.069 * (fleck.g - 0.5) + 0.086 * chips, 0.11, 0.95);
  litArgs_albedo *= 0.937 + 0.11 * variation.r + 0.16 * noise + 0.074 * (streak.g - 0.5);
  litArgs_albedo = mix(litArgs_albedo, vec3f(0.39, 0.335, 0.261), chips);
  litArgs_albedo = mix(litArgs_albedo, vec3f(0.366, 0.217, 0.087), residue);
  let powderTint = vec3f(0.61,0.416,0.203)*(0.65+0.63*fleck.g+0.23*noise);
  litArgs_albedo = mix(litArgs_albedo,powderTint,powder);
  litArgs_albedo = mix(litArgs_albedo, vec3f(0.107, 0.059, 0.027) * (0.62 + 0.87 * variation.r), mud * 0.66);
  litArgs_albedo = mix(litArgs_albedo, vec3f(0.69, 0.427, 0.147), chaff);
  steel *= (1.0 - powder) * (1.0 - mud);
  let rough = vec2f(fleck.g, variation.g) - 0.5;
  let grain = (finish.rg - 0.5) * ${glazing || cloth ? '0.0' : '(0.134 + 0.22 * dark + 0.41 * mud)'};
  let slope = rough * (0.018 + 0.12 * residue + 0.13 * chips) + grain;
  dNormalW = detailNormal(dVertexNormalW, frame, slope);
  let width = min(length(dpdx(vWorkshop)), length(dpdy(vWorkshop)));
  let variance = normalVariance(dNormalW) + steel * 0.006 * smoothstep(0.004, 0.029, width);
  surfaceGloss = 1.0 - filteredRoughness(mix(1.0 - gloss, 0.82, max(0.65 * mud, chaff)), variance);
}
`
}

const preparation = `
  let local = vWorkshop;
  let rim = pow(1.0 - clamp(abs(dot(normal, rayToPoint)), 0.0, 1.0), 4.0);
`
const paint = `
  let lacquer = smoothstep(0.12, 0.47, litArgs_albedo.r - litArgs_albedo.b);
  let facing = max(0.0, dot(normal, uniform.sunVector)) * sunlight;
  color *= 1.0 - 0.39 * lacquer * facing;
  color.b *= 1.0 - 0.39 * lacquer * facing;
  color += lacquer * vec3f(0.093, 0.037, 0.006) * (0.52 + 0.48 * normal.y);
`
const environment = `
  let blur = 1.0 - surfaceGloss;
  let reflected = brushedReflection(normal, -rayToPoint, brushAxis, 0.53 * brushedMetal, blur);
  let dir = normalize(vec3f(reflected.x, max(0.095, reflected.y), reflected.z));
  var sky = pow(heavens(dir), vec3f(2.2));
  sky = mix(sky, vec3f(0.36, 0.469, 0.645), smoothstep(0.18, 0.8, blur));
  let roll = 0.028 + 0.46 * blur * blur;
  var uv = vec2f(atan2(reflected.x, reflected.z) * 0.15915494 + 0.5, (reflected.y + 0.1) * 2.0);
  let horizon = textureSampleLevel(horizonMap, horizonMapSampler, uv, blur * 5.7);
  let ridge = horizon.rgb;
  let field = surroundings(world.xz + reflected.xz * (1.0 + max(0.0, world.y) * 1.25), 1.0 + blur * 3.0);
  let lower = mix(field * 0.84, ridge, smoothstep(-0.2 - roll, 0.04 + roll, reflected.y));
  var reflectedLight = mix(lower, sky * 1.69, (1.0 - horizon.a) * smoothstep(-0.16, 0.11, reflected.y));
  reflectedLight *= 0.45 + 0.55 * smoothstep(-0.21, 1.74, world.y);
  var gloss = surfaceGloss * surfaceGloss;
  var glaze = reflectedLight * (0.029 + 0.19 * steel + 0.69 * rim) * (0.26 + 1.19 * gloss);
  let horizonEdge = 1.0 - smoothstep(0.0, 0.083 + blur * 0.135, abs(reflected.y - 0.16));
  glaze += lacquer * horizonEdge * vec3f(0.39, 0.28, 0.145) * gloss;
  let visible = specularVisibility(abs(dot(normal, rayToPoint)), archOpen, blur);
  color += glaze * visible;
  if (brushedMetal > 0.01) {
    let strip = brushedSpecular(normal, -rayToPoint, uniform.sunVector, brushAxis, blur, brushedMetal, 0.058);
    let gold = vec3f(1.0, 0.69, 0.39);
    color += gold * sunlight * brushedMetal * visible * 0.26 * strip / (1.0 + 0.12 * strip);
  }
`
const exhaustLight = `
  if (uniform.nitrosLight.w > 0.0) {
    let towardJet = uniform.nitrosLight.xyz - world;
    let range2 = dot(towardJet, towardJet);
    let incoming = towardJet * inverseSqrt(max(0.001, range2));
    let incidence = max(0.0, dot(incoming, normal));
    let shine = max(0.0, dot(reflect(rayToPoint, normal), incoming));
    let highlight = pow(shine, mix(6.0, 52.0, surfaceGloss));
    let energy = uniform.nitrosLight.w * (1.0 - smoothstep(5.0, 22.0, range2)) / (1.0 + range2);
    color += energy * (vec3f(0.025, 0.76, 3.8) * (0.18 + incidence)
      + vec3f(0.39, 2.5, 6.4) * highlight * surfaceGloss);
  }
`
const metal = `
  if (litArgs_albedo.b>litArgs_albedo.r * 1.72 && litArgs_albedo.b > 0.039) {
    color = mix(color, reflectedLight * (0.46 + 0.33 * rim), 0.72);
    color += vec3f(0.005, 0.031, 0.038);
  }
`
const glass = `
  color = mix(color, reflectedLight, 0.42 + 0.45 * rim);
`
const cereal = `
   let axis = local.xz + local.y * 0.33;
   let scatter = textureSample(deposits, depositsSampler, axis * 0.53).g;
   let kernel = textureSample(deposits, depositsSampler, axis * 0.22).b;
   color = color * (0.63 + 0.42 * scatter + 0.28 * kernel + 0.31 * noise);
   color += vec3f(0.46, 0.228, 0.05) * smoothstep(0.59, 0.86, scatter + 0.36 * noise);
`
const fabric = `
  let skin = smoothstep(0.04, 0.16, litArgs_albedo.r - litArgs_albedo.b);
  let hair = skin * (1.0 - smoothstep(0.044, 0.144, litArgs_albedo.g));
  let weave = sin(panel * 188.0);
  let woven = 1.0 - smoothstep(0.009, 0.021, max(fwidth(panel.x), fwidth(panel.y)));
  let check = weave.x * weave.y;
  let seam = 1.0 - smoothstep(0.03, 0.14, min(abs(weave.x), abs(weave.y)));
  let clothing = (1.0 - skin) * smoothstep(2.49, 2.66, local.y) * (1.0 - smoothstep(3.022, 3.09, local.y));
  color *= 0.86 + noise * 0.23 + 0.14 * variation.g;
  color *= 1.0 - 0.22 * skin - 0.13 * hair;
  color *= 1.0 + hair * (0.62 * (streak.g - 0.5) + 0.46 * (fleck.b - 0.5));
  color += clothing * vec3f(0.034, 0.043, 0.039) * (0.35 + woven * (0.36 * check + 0.65 * seam));
  color += driverFinish(local, normal, -rayToPoint, uniform.sunVector, sunlight, litArgs_albedo);
  color += vec3f(0.086, 0.045, 0.02) * rim * hair;
${
  enabled('reflections')
    ? `if (litArgs_albedo.b>litArgs_albedo.r * 1.6 && litArgs_albedo.b < 0.041) {
    let lens = reflect(rayToPoint, normal);
    color += pow(heavens(lens), vec3f(2.2)) * (0.08 + 0.28 * rim) * smoothstep(-0.1, 0.19, lens.y);
  }`
    : ''
}
`

export function finishes(app: AppBase, sky: Texture, crop: Texture, horizon: Texture, finishMap: Texture) {
  const dirt = weathering(app)
  const letters = mould(app)
  return (material: StandardMaterial) => {
    const finish =
      material.name === 'Grain'
        ? cereal
        : material.name === 'Tinted glass'
          ? glass
          : material.name === 'Rubber and steel'
            ? ''
            : material.name === 'Driver fabric'
              ? fabric
              : ['Enamel', 'Bodywork', 'Hardware'].includes(material.name)
                ? metal
                : null
    if (finish === null) return ''
    const chunks = material.getShaderChunks(SHADERLANGUAGE_WGSL)
    const wheels = material.name === 'Rubber and steel'
    const axle = wheels ? 'varying vAxle: vec2f;\n' : ''
    chunks.set('litUserDeclarationVS', `varying vWorkshop: vec3f;\n${axle}`)
    chunks.set(
      'litUserMainEndVS',
      `
      output.vWorkshop = vertex_position.xyz;
      ${
        wheels
          ? `
        #ifdef NORMALS
          output.vAxle = vec2f(vertex_normal.x, (dModelMatrix * vec4f(vertex_position.xyz, 0.0)).y);
        #endif
      `
          : ''
      }
    `,
    )
    const reflective = finish !== fabric && finish !== cereal
    const lighting = reflective ? brushed + occlusion : finish === fabric ? driverFinish : ''
    chunks.set('litUserDeclarationPS', declarations + workshop + axle + lighting)
    chunks.set('ambientPS', vehicleAmbient)

    if (wheels) {
      material.setParameter('wheelRadius', 0)
      material.setParameter('mouldMap', letters)
    }
    material.setParameter('horizonMap', horizon)
    chunks.set('normalMapPS', patina(wheels, finish === glass, finish === fabric || finish === cereal))
    chunks.set('glossPS', 'fn getGlossiness() {dGlossiness=surfaceGloss;}')
    chunks.set('metalnessPS', 'fn getMetalness() {dMetalness=steel;}')
    material.setParameter('cropMap', crop)
    material.setParameter('deposits', dirt)
    material.setParameter('finishMap', finishMap)
    material.setParameter('dawnMap', sky)
    const body = reflective ? paint : ''
    const response =
      enabled('reflections') && reflective
        ? body + environment + finish
        : body + (finish === glass || finish === metal ? '' : finish)
    return preparation + response + (reflective ? exhaustLight : '')
  }
}
