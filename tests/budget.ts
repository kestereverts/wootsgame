import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

let scripts = 0
let total = 0
for (const name of readdirSync('dist', { recursive: true, encoding: 'utf8' })) {
  const path = join('dist', name)
  if (!statSync(path).isFile()) continue
  const data = readFileSync(path)
  const bytes = Math.min(data.byteLength, gzipSync(data).byteLength)
  if (/\.m?js$/.test(name)) scripts += bytes
  total += bytes
}
console.log(`Compressed build estimate: ${scripts} bytes JS, ${total} bytes total`)
if (!scripts || scripts > 750_000 || total > 5_000_000) {
  throw new Error(
    'Expected a browser build within 750 kB JavaScript and 5 MB total. See docs/PERFORMANCE.md.',
  )
}
