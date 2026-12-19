import { directions } from '../shaders/numerics.ts'
import { brushed, fibres, occlusion } from '../shaders/surfaces.ts'
import { panelFrame } from '../world/finish-detail.ts'

export const handrailTag = 0.21
const tyre = 0.17
const hub = 0.24

export function coachFinish(part: string, material: string, fallback: number) {
  if (material === 'Cellulose enamel' && /rails$|door [AB]$|threshold$|Driver station/.test(part))
    return handrailTag
  if (/^(Steer|Centre|Drive) [LR]$/.test(part)) {
    if (material === 'EPDM') return tyre
    if (material === 'Brushed alloy') return hub
  }
  return fallback
}

export const coachVarying = 'varying vCoachAxis: vec4f;'
export const coachVertex = `
  output.vCoachAxis = vec4f(dModelMatrix[2].xyz, (dModelMatrix * vec4f(vertex_position.xyz, 0.0)).y);
`

export const coachDeclarations = `
${coachVarying}
${directions}
${brushed}
${occlusion}
${fibres}
${panelFrame}
var<private> satin: f32;
var<private> handrail: bool;
var<private> wheel: bool;
var<private> rubber: bool;
var<private> fabric: bool;
var<private> micro: vec3f;
var<private> roughness: f32;
var<private> coachUV: vec2f;
`

export const coachNormals = `
fn getNormal() {
  let tag = painted(vVertexColor.a);
  handrail = abs(tag - ${handrailTag}) < 0.01;
  wheel = abs(tag - ${hub}) < 0.01 || abs(tag - ${tyre}) < 0.01;
  rubber = abs(tag - 0.13) < 0.01 || abs(tag - ${tyre}) < 0.01;
  fabric = abs(tag - 0.08) < 0.01;
  let alloy = abs(tag - 0.27) < 0.01 || abs(tag - ${hub}) < 0.01;
  satin = select(0.0, 0.76, alloy || handrail);
  let frame = panelFrame(vLocal, vPositionW, dVertexNormalW);
  coachUV = frame.uv;
  let trim = tag < 0.01;
  let scale = select(3.21, 1.93, trim || rubber);
  let vertical = handrail && abs(vLocal.y - 2.018) > 0.039;
  let grainScale = select(vec2f(0.21, 3.47), vec2f(3.47, 0.21), vertical);
  let machining = select(vec2f(scale), grainScale, alloy || handrail);
  micro = textureSample(finishMap, finishMapSampler, frame.uv * machining).rgb - 0.5;
  var amplitude = select(0.06, 0.39, trim || rubber);
  amplitude = select(amplitude, 0.18, fabric || alloy || handrail);
  let grain = micro.rg * amplitude;
  dNormalW = detailNormal(dVertexNormalW, frame, grain);
  let span = min(length(dpdx(vLocal)), length(dpdy(vLocal)));
  let variance = normalVariance(dNormalW) + 0.012 * satin * smoothstep(0.003, 0.029, span);
  let finish = select(0.32, 0.63, trim || rubber || fabric);
  roughness = filteredRoughness(finish + 0.085 * micro.b, variance);
}
`

export const coachDetails = `
let pitch = fwidth(coachUV);
let close = 1.0 - smoothstep(4.0, 19.0, rangeToEye);
let forward = normalize(vCoachAxis.xyz);
let across = normalizeOr(cross(vec3f(0,1,0), forward), vec3f(1,0,0));
let up = cross(forward, across);
let hubShade = select(1.0, 1.0 - 0.86 * smoothstep(0.094, 0.49, vCoachAxis.w), wheel);
let open = specularVisibility(abs(dot(normal, ray)), hubShade, roughness);
let gloss = 1.0 - roughness;
let reflected = env * mix(1.0, 0.51, roadSide) * open;
let coatWeight = select(0.011, 0.049, coat > 0.5 && !rubber);
color += reflected * (coatWeight + 0.032 * enamel + 0.39 * rim * gloss) * (0.32 + gloss);
color += enamel * skim * band * (0.37 + 0.72 * rim);
color += enamel * vec3f(1.0, 0.54, 0.21) * (0.43 + 1.6 * rim) * facing;
if (fabric) {
  let cord = vec2f(coachUV.x + coachUV.y, coachUV.x - coachUV.y);
  let twill = sin(cord * vec2f(228.0, 309.0));
  let weave = twill.x * twill.y * (1.0 - smoothstep(0.003, 0.012, pitch.x + pitch.y));
  let nap = noiseAt(cord * 37.0) - 0.5;
  color *= 1.0 + close * (weave * 0.32 + nap * 0.26 + 0.21 * micro.b);
  let sun = visibility * fibreSheen(normal, -ray, uniform.sunVector, 0.72);
  let sky = 0.45 * fibreSheen(normal, -ray, up, 0.77) + 0.29 * rim;
  color += vec3f(0.108, 0.25, 0.283) * (sky + sun * vec3f(1.83, 1.13, 0.73)) * (1.0 + close * nap * 0.45);
} else if (satin > 0.0) {
  let longitudinal = !handrail || abs(vLocal.y - 2.018) < 0.039;
  let axis = select(up, forward, longitudinal);
  let sun = brushedSpecular(normal, -ray, uniform.sunVector, axis, roughness, satin, 0.068);
  let tint = select(vec3f(0.73, 0.75, 0.77), vec3f(1.0, 0.71, 0.36), handrail);
  let hot = visibility * sun / (1.0 + 0.18 * sun);
  color += tint * (0.21 * reflected + vec3f(0.52, 0.35, 0.20) * hot * open);
  if (handrail && close > 0.0) {
    let delta = across * (sign(vLocal.x) * 0.91 - vLocal.x) + up * (2.32 - vLocal.y);
    let along = clamp(dot(bounced, forward) * length(delta) / max(0.23, length(cross(bounced, forward))), -1.6, 1.6);
    let source = normalizeOr(delta + forward * along, up);
    let strip = brushedSpecular(normal, -ray, source, axis, roughness, satin, 0.13);
    let window = normalizeOr(across * sign(vLocal.x) + 0.27 * up + along * forward, up);
    let sky = brushedSpecular(normal, -ray, window, axis, roughness, satin, 0.22);
    color += close * tint * (0.062 + 0.67 * strip / (1.0 + 0.19 * strip)) / (0.52 + dot(delta, delta));
    color += close * vec3f(0.18, 0.176, 0.143) * sky / (1.0 + 0.23 * sky);
  }
} else if (rubber) {
  color *= 1.0 - close * (0.21 - 0.17 * micro.b);
  color += close * rim * vec3f(0.013, 0.019, 0.026) * open;
} else if (tag < 0.01) {
  color *= 1.0 + 0.20 * micro.b;
  color += (0.009 + 0.046 * rim) * (0.55 + 0.45 * normal.y) * vec3f(0.61, 0.77, 1.0);
} else if (enamel > 0.5) {
  let orangePeel = noiseAt(coachUV * vec2f(29.0, 2.1));
  color *= 1.0 + 0.043 * close * (orangePeel - 0.5);
  color += close * skim * band * (0.018 + 0.11 * rim) * (0.95 + micro.b * 0.36);
}
`
