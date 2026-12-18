// Shorten only function-local WGSL names. PlayCanvas binds globals by name
// and accesses vertex outputs and structure fields from injected shader chunks.
export function compactLocals(shader: string, pack = false) {
  let text = ''
  let start = -1,
    depth = 0,
    cursor = 0
  for (const token of shader.matchAll(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|^[ \t]*#.*|^[ \t]*fn \w+\(|[{}]/gm)) {
    if (token[0].trimStart().startsWith('fn ')) {
      start = token.index
      depth = 0
    } else if (start < 0) continue
    else if (token[0] === '{') depth++
    else if (token[0] === '}' && --depth === 0) {
      const end = token.index + 1
      const fn = shorten(shader.slice(start, end))
      text += shader.slice(cursor, start) + (pack ? joinStatements(fn) : fn)
      cursor = end
      start = -1
    }
  }
  return text + shader.slice(cursor)
}

// PlayCanvas scans global bindings line by line. Only join statements inside
// functions, preserving comments, directives and template boundaries.
function joinStatements(fn: string) {
  return fn.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|^[ \t]*#.*|([;{}])\n[ \t]*(?=[^\s#/\0])/gm,
    (match, end: string | undefined) => end ?? match,
  )
}

function shorten(body: string) {
  const start = body.indexOf('{')
  const header = body.slice(0, start)
  const block = body.slice(start)
  const names = new Map<string, string>()
  const used = new Set(body.match(/\b\w+\b/g))
  const reserved = new Set(header.match(/\b\w+\b/g))
  const untouched = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|^[ \t]*#.*/gm
  const code = block.replace(untouched, (line) => {
    if (line.trimStart().startsWith('#')) {
      for (const word of line.match(/\b\w+\b/g) ?? []) reserved.add(word)
    }
    return ' '.repeat(line.length)
  })
  let i = 0
  for (const match of code.matchAll(/\b(?:var|let) (\w{3,})\b/g)) {
    const name = match[1]
    if (!name || name === 'output' || reserved.has(name) || names.has(name)) continue
    // A shadowed global, including the RHS of its own declaration, must keep its spelling.
    const uses = new RegExp(`(?<!\\.)\\b${name}\\b`)
    if (uses.test(code.slice(0, match.index)) || new RegExp(`\\b${name}\\s*\\(`).test(code)) continue
    const rest = code.slice(match.index + match[0].length)
    if (uses.test(rest.slice(0, rest.indexOf(';')))) continue
    let depth = 1
    for (const brace of rest.matchAll(/[{}]/g)) {
      depth += brace[0] === '{' ? 1 : -1
      if (!depth) {
        if (uses.test(rest.slice(brace.index + 1))) reserved.add(name)
        break
      }
    }
    if (reserved.has(name)) continue
    let short: string
    do {
      short = String.fromCharCode(65 + (i % 26)) + (i < 26 ? '' : Math.floor(i / 26))
      i++
    } while (used.has(short))
    names.set(name, short)
  }
  return (
    header +
    block.replace(/(?<!\.)\b\w+\b/g, (word, index: number) =>
      code[index] === ' ' ? word : (names.get(word) ?? word),
    )
  )
}

// Build-time whitespace compaction for WGSL in one template literal, split at its
// interpolations. Preprocessor lines keep their own lines and text, declarations keep the
// colon spacing PlayCanvas compares across stages, and whitespace at an interpolation edge
// stays as written, so an interpolated value can never join an operator into '--' or '//'.
export function compactTemplate(quasis: string[]) {
  const segments = compactLocals(quasis.join('\0'), true).split('\0')
  return segments.map((segment, i) => compactSegment(segment, i > 0, i < segments.length - 1))
}

function compactSegment(segment: string, afterValue: boolean, beforeValue: boolean) {
  const lines = segment.split('\n')
  return lines
    .map((raw, index) => {
      const first = index === 0
      const last = index === lines.length - 1
      const lead = afterValue && first ? (/^[ \t]*/.exec(raw)?.[0] ?? '') : ''
      const trail = beforeValue && last ? (/[ \t]*$/.exec(raw)?.[0] ?? '') : ''
      const line = raw.slice(lead.length, raw.length - trail.length).replace(/^[ \t]+/, '')
      if (line.startsWith('#')) return lead + line + trail
      // Whole-line comments explain the source, not the shipped WGSL. Only a comment that ends
      // within this segment is dropped; its newline stays.
      if (line.startsWith('//') && !last) return ''
      const at = line.indexOf('//')
      const code = at < 0 ? line : line.slice(0, at)
      const comment = at < 0 ? '' : line.slice(at)
      return lead + compactCode(code) + comment + trail
    })
    .join('\n')
}

// '-' and '/' lose their spaces only where that cannot form '--', '//' or '/*'.
function compactCode(code: string) {
  return code
    .replace(/ *([,;=(){}+<>|&]) */g, '$1')
    .replace(/(?<=[\s(,=+*/<>-])0\.(?=\d)/g, '.')
    .replace(/ *([-/*]) */g, (match: string, op: string, offset: number, text: string) => {
      const before = text[offset - 1]
      const after = text[offset + match.length]
      if (op === '-' && (before === '-' || after === '-')) return match
      if (op !== '-' && (before === '/' || after === '/' || (op === '/' && after === '*'))) return match
      if (offset === 0 || offset + match.length === text.length) return match.trim() === match ? match : op
      return op
    })
}
