import { expect, test } from 'bun:test'
import { compactLocals } from '../compact-wgsl.ts'

test('Minified rain locals preserve PlayCanvas bindings, fields and template boundaries', () => {
  const source = `uniform color: vec3f;
varying tint: vec4f;
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
  var output: FragmentOutput;
  let color = uniform.color * \0;
  let A = 0.4;
  if (A > 0.0) { output.color = vec4f(color, A); }
  return output;
}
var lookup: texture_2d<f32>;`
  const result = compactLocals(source)
  expect(result).toContain('uniform color: vec3f;\nvarying tint: vec4f;')
  expect(result).toContain('let B = uniform.color * \0;')
  expect(result).toContain('output.color = vec4f(B, A)')
  expect(result).toContain('return output;')
  expect(result).toContain('var lookup: texture_2d<f32>;')
})

test('Single-line helpers, nested blocks and line comments cannot rename unrelated values', () => {
  const source = `fn first() -> f32 { let size = 0.5; return size; }
uniform size: f32;
fn second(size: f32) -> f32 {
  // } let size = 1.0;
  var total = size;
  if (size > 0.0) { total *= 2.0; }
  return total;
}`
  const result = compactLocals(source)
  expect(result).toContain('let A = 0.5; return A;')
  expect(result).toContain('uniform size: f32;\nfn second(size: f32)')
  expect(result).toContain('var A = size;')
  expect(result).toContain('return A;')
})

test('Keep names that would capture parameters, builtins, macros or outer values', () => {
  const shader = `  fn tint(power: f32) -> f32 {
  let sky = sky(direction);
  let local = power * scale;
  // Keep the text of this comment, including local.
  #ifdef custom
  let custom = 1.0;
  #endif
  if (local > 0.0) { let scale = 1.0; let power = local; }
  return local;
}`
  const code = compactLocals(shader)
  expect(code).toContain('let sky = sky(direction);')
  expect(code).toContain('let A = power * scale;')
  expect(code).toContain('let scale = 1.0; let power = A;')
  expect(code).toContain('including local.')
  expect(code).toContain('#ifdef custom\n  let custom')
})

test('Leave an outer reference untouched after its local namesake goes out of scope', () => {
  const source = `fn tone() -> f32 {
  if (check()) { let intensity = 1.0; return intensity; }
  return intensity;
}`
  expect(compactLocals(source)).toBe(source)
})
