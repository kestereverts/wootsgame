// expect: bindings needs buffer type uniform, layout has read-only-storage
// expect: bindings uint against sample type float
// expect: bindings not visible to the fragment stage
// layout 0: [{"binding":0,"visibility":2,"buffer":{"type":"read-only-storage"}},{"binding":1,"visibility":2,"texture":{"sampleType":"float"}},{"binding":2,"visibility":1,"texture":{"sampleType":"float"}}]
// The pipeline layout disagrees with the shader in buffer type, sample type and visibility.
@group(0) @binding(0) var<uniform> tint: vec4f;
@group(0) @binding(1) var ids: texture_2d<u32>;
@group(0) @binding(2) var shade: texture_2d<f32>;

@vertex
fn vertexMain(@location(0) p: vec4f) -> @builtin(position) vec4f {
  return p;
}

@fragment
fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let id = textureLoad(ids, vec2i(at.xy), 0).x;
  return tint * f32(id) + textureLoad(shade, vec2i(at.xy), 0);
}
