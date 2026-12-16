import { bridgeEnd, bridgeStart, crossingSetback, kerb } from '../simulation/avenue.ts'
import { ribbons } from './canopies.ts'
import { elevated } from './guideway.ts'

const washes = [
  'vec3f(0.11,0.754,0.968)',
  'vec3f(1.0,0.049,0.239)',
  'vec3f(0.261,0.467,1.0)',
  'vec3f(1.0,0.501,0.156)',
]

export const practicals = `
uniform railway: vec4f;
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
fn practicalLight(p: vec3f, n: vec3f, shelter: f32) -> vec3f {
  let closest = vec3f(sign(p.x) * 2.26 - p.x, 11.02 - p.y, 0.0);
  let r2 = max(0.05, dot(closest, closest));
  let facing = max(0.0, dot(n, closest * inverseSqrt(r2)));
  var key = skywayStrip(-p.z) * (0.19 + 0.81 * facing) * (0.543 / (1.0 + 0.017 * r2));
  let wrap = 0.64 + 0.36 * n.y;
  let fashion = silk(-p.z);
  key += mix(vec3f(0.304, 0.089, 0.924), vec3f(1.0, 0.051, 0.352), 0.42 + 0.37 * cos(p.z * 0.784)) * fashion * 0.61 * wrap;
  key += bridgeTint(-p.z) * 0.413 * wrap;
  key *= 1.0 - shelter;
  if (abs(p.z - uniform.railway.x) < 21.0) {
    let beacon = vec3f(sign(p.x)*${kerb + 0.36}-p.x, 2.77 - p.y, uniform.railway.x+${crossingSetback + 0.33}-p.z);
    let red = (0.11 + 0.89 * max(0.0, dot(n, normalize(beacon)))) * uniform.railway.w;
    key += vec3f(1.0, 0.012, 0.003) * red * (6.4 / (2.4 + dot(beacon, beacon)));
    let train = (uniform.railway.y - p.x) * uniform.railway.z;
    let spill = zone(train, 0.0, 80.0, 1.4);
    let distance = abs(p.z - uniform.railway.x);
    key += vec3f(1.0, 0.679, 0.405) * spill * (0.051 + 0.047 * cos(p.x * 4.302 - uniform.railway.y * 4.302)) / (1.0 + distance * distance * 0.029);
  }
  return key;
}
fn fixtures(p: vec3f, r: vec3f, rough: f32) -> vec3f {
  let high = p + r * (11.01 - p.y) / max(0.02, r.y);
  let mask = smoothstep(0.04, 0.31, r.y);
  let width = 0.11 + 9.0 * rough * rough;
  var light = 1.0 - smoothstep(0.043, width, abs(abs(high.x) - 2.26));
  var gloss = skywayStrip(-high.z) * light * 4.17 / (0.12 + width);
  let local = silk(-p.z);
  if (local > 0.0) {
    let arch = p + r * (8.56 - p.y) / max(0.02, r.y);
    let width2 = 0.091 + 5.0 * rough * rough;
    let band = 1.0 - smoothstep(0.036, width2, abs(centre(arch.z, 4.0)));
    gloss += local * mix(vec3f(0.381, 0.182, 0.98), vec3f(0.992, 0.146, 0.489), 0.5 + 0.48 * cos(arch.z * 1.57)) * band * 2.7 / width2;
  }
  let cable = 1.0 - smoothstep(0.25, 0.36 + rough * 3.0, abs(centre(high.z, 3.8)));
  gloss += bridgeTint(-p.z) * cable * 3.1 / (1.0 + 14.0 * rough);
  return gloss * mask;
}
`
