// expect: bindings storage format rgba16float against layout rgba8unorm
// The shader writes rgba16float texels; the bind group layout declares rgba8unorm.
// createComputePipeline rejects the mismatch, so the gate must too.
// layout 0: [{"binding":0,"visibility":4,"buffer":{"type":"read-only-storage"}},{"binding":1,"visibility":4,"storageTexture":{"access":"write-only","format":"rgba8unorm","viewDimension":"2d"}}]
@group(0) @binding(0) var<storage, read> crest: array<f32>;
@group(0) @binding(1) var waves: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  textureStore(waves, vec2i(id.xy), vec4f(crest[id.x], 0.0, 0.0, 1.0));
}
