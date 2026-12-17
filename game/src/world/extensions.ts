import { SHADERLANGUAGE_WGSL, type StandardMaterial } from 'playcanvas'

// Named WGSL extension points added by the pinned PlayCanvas patch. Both are empty by default.
// Never rewrite engine chunk source at runtime: the pinned engine keeps these names stable.

/**
 * transformWorldPositionVS runs in evalWorldPosition just before it returns posW, with
 * localPos, vertexPosition and modelMatrix in scope, in every vertex pass including shadows.
 * Module-scope declarations go to litUserDeclarationVS, which precedes the transform.
 */
export function displaceWorldPosition(
  material: StandardMaterial,
  declarations: string,
  displacement: string,
) {
  const chunks = material.getShaderChunks(SHADERLANGUAGE_WGSL)
  if (chunks.has('litUserDeclarationVS')) throw new Error(`${material.name} already declares vertex code`)
  chunks.set('litUserDeclarationVS', declarations)
  chunks.set('transformWorldPositionVS', displacement)
}

/**
 * lightShadowAttenuationPS runs in each shadowed light after its shadow is resolved.
 * shadowAttenuation starts as that shadow and scales dAtten once. The raw shadow still
 * drives diffuse transmission and shadow catchers.
 */
export function attenuateShadows(material: StandardMaterial, code: string) {
  material.getShaderChunks(SHADERLANGUAGE_WGSL).set('lightShadowAttenuationPS', code)
}
