// expect: limits 17 entries visible to the fragment stage exceed maxSampledTexturesPerShaderStage
// The shader samples one texture, but its pipeline layout makes 17 sampled textures visible to
// the fragment stage across two groups. createPipelineLayout counts every visible entry, so this
// fails on a device with the default limit of 16 even though the shader uses one.
// layout 0: [{"binding":0,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":1,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":2,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":3,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":4,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":5,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":6,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":7,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":8,"visibility":2,"texture":{"sampleType":"float","viewDimension":"2d"}}]
// layout 1: [{"binding":0,"visibility":3,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":1,"visibility":3,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":2,"visibility":3,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":3,"visibility":3,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":4,"visibility":3,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":5,"visibility":3,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":6,"visibility":3,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":7,"visibility":3,"texture":{"sampleType":"float","viewDimension":"2d"}},{"binding":8,"visibility":2,"sampler":{"type":"filtering"}}]
@group(0) @binding(0) var albedo: texture_2d<f32>;
@group(1) @binding(8) var linearSampler: sampler;

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(index & 1u), f32(index >> 1u), 0.0, 1.0);
}

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
  return textureSample(albedo, linearSampler, position.xy / 512.0);
}
