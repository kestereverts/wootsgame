import { filterHighlights } from '../shaders/surfaces.ts'
import { bridgeEnd, bridgeStart } from '../simulation/avenue.ts'
import { ribbons } from './canopies.ts'
import { visibility } from './clusters.ts'
import { elevated } from './guideway.ts'
import * as sign from './sign-light.generated.ts'

const washes = [
  'vec3f(0.11,0.754,0.968)',
  'vec3f(1.0,0.049,0.239)',
  'vec3f(0.261,0.467,1.0)',
  'vec3f(1.0,0.501,0.156)',
]

export const practicals = `
fn zone(s: f32, a: f32, b: f32, w: f32) -> f32 {
  return smoothstep(a - w, a + w, s) * (1.0 - smoothstep(b - w, b + w, s));
}
fn skywayStrip(s: f32) -> vec3f {
  return ${elevated.map((line, i) => `zone(s,${line.start + 104}.0,${line.end - 104}.0,9.)*${washes[i]}`).join('+')};
}
fn silk(s: f32) -> f32 {
  return ${ribbons.map(([a, b]) => `zone(s,${a}.0,${b}.0,4.)`).join('+')};
}
fn bridgeTint(s: f32) -> vec3f {
  return zone(s,${bridgeStart}.0,${bridgeEnd}.0, 36.0) * mix(vec3f(1.0, 0.56, 0.171), vec3f(0.171, 0.73, 1.0), smoothstep(6350.0, 6503.0, s));
}
fn railAt(p: vec3f) -> vec4f {
  if (abs(p.z - uniform.railway.x) < 26.0) { return irradiance(p, 1.0); }
  return vec4f(0, 0, 0, -1);
}
fn practicalLight(p: vec3f, n: vec3f, shelter: f32, rail: vec4f) -> vec3f {
  let closest = vec3f(sign(p.x) * 2.26 - p.x, 11.02 - p.y, 0.0);
  let r2 = max(0.05, dot(closest, closest));
  let facing = max(0.0, dot(n, closest * inverseSqrt(r2)));
  var key = skywayStrip(-p.z) * (0.19 + 0.81 * facing) * (0.543 / (1.0 + 0.017 * r2));
  let wrap = 0.64 + 0.36 * n.y;
  let fashion = silk(-p.z);
  key += mix(vec3f(0.304, 0.089, 0.924), vec3f(1.0, 0.051, 0.352), 0.42 + 0.37 * cos(p.z * 0.784)) * fashion * 0.61 * wrap;
  key += bridgeTint(-p.z) * 0.413 * wrap;
  key *= 1.0 - shelter;
  let signs = irradiance(p,0.0);
  key += signs.rgb * (0.25 + 0.78*max(0.0,n.x*clamp(signs.w*4.0,-1.0,1.0)) + 0.33*max(0.0,n.y));
  if (rail.w >= 0.0) {
    let beacon = toBeacon(p);
    let range = dot(beacon, beacon);
    let red = (0.11 + 0.89 * max(0.0, dot(n, beacon) * inverseSqrt(max(0.001,range)))) * abs(uniform.railway.w);
    key += vec3f(1.0, 0.012, 0.003) * red * (6.4 / (2.4 + range));
    let l = normalize(vec3f(0.0, paneY-p.y, uniform.railway.x-p.z) + vec3f(0.0001));
    key += rail.rgb * (0.14 + 0.86 * max(0.0, dot(n,l)));
  }
  return key;
}
${visibility}
fn paneReflection(p: vec3f, r: vec3f, rough: f32, road: f32, railVis: f32) -> vec3f {
  let z = p.z - uniform.railway.x;
  if (abs(z) > 39.0 || abs(z) < paneZ || z*r.z >= -0.02) { return vec3f(0); }
  let t = (sign(z)*paneZ-z) / r.z;
  if (t > 39.0) { return vec3f(0); }
  let hit = p.xy + r.xy * t;
  let nearest = paneIndex(hit.x);
  let blur = min(3.0,0.062 + 1.15*t*rough*rough);
  let spread = blur * vec2f(0.61,1.0+1.6*road);
  let h = hit.y - paneY;
  if (abs(h) > spread.y + 0.5) { return vec3f(0); }
  var power = vec3f(0.0);
  for (var i = nearest-1; i <= nearest+1; i++) {
    let source = paneAt(i);
    let dx = hit.x-paneX(i);
    let size = vec2f(source.w,0.48);
    let d = abs(vec2f(dx,h));
    let area = max(vec2f(0), min(d+spread,size)-max(d-spread,-size)) / (2.0*spread);
    let tube = 1.0-smoothstep(0.03,0.07+spread.y,abs(h-0.31));
    let mullion = select(1.0, smoothstep(0.0,0.059+spread.x,abs(dx)),source.w < 0.5 && blur < 0.21);
    power += source.rgb * area.x * area.y * (0.73 + 0.84 * tube) * mullion;
  }
  if (all(power == vec3f(0))) { return power; }
  var exposed = railVis;
  if (exposed < 0.0) { exposed = irradiance(p, 1.0).a; }
  let visibility = crossingVisibility(p,hit.x) * exposed;
  return power * visibility * (1.0-smoothstep(18.0,39.0,t));
}
fn signReflection(p: vec3f,r: vec3f,rough: f32) -> vec3f {
  if (abs(r.x)<0.075 || r.y < -0.31) { return vec3f(0); }
  var radiance = vec3f(0);
  let masks = cellLights(p).zw;
  let invRx = 1.0 / r.x;
  for (var k = 0u; k<2u; k++) {
    var bits = masks[k];
    while (bits != 0u) {
      let i = ${sign.start}u + ${sign.stride}u * (32u*k + firstTrailingBit(bits));
      bits &= bits-1u;
      let a = emitters[i+${sign.panel}u];
      let dz = abs(p.z-a.${sign.panelPositionZ});
      if (dz >= 15.0 || a.${sign.panelPositionX}==0.0) { continue; }
      let t = (a.${sign.panelPositionX}-p.x)*invRx;
      if (t <= 0.0 || t >= 26.0) { continue; }
      let b = emitters[i+${sign.glow}u];
      let hit = abs(p.zy + t*r.zy - a.${sign.panelPositionZ}${sign.panelPositionY});
      let blur = vec2f(0.39,0.87)*(0.35+rough*rough*t*4.0);
      let span = vec2f(a.${sign.panelHalfWidth},b.${sign.glowHalfHeight});
      if (any(hit >= span + blur)) { continue; }
      let panel = 1.0 - smoothstep(span-blur,span+blur,hit);
      let clear = underAwning(p,a.${sign.panelPosition},emitters[i+${sign.source}u]);
      radiance += clear*b.${sign.glowRadiance} * panel.x * panel.y * (1.0-smoothstep(9.0,15.0,dz)) * (1.0-smoothstep(12.0,26.0,t))/(1.0+blur.y);
    }
  }
  return radiance;
}
fn fixtures(p: vec3f, r: vec3f, rough: f32) -> vec3f {
  if (r.y <= 0.04) { return vec3f(0); }
  let high = p + r * (11.01 - p.y) / r.y;
  let mask = smoothstep(0.04, 0.31, r.y);
  // An angular reflection cone covers more of the strip plane at grazing incidence.
  let spread = rough * rough ${filterHighlights ? '/ max(0.16, r.y)' : ''};
  let width = 0.11 + 9.0 * spread;
  let light = 1.0 - smoothstep(0.043, width, abs(abs(high.x) - 2.26));
  var gloss = skywayStrip(-high.z) * light * 4.17 / (0.12 + width);
  let local = silk(-p.z);
  if (local > 0.0) {
    let arch = p + r * (8.56 - p.y) / max(0.02, r.y);
    let width2 = 0.091 + 5.0 * spread;
    let band = 1.0 - smoothstep(0.036, width2, abs(centre(arch.z, 4.0)));
    gloss += local * mix(vec3f(0.381, 0.182, 0.98), vec3f(0.992, 0.146, 0.489), 0.5 + 0.48 * cos(arch.z * 1.57)) * band * 2.7 / width2;
  }
  let cable = 1.0 - smoothstep(0.25, 0.36 + rough * 3.0, abs(centre(high.z, 3.8)));
  gloss += bridgeTint(-p.z) * cable * 3.1 / (1.0 + 14.0 * rough);
  return gloss * mask;
}
`
