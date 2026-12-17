// expect: limits beyond maxInterStageShaderVariables 16
// A vertex output at @location(16) passes the WGSL front ends but exceeds the WebGPU default limit.
struct Out {
  @builtin(position) position: vec4f,
  @location(0) a: vec4f,
  @location(16) b: vec4f,
}

@vertex
fn vertexMain(@location(0) p: vec4f) -> Out {
  var out: Out;
  out.position = p;
  out.a = p;
  out.b = p;
  return out;
}
