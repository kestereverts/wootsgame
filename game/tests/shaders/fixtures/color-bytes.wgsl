// expect: limits 48 color bytes per sample exceed 32
// targets: rgba32float,rgba32float,rgba32float
// Three RGBA32F targets need 48 bytes per sample; the default limit is 32.
struct Targets {
  @location(0) a: vec4f,
  @location(1) b: vec4f,
  @location(2) c: vec4f,
}

@vertex
fn vertexMain(@location(0) p: vec4f) -> @builtin(position) vec4f {
  return p;
}

@fragment
fn fragmentMain() -> Targets {
  return Targets(vec4f(1.0), vec4f(0.5), vec4f(0.25));
}
