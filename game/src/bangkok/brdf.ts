// GGX with height-correlated Smith visibility. Add the source's angular extent
// to the lobe so that a luminaire stays finite on a polished facet.
export const specular = `
fn oneMinus5(u: f32) -> f32 {
  let x = clamp(1.0 - u, 0.0, 1.0);
  return x * x * x * x * x;
}
fn fresnel(f0: vec3f, cosTheta: f32) -> vec3f {
  return f0 + (1.0 - f0) * oneMinus5(cosTheta);
}
fn highlight(n: vec3f, v: vec3f, l: vec3f, f0: vec3f, roughness: f32, angular: f32) -> vec3f {
  let h = normalize(v + l);
  let vn = max(0.003, dot(n, v));
  let ln = clamp(dot(n, l), 0.0, 1.0);
  let hn = clamp(dot(n, h), 0.0, 1.0);
  let a = roughness * roughness;
  let a2 = min(1.0, a * a + angular * angular);
  let d = 1.0 - hn * hn * (1.0 - a2);
  let distribution = a2 / (3.141593 * d * d + 0.0000001);
  let smith = 0.5 / max(0.0001, ln * sqrt(vn * vn * (1.0 - a2) + a2) + vn * sqrt(ln * ln * (1.0 - a2) + a2));
  return fresnel(f0, dot(h, v)) * distribution * smith * ln;
}
fn lampGlint(p: vec3f, n: vec3f, v: vec3f, f0: vec3f, roughness: f32) -> vec3f {
  var light = toLamp(p);
  let r = max(1.0, length(light));
  let direction = light / r;
  let cosine = smoothstep(-0.08, 0.61, direction.y);
  let power = 138.0 / (r * r + 7.0) * (1.0 - smoothstep(10.0, 15.0, abs(light.z)));
  return overhead(p) * (power * cosine) * highlight(n, v, direction, f0, roughness, 0.48 / r);
}
`
