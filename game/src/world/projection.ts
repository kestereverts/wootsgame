import { SHADERLANGUAGE_WGSL, type StandardMaterial } from 'playcanvas'

// Project after subtracting the camera origin. A combined view-projection
// matrix loses the depth gap between a sign and its backing kilometres into the ride.
export const projection = `
uniform view_position: vec3f;
uniform matrix_view3: mat3x3f;
uniform matrix_projection: mat4x4f;
fn relativePoint(model: mat4x4f, point: vec3f) -> vec3f {
  return (model[3].xyz - uniform.view_position) + mat3x3f(model[0].xyz, model[1].xyz, model[2].xyz) * point;
}
fn projectRelative(offset: vec3f) -> vec4f {
  return uniform.matrix_projection * vec4f(uniform.matrix_view3 * offset, 1.0);
}
`

export function projectFromEye(material: StandardMaterial, varying = '') {
  material.shaderChunksVersion = '2.24'
  const chunks = material.getShaderChunks(SHADERLANGUAGE_WGSL)
  chunks.set('litUserCodeVS', projection)
  chunks.set(
    'litUserMainEndVS',
    `
    ${varying}
    #ifndef SHADOW_PASS
      output.position = projectRelative(relativePoint(dModelMatrix, getLocalPosition(vertex_position.xyz)));
    #endif
`,
  )
}
