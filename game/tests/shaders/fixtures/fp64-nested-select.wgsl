// expect: naga-hlsl Double-precision floating point
// The original Bangkok spray vertex selection (cc8fb60^). Naga keeps the nested
// abstract-float selects as HLSL doubles, so DXIL requires FP64 (wgpu #10925).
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
  let radius = select(select(0.236, 0.323, car), (select(0.318, 0.302, front)), player);
  let width = select(select(0.053, 0.102, car), (select(0.093, 0.058, front)), player);
  var out: Out;
  out.position = vec4f(wheel.xy * radius, width, 1.0);
  out.size = vec2f(radius, width);
  return out;
}
