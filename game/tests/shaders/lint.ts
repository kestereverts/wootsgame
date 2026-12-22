// Source-level WGSL authoring rules. Each rule targets a defect class that reached players.
// The compiler gates check the captured corpus; this lint points at the source line first.
//   bun tests/shaders/lint.ts
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

export interface LintFinding {
  rule:
    | 'fp64-literal-select'
    | 'painted-interpolant'
    | 'unguarded-varying'
    | 'uniform-mat3-index'
    | 'compound-loop'
  file: string
  line: number
  text: string
  message: string
}

const literal = String.raw`-?(?:\d+\.\d*|\.\d+|\d+)(?:e-?\d+)?f?`
// select(<scalar literal>, <scalar literal>, <condition with at most one level of nested calls>).
// [^()] spans newlines, so a select split across lines still matches.
const literalSelect = new RegExp(
  String.raw`\bselect\s*\(\s*${literal}\s*,\s*${literal}\s*,[^()]*(?:\([^()]*\)[^()]*)*\)`,
  'g',
)
// Stands in for a reduced literal select. WGSL never contains @@.
const token = '@@'
// Measured with Naga 30 and DXC 1.9: a single literal select next to a literal or an f32
// value folds to f32. Two literal selects meeting stay double.
const hazards = [
  new RegExp(String.raw`\bselect\s*\(\s*\(?\s*${token}\s*\)?\s*,\s*\(?\s*${token}\s*\)?\s*,`, 'g'),
  new RegExp(String.raw`${token}\s*\)?\s*[-+*/]\s*\(?\s*${token}`, 'g'),
]

function lineOf(text: string, index: number) {
  return text.slice(0, index).split('\n').length
}

/** Blank line and block comments to spaces, keeping every newline, so offsets and lines still match. */
export function maskComments(text: string) {
  return text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (comment) => comment.replace(/[^\n]/g, ' '))
}

/**
 * Naga writes WGSL scalar literals into HLSL without a suffix, so `c ? 0.5 : 1.0` is a
 * double in HLSL. Two such selects combined with each other stay double
 * and DXIL then requires FP64, which UHD 770 class GPUs lack (wgpu #10925). An `f` suffix
 * does not help. Pair the values in vectors or select through an f32 value.
 * The whole file is scanned at once, so an expression may span lines; each finding names the
 * line where the combining select or operand starts.
 */
export function literalSelectFindings(file: string, text: string): LintFinding[] {
  // Each reduction keeps the original length and newlines: the token, then spaces.
  let reduced = maskComments(text)
  let previous = ''
  while (previous !== reduced) {
    previous = reduced
    reduced = reduced.replace(
      literalSelect,
      (match) => token + match.slice(token.length).replace(/[^\n]/g, ' '),
    )
  }
  const lines = new Set<number>()
  for (const hazard of hazards)
    for (const match of reduced.matchAll(hazard)) lines.add(lineOf(reduced, match.index))
  const source = text.split('\n')
  return [...lines]
    .sort((a, b) => a - b)
    .map((line) => ({
      rule: 'fp64-literal-select' as const,
      file,
      line,
      text: source[line - 1]?.trim() ?? '',
      message: 'Two scalar literal selects combined become FP64 in Naga HLSL',
    }))
}

/**
 * Vertex colour is painted in [0, 1], but MSAA can shade a pixel centre outside the
 * triangle, where the interpolant extrapolates. Read it through painted*() unless the
 * value is only compared (a categorical code).
 */
export function paintedFindings(file: string, text: string): LintFinding[] {
  const findings: LintFinding[] = []
  for (const match of text.matchAll(/vVertexColor\b(\.[rgbaxyzw]+)?/g)) {
    const index = match.index
    const before = text.slice(Math.max(0, index - 24), index)
    const after = text.slice(index + match[0].length, index + match[0].length + 6)
    if (/painted[34]?\(\s*$/.test(before) || /output\.$/.test(before) || /^\s*=[^=]/.test(after)) continue
    if (
      /^\s*(?:<|>|==|!=)/.test(after) ||
      /(?:<|>|==|!=)\s*$/.test(before) ||
      /step\([^,()]*,\s*$/.test(before)
    )
      continue
    if (/(?:abs|min|max)\(\s*$/.test(before) && /^\s*-/.test(after)) continue
    findings.push({
      rule: 'painted-interpolant',
      file,
      line: lineOf(text, index),
      text: text.split('\n')[lineOf(text, index) - 1]?.trim() ?? '',
      message: 'Read vertex colour through painted(), painted3() or painted4()',
    })
  }
  return findings
}

/**
 * sqrt, log and pow of a raw interpolant: extrapolation at MSAA edges leaves the domain and
 * produces NaN (the Bangkok black specks). Bound the varying to its domain first.
 */
export function varyingFindings(file: string, text: string): LintFinding[] {
  const varyings = new Set([...text.matchAll(/\bvarying\s+(\w+)\s*:/g)].map((m) => m[1] ?? ''))
  varyings.add('vVertexColor')
  const findings: LintFinding[] = []
  for (const match of text.matchAll(/\b(sqrt|inverseSqrt|log2?|pow)\(\s*(\w+)(\.[rgbaxyzw]+)?\s*[,)]/g)) {
    const name = match[2] ?? ''
    if (!varyings.has(name)) continue
    findings.push({
      rule: 'unguarded-varying',
      file,
      line: lineOf(text, match.index),
      text: text.split('\n')[lineOf(text, match.index) - 1]?.trim() ?? '',
      message: `${match[1]} of the raw varying ${name}; bound it to its domain first`,
    })
  }
  return findings
}

/**
 * WebKit's WGSL-to-Metal compiler packs uniform mat3x3f columns as PackedVec3 and omits
 * __unpack on direct column indexing (`uniform.matrix_view3[1]`), breaking Metal template
 * deduction in builtins such as dot(). Multiply by a basis vector instead.
 */
export function uniformMat3IndexFindings(file: string, text: string): LintFinding[] {
  const masked = maskComments(text)
  const mat3Uniforms = new Set(['matrix_view3', 'cubeMapRotationMatrix', 'matrix_normal'])
  for (const match of masked.matchAll(/\buniform\s+(\w+)\s*:\s*mat3x3(?:<f32>|f)\b/g))
    if (match[1]) mat3Uniforms.add(match[1])
  const findings: LintFinding[] = []
  const source = text.split('\n')
  for (const match of masked.matchAll(/\buniform\.(\w+)\s*\[/g)) {
    const name = match[1] ?? ''
    if (!mat3Uniforms.has(name)) continue
    const line = lineOf(masked, match.index)
    findings.push({
      rule: 'uniform-mat3-index',
      file,
      line,
      text: source[line - 1]?.trim() ?? '',
      message: `Direct column indexing on mat3x3f uniform ${name} fails Metal compilation on iOS 26 WebKit`,
    })
  }
  return findings
}

/**
 * Direct3D's FXC compiler drops iterations when a for condition also tests another value and a
 * nested loop uses continue. Bangkok's WebGL2 light volume lost most of its shop light that way.
 */
export function compoundLoopFindings(file: string, text: string): LintFinding[] {
  const source = text.split('\n')
  return [...maskComments(text).matchAll(/\bfor\s*\(\s*var\b[^;]*;[^;]*(?:&&|\|\|)[^;]*;/g)].map((match) => {
    const line = lineOf(text, match.index)
    return {
      rule: 'compound-loop' as const,
      file,
      line,
      text: source[line - 1]?.trim() ?? '',
      message: 'Test only the loop variable. Put other conditions in an if around the loop',
    }
  })
}

export function lintSource(file: string, text: string) {
  return [
    ...literalSelectFindings(file, text),
    ...paintedFindings(file, text),
    ...varyingFindings(file, text),
    ...uniformMat3IndexFindings(file, text),
    ...compoundLoopFindings(file, text),
  ]
}

export function lintTree(root: string) {
  const findings: LintFinding[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      // The GLSL translator lists engine symbols by name but holds no shader code.
      else if (entry.name.endsWith('.ts') && entry.name !== 'glsl.ts') {
        const text = readFileSync(path, 'utf8')
        // Only files that embed WGSL.
        if (/\bfn\s+\w+\s*\(|\bvarying\s+\w+\s*:|vVertexColor/.test(text))
          findings.push(...lintSource(relative(join(root, '..'), path), text))
      }
    }
  }
  walk(root)
  return findings
}

if (import.meta.main) {
  const findings = lintTree(join(import.meta.dirname, '../../src'))
  for (const f of findings) console.log(`${f.file}:${f.line} ${f.rule}: ${f.message}\n    ${f.text}`)
  console.log(`${findings.length} shader lint findings`)
  if (findings.length) process.exit(1)
}
