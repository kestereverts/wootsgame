// expect: limits 512 invocations
// The WebGPU default allows 256 invocations per workgroup.
@group(0) @binding(0) var<storage, read_write> data: array<f32>;

@compute @workgroup_size(512)
fn main(@builtin(global_invocation_id) id: vec3u) {
  data[id.x] = data[id.x] * 2.0;
}
