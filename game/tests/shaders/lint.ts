// Source-level WGSL authoring rules. Each rule targets a defect class that reached players.
// The compiler gates check the captured corpus; this lint points at the source line first.
//   bun tests/shaders/lint.ts
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

export interface LintFinding {
  rule: 'fp64-literal-select' | 'painted-interpolant' | 'unguarded-varying'
  file: string
  line: number
  text: string
  message: string
}

const literal = String.raw`-?(?:\d+\.\d*|\.\d+|\d+)(?:e-?\d+)?f?`
// select(<scalar literal>, <scalar literal>, <condition without nested calls beyond one level>)
const literalSelect = new RegExp(
  String.raw`select\(\s*${literal}\s*,\s*${literal}\s*,[^()]*(?:\([^()]*\)[^()]*)*\)`,
  'g',
)
const token = 'LITERAL_SELECT'
// Measured with Naga 30 and DXC 1.9: a single literal select next to a literal or an f32
// value folds to f32. Two literal selects meeting stay double.
const hazards = [
  new RegExp(String.raw`select\(\s*\(?\s*${token}\s*\)?\s*,\s*\(?\s*${token}\s*\)?\s*,`),
  new RegExp(String.raw`${token}\s*\)?\s*[-+*/]\s*\(?\s*${token}`),
]

function lineOf(text: string, index: number) {
  return text.slice(0, index).split('\n').length
}

/**
 * Naga writes WGSL scalar literals into HLSL without a suffix, so `c ? 0.5 : 1.0` is a
 * double in HLSL. Two such selects combined with each other stay double
 * and DXIL then requires FP64, which UHD 770 class GPUs lack (wgpu #10925). An `f` suffix
 * does not help. Pair the values in vectors or select through an f32 value.
 */
export function literalSelectFindings(file: string, text: string): LintFinding[] {
  const findings: LintFinding[] = []
  for (const [index, line] of text.split('\n').entries()) {
    let reduced = line
    let previous = ''
    while (previous !== reduced) {
      previous = reduced
      reduced = reduced.replace(literalSelect, token)
    }
    if (hazards.some((hazard) => hazard.test(reduced)))
      findings.push({
        rule: 'fp64-literal-select',
        file,
        line: index + 1,
        text: line.trim(),
        message: 'Two scalar literal selects combined become FP64 in Naga HLSL',
      })
  }
  return findings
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

export function lintSource(file: string, text: string) {
  return [
    ...literalSelectFindings(file, text),
    ...paintedFindings(file, text),
    ...varyingFindings(file, text),
  ]
}

export function lintTree(root: string) {
  const findings: LintFinding[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.ts')) {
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
