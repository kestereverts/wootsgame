import { brdfWGSL } from './brdf.generated.ts'

// GGX with height-correlated Smith visibility, authored in TypeGPU (gpu/brdf.ts). lampGlint
// stays handwritten glue: it needs the street's toLamp and overhead functions.
export const specular = `
${brdfWGSL}fn lampGlint(p: vec3f, n: vec3f, v: vec3f, f0: vec3f, roughness: f32) -> vec3f {
  var light = toLamp(p);
  let r = max(1.0, length(light));
  let direction = light / r;
  let cosine = smoothstep(-0.08, 0.61, direction.y);
  let power = 138.0 / (r * r + 7.0) * (1.0 - smoothstep(10.0, 15.0, abs(light.z)));
  return overhead(p) * (power * cosine) * highlight(n, v, direction, f0, roughness, 0.48 / r);
}
`
