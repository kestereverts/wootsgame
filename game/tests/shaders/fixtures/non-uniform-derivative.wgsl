// expect: tint* uniformity|non-uniform|derivative
// expect: bindings reflection failed[\s\S]*uniform
// textureSample (an implicit derivative) inside control flow that depends on a varying.
// Tint (Chrome) rejects it. Naga 30 (Firefox 162) accepts it, so only both front ends together catch it.
@group(0) @binding(0) var map: texture_2d<f32>;
@group(0) @binding(1) var linear: sampler;

@vertex
fn vertexMain(@location(0) p: vec4f) -> @builtin(position) vec4f {
  return p;
}

@fragment
fn fragmentMain(@location(0) uv: vec2f) -> @location(0) vec4f {
  var colour = vec4f(0.0);
  if (uv.x > 0.5) {
    colour = textureSample(map, linear, uv);
  }
  return colour;
}
