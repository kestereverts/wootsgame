export const campaignSeed = '4755544c414e442d57484541542d3031'

export function isSeed(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
}

function rotate(x: number, k: number) {
  return (x << k) | (x >>> (32 - k))
}

function mix(x: number) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}

export function xoshiro(a: number, b: number, c: number, d: number) {
  if (!(a | b | c | d)) d = 1
  return () => {
    const value = Math.imul(rotate(Math.imul(b, 5), 7), 9) >>> 0
    const t = b << 9
    c ^= a
    d ^= b
    b ^= c
    a ^= d
    c ^= t
    d = rotate(d, 11)
    return value / 4294967296
  }
}

export function stream(seed: string, name: string) {
  if (!isSeed(seed)) throw new Error('Invalid course seed')
  let key = 2166136261
  for (let i = 0; i < name.length; i++) key = Math.imul(key ^ name.charCodeAt(i), 16777619)
  function word(i: number) {
    return mix(Number.parseInt(seed.slice(i * 8, i * 8 + 8), 16) ^ mix(key + i))
  }
  return xoshiro(word(0), word(1), word(2), word(3))
}
