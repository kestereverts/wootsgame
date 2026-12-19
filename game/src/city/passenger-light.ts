// The shared surface pack is optional in standalone Line 10 worktrees.
const pack = import.meta.glob<string>('../shaders/surfaces.ts', { eager: true, import: 'fibres' })
export const passengerFibres = pack['../shaders/surfaces.ts'] ?? ''

// See passenger-model.ts for the five codes carried in vertex alpha.
export const passengerLight = `
let textile = painted(vVertexColor.a);
if (textile < 0.94) {
  let nv = clamp(abs(dot(normal, ray)), 0.0, 1.0);
  let nl = clamp(dot(normal, uniform.sunVector), -1.0, 1.0);
  let edge = (1.0 - nv) * (1.0 - nv);
  let sun = vec3f(1.0, 0.67, 0.36) * visibility;
  let fill = vec3f(0.39, 0.51, 0.68) * (0.44 + 0.37 * normal.y);
  let clothMask = smoothstep(0.68,0.75,textile);
  let thinMask = 1.0 - smoothstep(0.43,0.55,textile);
  if (textile > 0.68) {
    let velvet = mix(vec3f(0.38,0.44,0.5),litArgs_albedo,0.63);
    let nap = edge * (0.29 + 0.71 * (1.0 - nv));
    color += velvet * nap * 0.17 * fill;
    #ifdef WOOT_FIBRES
      color += velvet * sun * clothMask * fibreSheen(normal, -ray, uniform.sunVector, 0.76);
    #else
      color += velvet * nap * 0.21 * sun * (0.18 + 0.82 * sunward);
    #endif
  } else if (textile > 0.33) {
    let fold = 1.0 - smoothstep(0.0,0.47,abs(nl));
    #ifdef WOOT_FIBRES
      let through = max(-nl,0.0) * sunward * 0.046;
      if (thinMask > 0.0) {
        color += vec3f(0.33,0.074,0.027) * sun * thinMask * thinScatter(normal, -ray, uniform.sunVector);
      }
    #else
      let through = max(-nl,0.0) * sunward * (0.046 + 0.23 * thinMask);
    #endif
    let scatter = vec3f(1.0,0.31,0.16) * sun * (0.16 * fold + through);
    color += litArgs_albedo * (vec3f(0.119,0.088,0.068) + scatter);
    color += edge * (fill * 0.033 + sun * (0.018 + thinMask * through * 0.34));
  } else {
    let glint = pow(clamp(dot(reflect(ray, normal), uniform.sunVector), 0.0, 1.0), 47.0);
    let brass = 1.0 - smoothstep(0.12,0.22,textile);
    color += (0.047 + brass * 0.37) * (fill * edge + sun * glint);
  }
}`
