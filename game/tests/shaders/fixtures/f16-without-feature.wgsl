// expect: features enables shader-f16
// expect: tint-hlsl unreviewed feature: Use native low precision
// expect: tint-spirv Float16 without shader-f16
// expect: naga-spirv Float16 without shader-f16
// features: core-features-and-limits
// A module that enables f16 on a device that did not request shader-f16.
enable f16;

@vertex
fn vertexMain(@location(0) p: vec4f) -> @builtin(position) vec4f {
  let h = vec4h(p);
  return vec4f(h * 0.5h);
}
