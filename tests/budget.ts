import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

let scripts = 0
let total = 0
let bangkok = 0
let nightScripts = 0
let audio = 0
const includeNight = process.argv.includes('--deferred-bangkok')
for (const name of readdirSync('dist', { recursive: true, encoding: 'utf8' })) {
  const path = join('dist', name)
  if (!statSync(path).isFile()) continue
  const data = readFileSync(path)
  const bytes = Math.min(data.byteLength, gzipSync(data).byteLength)
  if (includeNight && /^audio\/[\w-]+\.(?:flac|mp3)$/.test(name)) audio += bytes
  if (/\.m?js$/.test(name)) scripts += bytes
  if (includeNight && /^assets\/bangkok-[\w-]+\.js$/.test(name)) nightScripts += bytes
  if (
    includeNight &&
    /^(?:models\/bangkok-street\.bin\.gz|models\/(?:ducatij|bangkok-(?:scooter|taxi|compact|pickup|van|crossing))\.glb\.gz|textures\/bangkok-(?:sky|shops|flats|posters|crossing|fracture|aggregate(?:-normal|-height)?|concrete(?:-normal)?|plaster|leather-(?:normal|roughness))\.webp)$/.test(
      name,
    )
  )
    bangkok += bytes
  total += bytes
}
console.log(`Compressed build estimate: ${scripts} bytes JS, ${total} bytes total`)
if (includeNight) {
  console.log(`Audio (separately delivered): ${audio} bytes`)
  console.log(
    `Deferred Bangkok art: ${bangkok} bytes, renderer: ${nightScripts} bytes. Before Bangkok: ${total - bangkok - nightScripts - audio} bytes, ${scripts - nightScripts} bytes JS.`,
  )
  if (!bangkok || bangkok > 5_000_000 || !nightScripts || nightScripts > 75_000)
    throw new Error(
      'Expected the deferred Bangkok renderer within 75 kB and its art within 5 MB during development.',
    )
}
if (
  scripts <= nightScripts ||
  scripts - nightScripts > 750_000 ||
  total - bangkok - nightScripts - audio > 5_000_000
) {
  throw new Error(
    'Expected a browser build within 750 kB JavaScript and 5 MB before the deferred Bangkok level. See docs/PERFORMANCE.md.',
  )
}
