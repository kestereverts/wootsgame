// Translate the game's WGSL, in the dialect PlayCanvas accepts, to GLSL ES 3.00.
// Only the WebGL2 device loads this module. It covers the subset the shaders use and
// throws on anything else, so a new construct fails the shader checks instead of drawing wrongly.
import { dataWidthBits } from './data-width.ts'

type Kind = 'word' | 'number' | 'operator' | 'directive' | 'string' | 'end'
interface Token {
  kind: Kind
  text: string
}
interface Typed {
  code: string
  type: string
}
interface Signature {
  params: string[]
  result: string
}

export interface Scope {
  values: Map<string, string>
  functions: Map<string, Signature>
  structs: Map<string, Map<string, string>>
  storage: Set<string>
  varyings: Set<string>
  stage: 'vertex' | 'fragment'
}

const scalarNames: Record<string, string> = { f32: 'float', i32: 'int', u32: 'uint', bool: 'bool' }
const suffixes: Record<string, string> = { f: 'f32', i: 'i32', u: 'u32', b: 'bool' }
const letters: Record<string, string> = { f32: 'f', i32: 'i', u32: 'u', bool: 'b' }
const prefixes: Record<string, string> = { f: '', i: 'i', u: 'u', b: 'b' }
const vector = /^vec([234])([fiub])$/
const matrix = /^mat([234])x([234])f$/

// GLSL keywords, reserved words and macros that are ordinary names in WGSL.
const reserved = new Set(
  `active asm attribute buffer cast centroid class common double enum extern external filter fixed flat
  float goto half hvec2 hvec3 hvec4 in inline inout input int interface invariant layout long lowp mediump
  highp namespace noinline noise1 noise2 noise3 noise4 out output packed partition patch precision public
  resource sample sampler2D shared short sizeof smooth static subroutine superp template texture this
  typedef uint union unsigned using varying vec2 vec3 vec4 void volatile saturate PI main`.split(/\s+/),
)

const engineValues: Record<string, string> = {
  vPositionW: 'vec3f',
  vNormalW: 'vec3f',
  dVertexNormalW: 'vec3f',
  dNormalW: 'vec3f',
  dViewDirW: 'vec3f',
  dReflDirW: 'vec3f',
  dAlbedo: 'vec3f',
  dAlpha: 'f32',
  dEmission: 'vec3f',
  dGlossiness: 'f32',
  dMetalness: 'f32',
  dDiffuseLight: 'vec3f',
  dSpecularLight: 'vec3f',
  dAtten: 'f32',
  dTBN: 'mat3x3f',
  dModelMatrix: 'mat4x4f',
  dNormalMatrix: 'mat3x3f',
  dPositionW: 'vec3f',
  vVertexColor: 'vec4f',
  vUv0: 'vec2f',
  vUv1: 'vec2f',
  vertex_position: 'vec4f',
  vertex_normal: 'vec3f',
  vertex_color: 'vec4f',
  vertex_texCoord0: 'vec2f',
  instance_line1: 'vec4f',
  instance_line2: 'vec4f',
  instance_line3: 'vec4f',
  instance_line4: 'vec4f',
  litArgs_albedo: 'vec3f',
  litArgs_opacity: 'f32',
  litArgs_emission: 'vec3f',
  litArgs_worldNormal: 'vec3f',
  litArgs_ao: 'f32',
  litArgs_gloss: 'f32',
  litArgs_metalness: 'f32',
  litArgs_specularity: 'vec3f',
  litArgs_sheen_specularity: 'vec3f',
  litArgs_clearcoat_specularity: 'f32',
  view_position: 'vec3f',
  light_globalAmbient: 'vec3f',
  light0_shadowMatrix: 'mat4x4f',
  light0_shadowMap: 'texture_depth_2d',
  matrix_view: 'mat4x4f',
  matrix_view3: 'mat3x3f',
  matrix_model: 'mat4x4f',
  matrix_projection: 'mat4x4f',
  matrix_viewProjection: 'mat4x4f',
  sceneTexture: 'texture_2d<f32>',
  sceneTextureSize: 'vec4f',
  shadow: 'f32',
  shadowAttenuation: 'f32',
  posW: 'vec4f',
  localPos: 'vec3f',
  vertexPosition: 'vec3f',
  modelMatrix: 'mat4x4f',
}
const engineFunctions: Record<string, Signature> = {
  combineColor: { params: ['vec3f', 'vec3f', 'f32'], result: 'vec3f' },
  gammaCorrectOutput: { params: ['vec3f'], result: 'vec3f' },
  toneMap: { params: ['vec3f'], result: 'vec3f' },
  getGrabScreenPos: { params: ['vec4f'], result: 'vec2f' },
  getLinearScreenDepth: { params: ['vec2f'], result: 'f32' },
  getLocalPosition: { params: ['vec3f'], result: 'vec3f' },
  float2vec4: { params: ['f32'], result: 'vec4f' },
}
// The engine's GLSL chunks overload where its WGSL chunks use separate names.
const engineNames: Record<string, string> = { getLinearScreenDepthFrag: 'getLinearScreenDepth()' }

// Builtins whose result has the type of their first argument.
const elementwise = new Set(
  `abs acos acosh asin asinh atan atanh ceil clamp cos cosh cross degrees exp exp2 faceForward floor fract
  log log2 max min mix normalize pow radians reflect refract round sign sin sinh smoothstep sqrt step tan
  tanh trunc`.split(/\s+/),
)
const renamed: Record<string, string> = {
  atan2: 'atan',
  inverseSqrt: 'inversesqrt',
  dpdx: 'dFdx',
  dpdy: 'dFdy',
  fwidth: 'fwidth',
  faceForward: 'faceforward',
  round: 'roundEven',
}
const builtins: Record<string, Typed> = {
  pcPosition: { code: 'gl_FragCoord', type: 'vec4f' },
  pcVertexIndex: { code: 'uint(gl_VertexID)', type: 'u32' },
  pcInstanceIndex: { code: 'uint(gl_InstanceID)', type: 'u32' },
}
const bitcasts: Record<string, string> = {
  'f32>u32': 'floatBitsToUint',
  'f32>i32': 'floatBitsToInt',
  'u32>f32': 'uintBitsToFloat',
}
const comparisons: Record<string, string> = {
  '<': 'lessThan',
  '<=': 'lessThanEqual',
  '>': 'greaterThan',
  '>=': 'greaterThanEqual',
  '==': 'equal',
  '!=': 'notEqual',
}
const precedence: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '|': 3,
  '^': 4,
  '&': 5,
  '==': 6,
  '!=': 6,
  '<': 7,
  '>': 7,
  '<=': 7,
  '>=': 7,
  '<<': 8,
  '>>': 8,
  '+': 9,
  '-': 9,
  '*': 10,
  '/': 10,
  '%': 10,
}

const helpers = {
  wgslMod: ['float', 'vec2', 'vec3', 'vec4']
    .map((t) => `${t} wgslMod(${t} a, ${t} b) { return a - b * trunc(a / b); }`)
    .join('\n'),
  wgslCtz:
    'uint wgslCtz(uint v) { return v == 0u ? 32u : uint(floatBitsToInt(float(v & (~v + 1u))) >> 23) - 127u; }',
  wgslPopcount: `uint wgslPopcount(uint v) {
  v -= (v >> 1) & 0x55555555u;
  v = (v & 0x33333333u) + ((v >> 2) & 0x33333333u);
  return (((v + (v >> 4)) & 0x0F0F0F0Fu) * 0x01010101u) >> 24;
}`,
  wgslUnpack4x8:
    'vec4 wgslUnpack4x8(uint v) { return vec4(uvec4(v, v >> 8, v >> 16, v >> 24) & 255u) / 255.0; }',
}
type Helper = keyof typeof helpers

const pattern =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|(#(?:[^\n\\]|\\[\s\S])*)|((?:0[xX][\da-fA-F]+|\d+\.\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+|\d+)[fuih]?)|([A-Za-z_]\w*)|(->|<<=|>>=|&&|\|\||<=|>=|==|!=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|\+\+|--|<<|[-+*/%&|^~!<>=(){}[\].,;:@])|\s+|(.)/g

function tokenize(source: string) {
  const tokens: Token[] = []
  for (const match of source.matchAll(pattern)) {
    const [, directive, number, word, operator, unknown] = match
    if (directive !== undefined) tokens.push({ kind: 'directive', text: directive.trimEnd() })
    else if (number !== undefined) tokens.push({ kind: 'number', text: number })
    else if (word !== undefined) tokens.push({ kind: 'word', text: word })
    else if (operator !== undefined) tokens.push({ kind: 'operator', text: operator })
    else if (unknown !== undefined) throw new Error(`Unexpected ${unknown} in WGSL`)
  }
  return tokens
}

export function createScope(stage: Scope['stage']): Scope {
  return {
    values: new Map(),
    functions: new Map(),
    structs: new Map(),
    storage: new Set(),
    varyings: new Set(),
    stage,
  }
}

const isAbstract = (type: string) => type === 'int' || type === 'float'
const concrete = (type: string) => (type === 'int' ? 'i32' : type === 'float' ? 'f32' : type)

function component(type: string): string {
  const parts = vector.exec(type)
  if (parts) return suffixes[parts[2] ?? ''] ?? 'f32'
  return matrix.test(type) ? 'f32' : type
}
const width = (type: string) => Number(vector.exec(type)?.[1] ?? 1)
const vectorOf = (n: number, scalar: string) => (n === 1 ? scalar : `vec${n}${letters[concrete(scalar)]}`)

function coerce(value: Typed, scalar: string): Typed {
  if (!isAbstract(value.type)) return value
  const target = concrete(scalar)
  const literal = /^\d+$/.test(value.code)
  if (target === 'f32') {
    const code = value.type === 'float' ? value.code : literal ? `${value.code}.0` : `float(${value.code})`
    return { code, type: 'f32' }
  }
  if (value.type === 'float') throw new Error(`${value.code} is not an integer`)
  if (target === 'u32') return { code: literal ? `${value.code}u` : `uint(${value.code})`, type: 'u32' }
  return { code: value.code, type: 'i32' }
}

const arrayType = /^array<(.*),(\d+)>$/

export function glslType(type: string): string {
  const scalar = scalarNames[type]
  if (scalar) return scalar
  const vec = vector.exec(type)
  if (vec) return `${prefixes[vec[2] ?? '']}vec${vec[1]}`
  const mat = matrix.exec(type)
  if (mat) return mat[1] === mat[2] ? `mat${mat[1]}` : `mat${mat[1]}x${mat[2]}`
  if (/^[A-Z]\w*$/.test(type)) return type
  throw new Error(`Unsupported type ${type}`)
}

function declare(type: string, name: string) {
  const list = arrayType.exec(type)
  return list ? `${glslType(list[1] ?? '')} ${name}[${list[2]}]` : `${glslType(type)} ${name}`
}

function samplerType(type: string) {
  if (type === 'texture_depth_2d') return 'sampler2DShadow'
  const parts = /^texture_(2d|2d_array|3d|cube)<(f32|uff|u32|i32)>$/.exec(type)
  if (!parts) throw new Error(`Unsupported texture ${type}`)
  const shape = { '2d': '2D', '2d_array': '2DArray', '3d': '3D', cube: 'Cube' }[parts[1] ?? '']
  return `${parts[2] === 'u32' ? 'u' : parts[2] === 'i32' ? 'i' : ''}sampler${shape}`
}

class Translator {
  private readonly tokens: Token[]
  private readonly scope: Scope
  // Record declarations without translating function bodies.
  private readonly scanning: boolean
  private at = 0
  private readonly locals: Map<string, Typed>[] = []
  private result = 'void'
  private entry = false
  readonly needs = new Set<Helper>()
  // WGSL functions may call later ones. GLSL needs a prototype first.
  private readonly pending = new Set<string>()
  private readonly forward = new Set<string>()

  constructor(source: string, scope: Scope, scanning: boolean) {
    this.scope = scope
    this.scanning = scanning
    this.tokens = tokenize(source)
    for (const [i, { text }] of this.tokens.entries())
      if (text === 'fn') this.pending.add(this.tokens[i + 1]?.text ?? '')
  }

  private get token(): Token {
    return this.tokens[this.at] ?? { kind: 'end', text: '' }
  }
  private fail(message: string): never {
    const near = this.tokens
      .slice(Math.max(0, this.at - 14), this.at + 6)
      .map((t) => t.text)
      .join(' ')
    throw new Error(`${message} near: ${near}`)
  }
  private is(text: string) {
    return this.token.text === text && this.token.kind !== 'directive'
  }
  private take(text: string) {
    if (!this.is(text)) return false
    this.at++
    return true
  }
  private expect(text: string) {
    if (!this.take(text)) this.fail(`Expected ${text}`)
  }
  private word() {
    const { kind, text } = this.token
    if (kind !== 'word') this.fail('Expected a name')
    this.at++
    return text
  }
  // Close a template list, splitting a comparison token that starts with >.
  private closeAngle() {
    const { text } = this.token
    if (text === '>') this.at++
    else if (text === '>=') this.tokens[this.at] = { kind: 'operator', text: '=' }
    else this.fail('Expected >')
  }

  private safe(name: string) {
    return reserved.has(name) ? `${name}_` : name
  }

  private type(): string {
    const name = this.word()
    if (!this.is('<')) return name
    this.expect('<')
    if (/^vec[234]$/.test(name)) {
      const scalar = this.type()
      this.closeAngle()
      return vectorOf(Number(name[3]), scalar)
    }
    if (/^mat[234]x[234]$/.test(name)) {
      this.type()
      this.closeAngle()
      return `${name}f`
    }
    if (name === 'array') {
      const element = this.type()
      if (!this.take(',')) {
        this.closeAngle()
        return `array<${element}>`
      }
      const size = this.token.text.replace(/u$/, '')
      this.at++
      this.closeAngle()
      return `array<${element},${size}>`
    }
    const argument = this.word()
    this.closeAngle()
    return `${name}<${argument}>`
  }

  private lookup(name: string): Typed | undefined {
    for (let i = this.locals.length - 1; i >= 0; i--) {
      const value = this.locals[i]?.get(name)
      if (value) return value
    }
    return this.global(name)
  }
  private global(name: string): Typed | undefined {
    const type = this.scope.values.get(name) ?? engineValues[name]
    return type ? { code: this.safe(name), type } : undefined
  }
  // WGSL keeps uniforms in their own namespace. A local may reuse a uniform's name.
  private local(name: string, type: string) {
    const clash = this.scope.values.has(name) || name in engineValues || this.scope.functions.has(name)
    const code = clash ? `${name}_` : this.safe(name)
    this.locals.at(-1)?.set(name, { code, type })
    return code
  }

  private primary(): Typed {
    const { kind, text } = this.token
    if (kind === 'number') {
      this.at++
      return this.number(text)
    }
    if (this.take('(')) {
      const inner = this.expression()
      this.expect(')')
      return { code: `(${inner.code})`, type: inner.type }
    }
    if (kind !== 'word') this.fail('Expected a value')
    if (text === 'true' || text === 'false') {
      this.at++
      return { code: text, type: 'bool' }
    }
    const next = this.tokens[this.at + 1]?.text
    if (text === 'uniform' && next === '.') {
      this.at += 2
      const name = this.word()
      return this.global(name) ?? this.fail(`Unknown uniform ${name}`)
    }
    if (text === 'input' && next === '.' && this.entry) {
      this.at += 2
      const name = this.word()
      if (name === 'vertexIndex') return { code: 'uint(gl_VertexID)', type: 'u32' }
      if (name === 'instanceIndex') return { code: 'uint(gl_InstanceID)', type: 'u32' }
      if (name === 'position') return { code: 'gl_FragCoord', type: 'vec4f' }
      return this.global(name) ?? this.fail(`Unknown input ${name}`)
    }
    if (text === 'output' && next === '.' && !this.locals.some((names) => names.has('output'))) {
      this.at += 2
      return this.output(this.word())
    }
    const builtin = builtins[text]
    if (builtin) {
      this.at++
      return builtin
    }
    if (
      next === '(' ||
      (next === '<' && /^(vec[234]|mat[234]x[234]|array|bitcast)$/.test(text) && !this.lookup(text))
    )
      return this.call()
    this.at++
    if (this.scope.storage.has(text)) return this.fetch(text)
    return this.lookup(text) ?? this.fail(`Unknown name ${text}`)
  }

  private number(text: string): Typed {
    if (/^0[xX]/.test(text)) {
      const unsigned = text.endsWith('u')
      return { code: text, type: unsigned ? 'u32' : 'int' }
    }
    const digits = text.replace(/[fuih]$/, '')
    const suffix = text.slice(digits.length)
    if (suffix === 'u') return { code: `${digits}u`, type: 'u32' }
    if (suffix === 'i') return { code: digits, type: 'i32' }
    const real = /[.eE]/.test(digits)
    if (suffix === 'f' || suffix === 'h') return { code: real ? digits : `${digits}.0`, type: 'f32' }
    return { code: digits, type: real ? 'float' : 'int' }
  }

  private output(name: string): Typed {
    if (this.scope.stage === 'vertex' && name === 'position') return { code: 'gl_Position', type: 'vec4f' }
    if (this.scope.stage === 'fragment') {
      if (name === 'color') return { code: 'gl_FragColor', type: 'vec4f' }
      if (/^color[1-7]$/.test(name)) return { code: `pcFragColor${name[5]}`, type: 'vec4f' }
      if (name === 'fragDepth') return { code: 'gl_FragDepth', type: 'f32' }
    }
    return this.global(name) ?? this.fail(`Unknown output ${name}`)
  }

  // Storage buffers become data textures with a fixed row length.
  private fetch(name: string): Typed {
    const element = this.scope.values.get(name) ?? ''
    this.expect('[')
    const index = this.expression()
    this.expect(']')
    const i = index.type === 'u32' ? `int(${index.code})` : index.code
    const swizzle = width(element) === 1 ? '.r' : ''
    const mask = (1 << dataWidthBits) - 1
    return {
      code: `texelFetch(${name}, ivec2((${i}) & ${mask}, (${i}) >> ${dataWidthBits}), 0)${swizzle}`,
      type: element,
    }
  }

  private postfix(): Typed {
    let value = this.primary()
    for (;;) {
      if (this.take('.')) {
        const name = this.word()
        const members = this.scope.structs.get(value.type)
        const type = members
          ? (members.get(name) ?? this.fail(`Unknown member ${name}`))
          : /^[xyzwrgba]{1,4}$/.test(name) && vector.test(value.type)
            ? vectorOf(name.length, component(value.type))
            : this.fail(`Cannot read ${name} of ${value.type}`)
        value = { code: `${value.code}.${members ? this.safe(name) : name}`, type }
      } else if (this.take('[')) {
        const index = coerce(this.expression(), 'i32')
        this.expect(']')
        const list = arrayType.exec(value.type)
        const mat = matrix.exec(value.type)
        const type = list?.[1] ?? (mat ? `vec${mat[2]}f` : component(value.type))
        value = { code: `${value.code}[${index.code}]`, type }
      } else return value
    }
  }

  private unary(): Typed {
    for (const operator of ['-', '!', '~']) {
      if (!this.take(operator)) continue
      const value = this.unary()
      if (operator === '!' && vector.test(value.type)) return { code: `not(${value.code})`, type: value.type }
      return { code: `(${operator}${value.code})`, type: value.type }
    }
    return this.postfix()
  }

  expression(minimum = 1): Typed {
    let left = this.unary()
    for (;;) {
      let operator = this.token.text
      // Shifts right arrive as two tokens so nested template lists can close.
      const shift = operator === '>' && this.tokens[this.at + 1]?.text === '>'
      if (shift) operator = '>>'
      const level = this.token.kind === 'operator' ? precedence[operator] : undefined
      if (level === undefined || level < minimum) return left
      this.at += shift ? 2 : 1
      left = this.binary(operator, left, this.expression(level + 1))
    }
  }

  private binary(operator: string, a: Typed, b: Typed): Typed {
    if (operator === '<<' || operator === '>>')
      return { code: `(${a.code} ${operator} ${b.code})`, type: a.type }
    if (isAbstract(a.type) && isAbstract(b.type)) {
      const type = a.type === 'float' || b.type === 'float' ? 'float' : 'int'
      if (type === 'float') {
        a = coerce(a, 'f32')
        b = coerce(b, 'f32')
      }
      const compared = operator in comparisons
      return { code: `(${a.code} ${operator} ${b.code})`, type: compared ? 'bool' : type }
    }
    a = coerce(a, component(b.type))
    b = coerce(b, component(a.type))
    const n = Math.max(width(a.type), width(b.type))
    if (operator in comparisons) {
      if (n === 1) return { code: `(${a.code} ${operator} ${b.code})`, type: 'bool' }
      return { code: `${comparisons[operator]}(${a.code}, ${b.code})`, type: `vec${n}b` }
    }
    if (operator === '&&' || operator === '||')
      return { code: `(${a.code} ${operator} ${b.code})`, type: 'bool' }
    if (component(a.type) !== component(b.type)) this.fail(`Mixed ${a.type} ${operator} ${b.type}`)
    if (component(a.type) === 'bool') {
      if (n > 1 || operator === '^') this.fail('Unsupported boolean operator')
      return { code: `(${a.code} ${operator}${operator} ${b.code})`, type: 'bool' }
    }
    const left = matrix.exec(a.type)
    const right = matrix.exec(b.type)
    let type = width(a.type) >= width(b.type) ? a.type : b.type
    if (left && right) type = operator === '*' ? `mat${right[1]}x${left[2]}f` : a.type
    else if (left) type = vector.test(b.type) ? `vec${left[2]}f` : a.type
    else if (right) type = vector.test(a.type) ? `vec${right[1]}f` : b.type
    if (operator === '%' && component(type) === 'f32') {
      this.needs.add('wgslMod')
      const cast = (v: Typed) => (v.type === type ? v.code : `${glslType(type)}(${v.code})`)
      return { code: `wgslMod(${cast(a)}, ${cast(b)})`, type }
    }
    return { code: `(${a.code} ${operator} ${b.code})`, type }
  }

  private arguments(): Typed[] {
    const list: Typed[] = []
    this.expect('(')
    while (!this.take(')')) {
      list.push(this.expression())
      if (!this.is(')')) this.expect(',')
    }
    return list
  }

  // Texture arguments name resources, and their samplers have no counterpart.
  private textureCall(name: string): Typed {
    this.expect('(')
    const resource = this.word()
    const type = this.lookup(resource)?.type ?? this.fail(`Unknown texture ${resource}`)
    const rest: Typed[] = []
    while (this.take(',')) {
      if (this.token.text === `${resource}Sampler`) {
        this.at++
        continue
      }
      rest.push(this.expression())
    }
    this.expect(')')
    const whole = (i: number) => {
      const value = rest[i]
      return value && coerce(value, 'i32')
    }
    const integer = /<u32>$/.test(type)
    const result = integer ? 'vec4u' : 'vec4f'
    const texture = this.safe(resource)
    if (name === 'textureLoad') {
      const cell = whole(0) ?? this.fail('Missing texel')
      const at = cell.type === 'vec2i' ? cell.code : `ivec2(${cell.code})`
      return { code: `texelFetch(${texture}, ${at}, ${whole(1)?.code ?? '0'})`, type: result }
    }
    if (name === 'textureDimensions')
      return { code: `uvec2(textureSize(${texture}, ${whole(0)?.code ?? '0'}))`, type: 'vec2u' }
    const [uv, extra, last] = rest.map((value) => coerce(value, 'f32').code)
    switch (name) {
      case 'textureSample':
        return { code: `texture(${texture}, ${uv})`, type: result }
      case 'textureSampleBias':
        return { code: `texture(${texture}, ${uv}, ${extra})`, type: result }
      case 'textureSampleLevel':
        return { code: `textureLod(${texture}, ${uv}, ${extra})`, type: result }
      case 'textureSampleGrad':
        return { code: `textureGrad(${texture}, ${uv}, ${extra}, ${last})`, type: result }
      case 'textureSampleCompareLevel':
        return { code: `textureLod(${texture}, vec3(${uv}, ${extra}), 0.0)`, type: 'f32' }
    }
    return this.fail(`Unsupported ${name}`)
  }

  private call(): Typed {
    const start = this.at
    const name = this.word()
    if (/^texture[A-Z]/.test(name)) return this.textureCall(name)
    if (this.scope.functions.has(name) || name in engineFunctions || this.scope.structs.has(name)) {
      const signature = this.scope.functions.get(name) ?? engineFunctions[name]
      const params = signature?.params ?? [...(this.scope.structs.get(name)?.values() ?? [])]
      if (this.pending.has(name)) this.forward.add(name)
      const list = this.arguments()
      if (list.length !== params.length) this.fail(`${name} takes ${params.length} arguments`)
      const code = list.map((value, i) => coerce(value, component(params[i] ?? 'f32')).code)
      return { code: `${this.safe(name)}(${code.join(', ')})`, type: signature?.result ?? name }
    }
    const engine = engineNames[name]
    if (engine) {
      this.arguments()
      return { code: engine, type: 'f32' }
    }
    if (/^(vec[234][fiub]?|mat[234]x[234]f?|array|f32|i32|u32|bool)$/.test(name)) {
      this.at = start
      return this.construct()
    }
    if (name === 'bitcast') {
      this.at = start
      const target = this.type().slice(8, -1)
      const value = this.arguments()[0] ?? this.fail('Missing value')
      const from = component(value.type)
      const to = component(target)
      const convert = bitcasts[`${from}>${to}`]
      return { code: `${convert ?? glslType(target)}(${value.code})`, type: target }
    }
    return this.builtin(name, this.arguments())
  }

  private construct(): Typed {
    let type = this.type()
    const list = this.arguments()
    const values = list.map((value) => coerce(value, isAbstract(value.type) ? value.type : 'f32'))
    if (type === 'array') {
      const element = concrete(list[0]?.type ?? 'f32')
      type = `array<${element},${list.length}>`
    }
    if (/^vec[234]$/.test(type)) type = vectorOf(Number(type[3]), concrete(component(list[0]?.type ?? 'f32')))
    const array = arrayType.exec(type)
    if (array) {
      const element = array[1] ?? ''
      const code = list.map((value) => coerce(value, component(element)).code).join(', ')
      return { code: `${glslType(element)}[${array[2]}](${code})`, type }
    }
    const name = glslType(type)
    if (!values.length) return { code: `${name}(${scalarNames[type] === 'bool' ? 'false' : '0'})`, type }
    return { code: `${name}(${values.map((value) => value.code).join(', ')})`, type }
  }

  private choose([no, yes, condition]: Typed[]): Typed {
    if (!no || !yes || !condition) return this.fail('select takes three arguments')
    const scalar = [no, yes].map((value) => component(value.type)).find((type) => !isAbstract(type))
    const kind = scalar ?? (no.type === 'float' || yes.type === 'float' ? 'f32' : 'i32')
    const a = coerce(no, kind)
    const b = coerce(yes, kind)
    return vector.test(condition.type)
      ? { code: `mix(${a.code}, ${b.code}, ${condition.code})`, type: a.type }
      : { code: `(${condition.code} ? ${b.code} : ${a.code})`, type: a.type }
  }

  private builtin(name: string, list: Typed[]): Typed {
    if (name === 'select') return this.choose(list)
    const scalar = list.map((value) => component(value.type)).find((type) => !isAbstract(type)) ?? 'f32'
    const values = list.map((value) => coerce(value, scalar))
    const [a] = values
    const code = values.map((value) => value.code).join(', ')
    if (!a) return this.fail(`${name} needs arguments`)
    const glsl = renamed[name] ?? name
    if (elementwise.has(name) || (name in renamed && name !== 'atan2'))
      return { code: `${glsl}(${code})`, type: a.type }
    switch (name) {
      case 'atan2':
        return { code: `atan(${code})`, type: a.type }
      case 'saturate':
        return { code: `clamp(${code}, 0.0, 1.0)`, type: a.type }
      case 'dot':
      case 'length':
      case 'distance':
      case 'determinant':
        return { code: `${name}(${code})`, type: component(a.type) }
      case 'transpose':
        return { code: `transpose(${code})`, type: a.type }
      case 'all':
      case 'any':
        return a.type === 'bool' ? a : { code: `${name}(${code})`, type: 'bool' }
      case 'countOneBits':
        this.needs.add('wgslPopcount')
        return { code: `wgslPopcount(${code})`, type: 'u32' }
      case 'firstTrailingBit':
        this.needs.add('wgslCtz')
        return { code: `wgslCtz(${code})`, type: 'u32' }
      case 'unpack4x8unorm':
        this.needs.add('wgslUnpack4x8')
        return { code: `wgslUnpack4x8(${code})`, type: 'vec4f' }
    }
    return this.fail(`Unknown function ${name}`)
  }

  private zero(type: string) {
    const list = arrayType.exec(type)
    if (list || this.scope.structs.has(type)) return ''
    return ` = ${glslType(type)}(${type === 'bool' || /b$/.test(type) ? 'false' : '0'})`
  }

  private variable(): string {
    const keyword = this.word()
    const name = this.word()
    let type = this.take(':') ? this.type() : undefined
    if (!this.take('=')) {
      if (!type) this.fail(`${name} has no type`)
      if (type === 'VertexOutput' || type === 'FragmentOutput') return ''
      return `${declare(type, this.local(name, type))}${this.zero(type)}`
    }
    const value = this.expression()
    type ??= concrete(value.type)
    const converted = coerce(value, component(type))
    if (converted.type !== type) this.fail(`${keyword} ${name} is ${converted.type}, not ${type}`)
    return `${declare(type, this.local(name, type))} = ${converted.code}`
  }

  // An assignment, increment or call, without its semicolon.
  private simple(): string {
    if (this.is('let') || this.is('var') || this.is('const')) return this.variable()
    if (this.take('_')) {
      this.expect('=')
      return this.expression().code
    }
    const target = this.postfix()
    const { text } = this.token
    if (text === '++' || text === '--') {
      this.at++
      return `${target.code}${text}`
    }
    if (!/^([-+*/%&|^]|<<|>>)?=$/.test(text)) return target.code
    this.at++
    const value = this.expression()
    if (text === '%=' && component(target.type) === 'f32')
      return `${target.code} = ${this.binary('%', target, value).code}`
    return `${target.code} ${text} ${coerce(value, component(target.type)).code}`
  }

  private block(): string {
    this.expect('{')
    this.locals.push(new Map())
    const code = this.statements(() => this.is('}'))
    this.locals.pop()
    this.expect('}')
    return `{\n${code}}`
  }

  statements(done: () => boolean): string {
    let code = ''
    while (!done()) {
      if (this.token.kind === 'end') this.fail('Unexpected end')
      code += `${this.statement()}\n`
    }
    return code
  }

  private condition() {
    return this.expression().code
  }

  private statement(): string {
    const { kind, text } = this.token
    if (kind === 'directive') {
      this.at++
      return text
    }
    if (this.take(';')) return ''
    if (text === '{') return this.block()
    if (this.take('if')) {
      let code = `if (${this.condition()}) ${this.block()}`
      if (this.take('else')) code += ` else ${this.is('if') ? this.statement() : this.block()}`
      return code
    }
    if (this.take('while')) return `while (${this.condition()}) ${this.block()}`
    if (this.take('loop')) return `for (;;) ${this.block()}`
    if (this.take('for')) {
      this.expect('(')
      this.locals.push(new Map())
      const start = this.is(';') ? '' : this.simple()
      this.expect(';')
      const test = this.is(';') ? '' : this.condition()
      this.expect(';')
      const step = this.is(')') ? '' : this.simple()
      this.expect(')')
      const code = `for (${start}; ${test}; ${step}) ${this.block()}`
      this.locals.pop()
      return code
    }
    if (this.take('switch')) return this.choice()
    if (text === 'discard' || text === 'break' || text === 'continue') {
      this.at++
      this.expect(';')
      return `${text};`
    }
    if (this.take('return')) {
      if (this.take(';')) return 'return;'
      if (this.entry && this.is('output')) {
        this.at++
        this.expect(';')
        return 'return;'
      }
      const value = coerce(this.expression(), component(this.result))
      this.expect(';')
      return `return ${value.code};`
    }
    const code = this.simple()
    this.expect(';')
    return code ? `${code};` : ''
  }

  private choice(): string {
    const value = this.expression()
    let code = `switch (${value.code}) {\n`
    this.expect('{')
    while (!this.take('}')) {
      if (this.take('default')) code += 'default: '
      else {
        this.expect('case')
        do {
          if (this.is(':') || this.is('{')) break
          code += this.take('default')
            ? 'default: '
            : `case ${coerce(this.expression(), component(value.type)).code}: `
        } while (this.take(','))
      }
      this.take(':')
      code += `${this.block()} break;\n`
    }
    return `${code}}`
  }

  private skipBody() {
    let depth = 0
    do {
      if (this.is('{')) depth++
      else if (this.is('}')) depth--
      else if (this.token.kind === 'end') this.fail('Unclosed function')
      this.at++
    } while (depth)
  }

  private fn(): string {
    this.expect('fn')
    const name = this.word()
    this.forward.clear()
    const parameters: [string, string][] = []
    this.expect('(')
    while (!this.take(')')) {
      const parameter = this.word()
      this.expect(':')
      parameters.push([parameter, this.type()])
      if (!this.is(')')) this.expect(',')
    }
    const result = this.take('->') ? this.type() : 'void'
    const entry = result === 'VertexOutput' || result === 'FragmentOutput'
    if (!entry) this.scope.functions.set(name, { params: parameters.map(([, type]) => type), result })
    if (this.scanning) {
      this.skipBody()
      return ''
    }
    this.locals.push(new Map())
    const list = entry ? [] : parameters.map(([param, type]) => declare(type, this.local(param, type)))
    this.entry = entry
    this.result = entry ? 'void' : result
    const head = entry
      ? 'void main()'
      : `${result === 'void' ? 'void' : glslType(result)} ${this.safe(name)}(${list.join(', ')})`
    const body = this.block()
    this.entry = false
    this.locals.pop()
    this.pending.delete(name)
    return `${this.prototypes(name)}${head} ${body}`
  }

  private prototypes(caller: string) {
    let code = ''
    for (const name of this.forward) {
      const signature = this.scope.functions.get(name)
      if (!signature || name === caller) continue
      const { params, result } = signature
      const guard = `WGSL_DECLARED_${name}`
      const list = params.map((type, i) => declare(type, `p${i}`)).join(', ')
      code += `#ifndef ${guard}\n#define ${guard}\n`
      code += `${result === 'void' ? 'void' : glslType(result)} ${this.safe(name)}(${list});\n#endif\n`
    }
    return code
  }

  private resource(name: string, type: string): string {
    this.scope.values.set(name, type)
    return `uniform highp ${samplerType(type)} ${this.safe(name)};`
  }

  private globalVariable(): string {
    this.expect('var')
    if (this.take('<')) {
      const space = this.word()
      if (space === 'storage') {
        this.expect(',')
        if (this.word() !== 'read') this.fail('WebGL2 cannot write storage')
        this.closeAngle()
        const name = this.word()
        this.expect(':')
        const element = this.type().slice(6, -1)
        this.scope.storage.add(name)
        this.scope.values.set(name, element)
        const kind = component(element) === 'f32' ? '' : component(element) === 'u32' ? 'u' : 'i'
        return `uniform highp ${kind}sampler2D ${name};`
      }
      if (space !== 'private') this.fail(`Unsupported ${space} variable`)
      this.closeAngle()
    }
    const name = this.word()
    this.expect(':')
    const type = this.type()
    if (type === 'sampler' || type === 'sampler_comparison') return ''
    if (type.startsWith('texture_')) return this.resource(name, type)
    this.scope.values.set(name, type)
    // A WGSL vertex shader copies such a variable to the output. GLSL writes the varying itself.
    if (this.scope.stage === 'vertex' && this.scope.varyings.has(name)) return ''
    if (!this.take('=')) return `${declare(type, this.safe(name))}${this.zero(type)};`
    return `${declare(type, this.safe(name))} = ${coerce(this.expression(), component(type)).code};`
  }

  private struct(): string {
    this.expect('struct')
    const name = this.word()
    const members = new Map<string, string>()
    this.expect('{')
    while (!this.take('}')) {
      const member = this.word()
      this.expect(':')
      members.set(member, this.type())
      if (!this.is('}')) this.expect(',')
    }
    this.scope.structs.set(name, members)
    const fields = [...members].map(([member, type]) => `${declare(type, this.safe(member))};`)
    return `struct ${name} { ${fields.join(' ')} };`
  }

  private global_(): string {
    const { kind, text } = this.token
    if (kind === 'directive') {
      this.at++
      return text
    }
    if (this.take(';')) return ''
    if (this.take('@')) {
      this.word()
      return ''
    }
    switch (text) {
      case 'attribute':
      case 'varying':
      case 'uniform': {
        this.at++
        const name = this.word()
        this.expect(':')
        const type = this.type()
        this.take(';')
        this.scope.values.set(name, type)
        if (text === 'varying') this.scope.varyings.add(name)
        const flat = text === 'varying' && /[iu]$|^[iu]32$/.test(type) ? 'flat ' : ''
        return `${flat}${text} ${declare(type, this.safe(name))};`
      }
      case 'var': {
        const code = this.globalVariable()
        this.take(';')
        return code
      }
      case 'const': {
        this.at++
        const name = this.word()
        let type = this.take(':') ? this.type() : undefined
        this.expect('=')
        const value = this.expression()
        this.take(';')
        type ??= concrete(value.type)
        this.scope.values.set(name, type)
        return `const ${declare(type, this.safe(name))} = ${coerce(value, component(type)).code};`
      }
      case 'struct':
        return this.struct()
      case 'fn':
        return this.fn()
    }
    return this.fail(`Unexpected ${text || 'end'}`)
  }

  declarations(): string {
    let code = ''
    while (this.token.kind !== 'end') code += `${this.global_()}\n`
    return code
  }

  body(): string {
    this.locals.push(new Map())
    const code = this.statements(() => this.token.kind === 'end')
    this.locals.pop()
    return code
  }
}

function helperCode(needs: ReadonlySet<Helper>) {
  return [...needs]
    .map((name) => {
      const guard = name.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()
      return `#ifndef ${guard}\n#define ${guard}\n${helpers[name]}\n#endif\n`
    })
    .join('')
}

/** Translate a complete ShaderMaterial or camera effect stage. */
export function translateModule(source: string, stage: Scope['stage'], scope = createScope(stage)) {
  new Translator(source, scope, true).declarations()
  const translator = new Translator(source, scope, false)
  const code = translator.declarations()
  return helperCode(translator.needs) + code
}

const isStatements = (name: string) =>
  /^(endPS|litUserMain(Start|End)[VP]S|transformWorldPositionVS|lightShadowAttenuationPS)$/.test(name)

/**
 * Translate a StandardMaterial's chunk overrides together, since they call each other's
 * functions. Statement chunks see every declaration of their stage.
 */
export function translateChunks(chunks: ReadonlyMap<string, string>) {
  const output = new Map<string, string>()
  for (const [suffix, stage] of [
    ['VS', 'vertex'],
    ['PS', 'fragment'],
  ] as const) {
    const scope = createScope(stage)
    const entries = [...chunks].filter(([name]) => name.endsWith(suffix))
    for (const [name, source] of entries) {
      if (isStatements(name)) continue
      try {
        new Translator(source, scope, true).declarations()
      } catch (error) {
        throw new Error(`${name}: ${error instanceof Error ? error.message : error}`)
      }
    }
    const shared = new Set<Helper>()
    for (const [name, source] of entries) {
      const statements = isStatements(name)
      const translator = new Translator(source, scope, false)
      try {
        const code = statements ? translator.body() : helperCode(translator.needs) + translator.declarations()
        output.set(name, code)
      } catch (error) {
        throw new Error(`${name}: ${error instanceof Error ? error.message : error}`)
      }
      for (const need of translator.needs) shared.add(need)
    }
    if (shared.size) {
      const name = `litUserDeclaration${suffix}`
      output.set(name, helperCode(shared) + (output.get(name) ?? ''))
    }
  }
  return output
}
