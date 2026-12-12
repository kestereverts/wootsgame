import { globSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { type ESTree, parseSync, Visitor } from 'vite'

const simulationFiles = new Set([
  'prototypes/bendy-bus/src/drive.ts',
  'prototypes/bendy-bus/src/physics.ts',
  'prototypes/countryside/src/land.ts',
])

function isSimulation(path: string) {
  return (
    simulationFiles.has(path) ||
    path.startsWith('game/src/simulation/') ||
    /^prototypes\/[^/]+\/src\/simulation\//.test(path)
  )
}

function globalName(node: ESTree.Node): string | undefined {
  if (node.type === 'Identifier') return node.name
  if (node.type !== 'MemberExpression') return
  const object = globalName(node.object)
  const property = node.property
  let name: string
  if (!node.computed && property.type === 'Identifier') name = property.name
  else if (node.computed && property.type === 'Literal' && typeof property.value === 'string')
    name = property.value
  else return
  if (object === 'globalThis' || object === 'window' || object === 'self') return name
  return object && `${object}.${name}`
}

export function checkSource(path: string, source: string) {
  const simulation = isSimulation(path)
  const deterministic = simulation || path === 'prototypes/countryside/src/flight.ts'
  const prototype = path.startsWith('game/') ? 'game' : path.match(/^prototypes\/([^/]+)\//)?.[1]
  const parsed = parseSync(path, source, { preserveParens: false })
  const errors = parsed.errors.map((error) => `${path}: ${error.message}`)

  function report(node: ESTree.Node, message: string) {
    const line = source.slice(0, node.start).split('\n').length
    errors.push(`${path}:${line}: ${message}`)
  }

  function checkAssertion(node: ESTree.TSAsExpression | ESTree.TSTypeAssertion) {
    const inner = node.expression
    if (
      (inner.type === 'TSAsExpression' || inner.type === 'TSTypeAssertion') &&
      inner.typeAnnotation.type === 'TSUnknownKeyword'
    ) {
      report(node, 'Narrow the value instead of casting through unknown.')
    }
  }

  function checkDate(node: ESTree.CallExpression | ESTree.NewExpression) {
    if (!deterministic || globalName(node.callee) !== 'Date') return
    if (node.type === 'CallExpression' || node.arguments.length === 0) {
      report(node, 'Use simulation ticks for time.')
    }
  }

  function checkImport(source: ESTree.StringLiteral | null) {
    if (!source || !prototype) return
    const target = posix.join(posix.dirname(path), source.value)
    if (simulation && (!source.value.startsWith('.') || !isSimulation(target))) {
      report(source, 'Simulation code may only import other simulation modules.')
    }
    if (!source.value.startsWith('.')) return
    if (prototype === 'game') {
      if (!target.startsWith('game/') && !target.startsWith('prototypes/atmosphere/'))
        report(source, 'The main game may only share atmosphere with prototypes.')
      return
    }
    const owner = target.split('/')[1]
    if (!target.startsWith('prototypes/') || (owner !== prototype && owner !== 'atmosphere')) {
      report(
        source,
        'Keep prototypes independent. Only shared atmosphere code may be imported across projects.',
      )
    }
  }

  let hotEnd = 0
  function markHot(node: ESTree.Node) {
    hotEnd = Math.max(hotEnd, node.end)
  }

  function checkTemporary(node: ESTree.Node) {
    if (simulation && node.start < hotEnd) report(node, 'Reuse temporary storage in the simulation tick.')
  }

  new Visitor({
    ObjectExpression: checkTemporary,
    ArrayExpression: checkTemporary,
    ArrowFunctionExpression: checkTemporary,
    ImportDeclaration: (node) => checkImport(node.source),
    ExportNamedDeclaration: (node) => checkImport(node.source),
    ExportAllDeclaration: (node) => checkImport(node.source),
    ImportExpression(node) {
      if (node.source.type === 'Literal' && typeof node.source.value === 'string') checkImport(node.source)
      else if (simulation) report(node, 'Use static imports in simulation code.')
    },
    FunctionDeclaration(node) {
      if (prototype && ['step', 'advance', 'update'].includes(node.id?.name ?? '')) markHot(node)
    },
    TSAnyKeyword(node) {
      report(node, 'Use a concrete type or narrow unknown instead of any.')
    },
    TSAsExpression: checkAssertion,
    TSTypeAssertion: checkAssertion,
    MemberExpression(node) {
      if (!deterministic) return
      const name = globalName(node)
      if (name === 'Math.random' || name === 'crypto.getRandomValues' || name === 'crypto.randomUUID') {
        report(node, 'Use a seeded random stream in the simulation.')
      }
      if (name === 'Date.now' || name === 'performance.now') report(node, 'Use simulation ticks for time.')
    },
    CallExpression(node) {
      checkDate(node)
      const [event, listener] = node.arguments
      if (
        prototype &&
        event?.type === 'Literal' &&
        (event.value === 'update' || event.value === 'frameend') &&
        listener &&
        globalName(node.callee) === 'app.on'
      )
        markHot(listener)
    },
    NewExpression(node) {
      checkDate(node)
      if (node.start < hotEnd)
        report(node, 'Move construction out of the tick or frame loop and reuse the instance.')
    },
  }).visit(parsed.program)
  return errors
}

export function checkPackage(path: string, manifest: unknown) {
  if (!manifest || typeof manifest !== 'object') return [`${path}: Invalid package manifest.`]
  const dependencies = [
    ...('dependencies' in manifest ? Object.keys(manifest.dependencies ?? {}) : []),
    ...('devDependencies' in manifest ? Object.keys(manifest.devDependencies ?? {}) : []),
    ...('optionalDependencies' in manifest ? Object.keys(manifest.optionalDependencies ?? {}) : []),
  ]
  const scripts: unknown[] = 'scripts' in manifest ? Object.values(manifest.scripts ?? {}) : []
  if (
    dependencies.some((name) => name.startsWith('@stryker-mutator/') || name === 'stryker') ||
    scripts.some((command) => typeof command === 'string' && /\bstryker(?:-mutator)?\b/.test(command))
  ) {
    return [`${path}: Mutation testing is prohibited. Remove Stryker.`]
  }
  return []
}

if (import.meta.main) {
  const files = globSync('**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', {
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
  })
  const errors = files.flatMap((path) => checkSource(path, readFileSync(path, 'utf8')))
  for (const path of ['package.json', 'game/package.json', ...globSync('prototypes/*/package.json')]) {
    errors.push(...checkPackage(path, JSON.parse(readFileSync(path, 'utf8'))))
  }
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exitCode = 1
  }
}
