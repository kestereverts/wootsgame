// Derive the generated record layouts of a buffer that the shaders read as array<vec4f>.
// TypeGPU's memoryLayoutOf gives the byte offsets, so the WGSL struct rules decide padding.
import { d } from 'typegpu'

const lanes = 'xyzw'
const scalars: Record<string, number> = { f32: 1, vec2f: 2, vec3f: 3, vec4f: 4 }

type Path = readonly (string | number)[]

function offsetOf(schema: d.BaseData, path: Path) {
  return d.memoryLayoutOf(schema, (proxy: unknown) =>
    path.reduce<unknown>((value, key) => Reflect.get(value as object, key), proxy),
  ).offset
}

function undecorated(schema: d.BaseData) {
  return d.isDecorated(schema) ? schema.inner : schema
}

const capitalised = (name: string) => name[0]?.toUpperCase() + name.slice(1)

/**
 * Write the TypeScript module for one section of `buffer`, an array of records made of
 * 16-byte words. Vector positions are in vec4f units; `<word><Field>Index` is a float index
 * within a record for the CPU writer, and `<word><Field>` is the WGSL swizzle of its word.
 */
export function recordLayout(buffer: d.WgslStruct, section: string, options: { maxCount?: number } = {}) {
  const array = buffer.propTypes[section]
  if (!array || !d.isWgslArray(array)) throw new Error(`${section} must be an array`)
  const record = undecorated(array.elementType)
  if (!d.isWgslStruct(record)) throw new Error(`${section} must hold structs`)
  const start = offsetOf(buffer, [section])
  const stride = array.elementCount > 1 ? offsetOf(buffer, [section, 1]) - start : d.sizeOf(record)
  if (start % 16 || stride % 16) throw new Error(`${section} must start and repeat on whole vec4f`)
  if (options.maxCount !== undefined && array.elementCount > options.maxCount)
    throw new Error(
      `${section} holds ${array.elementCount} records; the light grid masks hold ${options.maxCount}`,
    )
  const lines = [
    `/** First vec4f of the section. */`,
    `export const start = ${start / 16}`,
    `export const count = ${array.elementCount}`,
    `/** vec4f per record. */`,
    `export const stride = ${stride / 16}`,
    `/** Floats per record. */`,
    `export const floats = ${stride / 4}`,
    `/** vec4f in the whole buffer. */`,
    `export const bufferVectors = ${d.sizeOf(buffer) / 16}`,
  ]
  const words = Object.entries(record.propTypes)
  for (const [i, [word, wordSchema]] of words.entries()) {
    const inner = undecorated(wordSchema)
    const offset = offsetOf(record, [word])
    const next = words[i + 1]
    const end = next ? offsetOf(record, [next[0]]) : stride
    if (offset !== 16 * i || end !== offset + 16 || !d.isWgslStruct(inner))
      throw new Error(`${section}.${word} must be a struct filling one 16-byte word`)
    lines.push(`export const ${word} = ${offset / 16}`)
    for (const [field, fieldSchema] of Object.entries(inner.propTypes)) {
      const width = scalars[fieldSchema.type]
      if (!width) throw new Error(`${section}.${word}.${field} must be f32 or a vecNf`)
      const lane = (offsetOf(record, [word, field]) - offset) / 4
      const name = `${word}${capitalised(field)}`
      lines.push(
        `export const ${name} = '${lanes.slice(lane, lane + width)}'`,
        `export const ${name}Index = ${offset / 4 + lane}`,
      )
      if (width > 1)
        for (let k = 0; k < width; k++) {
          const component = `${name}${lanes[k]?.toUpperCase()}`
          lines.push(
            `export const ${component} = '${lanes[lane + k]}'`,
            `export const ${component}Index = ${offset / 4 + lane + k}`,
          )
        }
    }
  }
  return `${lines.join('\n')}\n`
}
