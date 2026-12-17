// The revised Bangkok spray selection (cc8fb60): paired vec2f values keep every select in FP32.
// Positive control: every gate must pass.
struct Out {
  @builtin(position) position: vec4f,
  @location(0) size: vec2f,
}

@group(0) @binding(0) var<uniform> flags: vec4f;

@vertex
fn vertexMain(@location(0) wheel: vec4f) -> Out {
  let car = wheel.y > 0.01;
  let front = wheel.x > 0.0;
  let player = flags.x > 0.5;
  let trafficTyre = select(vec2f(0.236, 0.053), vec2f(0.323, 0.102), car);
  let bikeTyre = select(vec2f(0.318, 0.093), vec2f(0.302, 0.058), front);
  let tyre = select(trafficTyre, bikeTyre, player);
  var out: Out;
  out.position = vec4f(wheel.xy * tyre.x, tyre.y, 1.0);
  out.size = tyre;
  return out;
}
