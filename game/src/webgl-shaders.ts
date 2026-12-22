import { CameraFrameEffect, SHADERLANGUAGE_GLSL, ShaderMaterial, StandardMaterial } from 'playcanvas'
import { type Scope, translateChunks, translateModule } from './shaders/glsl.ts'

const modules = new Map<string, string>()
function stage(source: string, kind: Scope['stage'], name: string) {
  const key = kind + source
  let code = modules.get(key)
  if (code === undefined) {
    try {
      code = translateModule(source, kind)
    } catch (error) {
      throw new Error(`${name} ${kind}: ${error instanceof Error ? error.message : error}`)
    }
    modules.set(key, code)
  }
  return code
}

const translated = new WeakMap<object, string>()
function chunks(material: StandardMaterial) {
  const { wgsl, glsl } = material.shaderChunks
  if (!wgsl.size || translated.get(wgsl) === wgsl.key) return
  translated.set(wgsl, wgsl.key)
  try {
    for (const [name, code] of translateChunks(wgsl)) glsl.set(name, code)
  } catch (error) {
    throw new Error(`${material.name} ${error instanceof Error ? error.message : error}`)
  }
}

/**
 * The materials only carry WGSL. PlayCanvas asks each one for a shader variant on first use,
 * so translate there and leave every scene free of renderer branches.
 */
export function translateShaders() {
  const custom = ShaderMaterial.prototype.getShaderVariant
  ShaderMaterial.prototype.getShaderVariant = function (params) {
    const desc = this.shaderDesc
    if (desc?.vertexWGSL && desc.fragmentWGSL && !desc.fragmentGLSL) {
      const name = desc.uniqueName
      this.shaderDesc = {
        ...desc,
        vertexGLSL: stage(desc.vertexWGSL, 'vertex', name),
        fragmentGLSL: stage(desc.fragmentWGSL, 'fragment', name),
      }
    }
    return custom.call(this, params)
  }
  const standard = StandardMaterial.prototype.getShaderVariant
  StandardMaterial.prototype.getShaderVariant = function (params) {
    chunks(this)
    return standard.call(this, params)
  }
  const effect = CameraFrameEffect.prototype.getChunk
  CameraFrameEffect.prototype.getChunk = function (language) {
    const code = effect.call(this, language)
    if (code || language !== SHADERLANGUAGE_GLSL || !this.wgsl) return code
    return stage(this.wgsl, 'fragment', 'Camera effect')
  }
}
