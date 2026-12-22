import { describe, expect, test } from 'bun:test'
import { translateChunks, translateModule } from '../../src/shaders/glsl.ts'

const body = (code: string, before = '') => {
  const glsl = translateModule(
    `${before}\nfn f(a: f32, v: vec3f, i: i32, u: u32) -> f32 {\n${code}\n}`,
    'fragment',
  )
  return glsl.replace(/\s+/g, ' ')
}

describe('WGSL to GLSL', () => {
  test('gives abstract literals the type of their neighbour', () => {
    expect(body('let x = 2 * a; return x;')).toContain('float x = (2.0 * a);')
    expect(body('let x = i + 2; return a;')).toContain('int x = (i + 2);')
    expect(body('let x = u & 3; return a;')).toContain('uint x = (u & 3u);')
    expect(body('return 1;')).toContain('return 1.0;')
  })

  test('keeps WGSL float remainder, which truncates unlike mod()', () => {
    const glsl = body('return a % 1.0;')
    expect(glsl).toContain('return wgslMod(a, 1.0);')
    expect(glsl).toContain('return a - b * trunc(a / b);')
  })

  test('selects by scalar and by component', () => {
    expect(body('return select(0.5, a, a > 0.0);')).toContain('((a > 0.0) ? a : 0.5)')
    expect(body('let s = select(vec3f(0.0), v, v > vec3f(1.0)); return a;')).toContain(
      'mix(vec3(0.0), v, greaterThan(v, vec3(1.0)))',
    )
  })

  test('zeroes variables without a value', () => {
    expect(body('var c: vec3f; return a;')).toContain('vec3 c = vec3(0);')
  })

  test('keeps a uniform and a local of the same name apart', () => {
    expect(body('let speed = uniform.speed * a; return speed;', 'uniform speed: f32;')).toContain(
      'float speed_ = (speed * a); return speed_;',
    )
  })

  test('renames words that GLSL reserves', () => {
    expect(body('let sample = a; return sample;')).toContain('float sample_ = a; return sample_;')
  })

  test('declares functions that are called before their definition', () => {
    const glsl = translateModule(
      'fn a(x: f32) -> f32 { return b(x); }\nfn b(x: f32) -> f32 { return x; }',
      'fragment',
    )
    expect(glsl.indexOf('float b(float p0);')).toBeGreaterThan(-1)
    expect(glsl.indexOf('float b(float p0);')).toBeLessThan(glsl.indexOf('float a(float x)'))
  })

  test('reads storage buffers from data textures', () => {
    const glsl = translateModule(
      'var<storage, read> cells: array<vec4u>;\nfn f(i: i32) -> vec4u { return cells[i]; }',
      'fragment',
    )
    expect(glsl).toContain('uniform highp usampler2D cells;')
    expect(glsl).toContain('texelFetch(cells, ivec2((i) & 1023, (i) >> 10), 0)')
  })

  test('maps entry points, varyings and clip positions', () => {
    const glsl = translateModule(
      `attribute p: vec3f; varying q: vec3f;
      @vertex fn vertexMain(input: VertexInput) -> VertexOutput {
        var output: VertexOutput; output.q = p; output.position = vec4f(p, 1); return output; }`,
      'vertex',
    ).replace(/\s+/g, ' ')
    expect(glsl).toContain('varying vec3 q;')
    expect(glsl).toContain('q = p; gl_Position = vec4(p, 1); return;')
  })

  test('shares declarations between the chunks of a material', () => {
    const chunks = translateChunks(
      new Map([
        ['endPS', 'let c = tint(litArgs_albedo); output.color = vec4f(c, 1.0);'],
        ['litUserDeclarationPS', 'fn tint(c: vec3f) -> vec3f { return c * 0.5; }'],
      ]),
    )
    expect(chunks.get('endPS')).toContain('vec3 c = tint(litArgs_albedo);')
  })

  test('refuses what it does not know instead of guessing', () => {
    expect(() => body('return mystery(a);')).toThrow('Unknown function mystery')
    expect(() => body('return missing;')).toThrow('Unknown name missing')
    expect(() => body('let x = a + i; return x;')).toThrow('Mixed f32 + i32')
  })
})
