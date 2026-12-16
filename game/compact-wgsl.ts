// Shorten only function-local WGSL names. PlayCanvas binds globals by name
// and accesses vertex outputs and structure fields from injected shader chunks.
export function compactLocals(shader: string) {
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
      text += shader.slice(cursor, start) + shorten(shader.slice(start, end))
      cursor = end
      start = -1
    }
  }
  return text + shader.slice(cursor)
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
