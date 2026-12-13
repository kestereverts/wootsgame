import { SHADERLANGUAGE_GLSL, type StandardMaterial } from 'playcanvas'

// Project after subtracting the camera origin. A combined view-projection
// matrix loses the depth gap between a sign and its backing kilometres into the ride.
export const projection = `
uniform vec3 view_position;
uniform mat3 matrix_view3;
uniform mat4 matrix_projection;
vec3 relativePoint(mat4 model, vec3 point){
  return (model[3].xyz-view_position)+mat3(model)*point;
}
vec4 projectRelative(vec3 offset){
  return matrix_projection*vec4(matrix_view3*offset,1.);
}
`

export function projectFromEye(material: StandardMaterial) {
  material.shaderChunksVersion = '2.24'
  const chunks = material.getShaderChunks(SHADERLANGUAGE_GLSL)
  chunks.set('litUserCodeVS', projection)
  chunks.set(
    'litUserMainEndVS',
    `
    #ifndef SHADOW_PASS
      gl_Position=projectRelative(relativePoint(dModelMatrix,getLocalPosition(vertex_position.xyz)));
    #endif
  `,
  )
}
