import { brdfWGSL } from './brdf.generated.ts'

// GGX with height-correlated Smith visibility, authored in TypeGPU (gpu/brdf.ts). lampGlint
// stays handwritten glue: it needs the street's toLamp and overhead functions.
export const specular = `
${brdfWGSL}fn lampRadiance(p: vec3f, light: vec3f, r: f32) -> vec3f {
  let cover = viaductCover(-p.z);
  let halfSpacing = select(15.0, 4.0, cover > 0.5);
  let fringe = 1.0 - smoothstep(halfSpacing * (2.0 / 3.0), halfSpacing, abs(light.z));
  let handoff = smoothstep(0.0, 0.23, abs(cover - 0.5));
  let cosine = smoothstep(-0.08, 0.61, light.y / r);
  return overhead(p) * (138.0 * fringe * cosine * handoff / (r * r + 7.0));
}
fn lampGlint(p: vec3f, n: vec3f, v: vec3f, f0: vec3f, roughness: f32) -> vec3f {
  let light = toLamp(p);
  let r = max(1.0, length(light));
  return lampRadiance(p, light, r) * highlight(n, v, light / r, f0, roughness, 0.48 / r);
}
`
