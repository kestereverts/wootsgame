import {
  type BlendState,
  type GraphicsDevice,
  RenderPassShaderQuad,
  RenderTarget,
  SEMANTIC_POSITION,
  ShaderUtils,
  type Texture,
} from 'playcanvas'
import { translateModule } from './shaders/glsl.ts'

const corners = `
attribute aPosition: vec2f;
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  output.position = vec4f(aPosition, 0.0, 1.0);
  return output;
}`

interface Options {
  /** Fragment WGSL. It writes to output.color. */
  fragment: string
  /** Vertex WGSL reading the quad corner from aPosition. Covers the target by default. */
  vertex?: string
  blend?: BlendState
  instances?: number
}

/** A WebGL2 stand-in for a compute dispatch that draws into a texture. */
export function rasterPass(device: GraphicsDevice, name: string, texture: Texture, options: Options) {
  const target = new RenderTarget({ name, colorBuffer: texture, depth: false })
  const pass = new RenderPassShaderQuad(device)
  pass.name = name
  pass.init(target)
  pass.shader = ShaderUtils.createShader(device, {
    uniqueName: name,
    attributes: { aPosition: SEMANTIC_POSITION },
    vertexGLSL: translateModule(options.vertex ?? corners, 'vertex'),
    fragmentGLSL: translateModule(options.fragment, 'fragment'),
  })
  if (options.blend) pass.blendState = options.blend
  if (options.instances !== undefined) pass.numInstances = options.instances
  return {
    pass,
    destroy() {
      pass.destroy()
      target.destroy()
      texture.destroy()
    },
  }
}
