import { expect, test } from 'bun:test'
import { checkPackage, checkSource } from './conventions.ts'

test('rejects unsafe type syntax throughout the repository', () => {
  for (const path of [
    'prototypes/bendy-bus/src/main.ts',
    'tests/example.ts',
    'prototypes/atmosphere/example.ts',
  ]) {
    expect(checkSource(path, 'type Items = Array<any>')).toHaveLength(1)
    expect(checkSource(path, 'const x = value as unknown as Foo')).toHaveLength(1)
    expect(checkSource(path, 'const x = (value as /* gap */ (unknown)) as\n Foo')).toHaveLength(1)
    expect(checkSource(path, 'const x = <Foo><unknown>value')).toHaveLength(1)
    expect(checkSource(path, "const text: unknown = 'any as unknown as Foo'")).toEqual([])
  }
})

test('keeps ambient randomness and clocks out of simulation code', () => {
  const code =
    "Math.random(); crypto['getRandomValues'](bytes); crypto.randomUUID(); Date.now(); performance.now(); new Date()"
  for (const path of [
    'game/src/simulation/run.ts',
    'prototypes/example/src/simulation/run.ts',
    'prototypes/bendy-bus/src/physics.ts',
    'prototypes/countryside/src/land.ts',
  ]) {
    expect(checkSource(path, code)).toHaveLength(6)
    expect(checkSource(path, 'Date(); globalThis.Math.random(); window.performance.now()')).toHaveLength(3)
    expect(checkSource(path, 'Math.imul(state, 1664525); new Date(0); someObject.Math.random()')).toEqual([])
  }
  expect(checkSource('prototypes/bendy-bus/src/audio.ts', code)).toEqual([])
})

test('rejects mutation testing dependencies and commands', () => {
  expect(checkPackage('package.json', { devDependencies: { '@stryker-mutator/core': '*' } })).toHaveLength(1)
  expect(checkPackage('package.json', { scripts: { test: 'bunx stryker run' } })).toHaveLength(1)
  expect(checkPackage('package.json', { scripts: { test: 'bun test' } })).toEqual([])
})

test('simulation stays independent of presentation and other prototypes', () => {
  const path = 'prototypes/bendy-bus/src/drive.ts'
  expect(checkSource(path, "import { advance } from './physics.ts'")).toEqual([])
  expect(checkSource(path, "import { Entity } from 'playcanvas'")).toHaveLength(1)
  expect(checkSource('prototypes/example/src/simulation/run.ts', "import 'playcanvas'")).toHaveLength(1)
  expect(checkSource(path, "export * from './audio.ts'")).toHaveLength(1)
  expect(checkSource(path, "import('../../countryside/src/land.ts')")).toHaveLength(1)
  expect(checkSource('prototypes/bendy-bus/src/main.ts', "import '../../atmosphere/index.ts'")).toEqual([])
})

test('construction belongs outside tick and frame callbacks', () => {
  const simulation = 'prototypes/bendy-bus/src/drive.ts'
  expect(checkSource(simulation, 'function step() { const f = () => [1]; return { f } }')).toHaveLength(3)
  expect(checkSource(simulation, 'function start() { return { items: [] } }')).toEqual([])
  const path = 'prototypes/bendy-bus/src/main.ts'
  expect(checkSource(path, "app.on('update', () => new Vec3())")).toHaveLength(1)
  expect(checkSource(path, 'function step() { return new Map() }')).toHaveLength(1)
  expect(checkSource(path, "const v = new Vec3(); app.on('update', () => v.set(0,0,0))")).toEqual([])
})

test('main game can use shared atmosphere but cannot import a prototype or UI into gameplay', () => {
  const path = 'game/src/world/sky.ts'
  expect(checkSource(path, "import '../../../prototypes/atmosphere/sky.ts'")).toEqual([])
  expect(checkSource(path, "import '../../../prototypes/countryside/src/land.ts'")).toHaveLength(1)
  expect(checkSource('game/src/simulation/run.ts', "import '../world/sky.ts'")).toHaveLength(1)
  expect(checkSource('game/src/simulation/run.ts', "import './seed.ts'")).toEqual([])
})
