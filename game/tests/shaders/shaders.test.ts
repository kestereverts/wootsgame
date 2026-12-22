import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Corpus, corpusSchema, loadCorpus, stageEntryPoints, writeCorpus } from './corpus.ts'
import {
  bindingProblem,
  checkDxil,
  checkSpirv,
  descriptorProblems,
  interStageProblems,
  parseTintBindings,
  requiredFeatures,
  spirvCapabilityNames,
  workgroupProblems,
} from './gates.ts'
import { libraryModule, referenceCoverage, resolveGuards } from './library.ts'
import { lintSource, lintTree } from './lint.ts'

describe('shader lint', () => {
  test('the game source follows the authoring rules', () => {
    expect(lintTree(join(import.meta.dirname, '../../src'))).toEqual([])
  })

  test('detects the original Bangkok spray selection (cc8fb60^)', () => {
    const findings = lintSource(
      'spray.ts',
      'let radius = select(select(0.236, 0.323, car), (select(0.318, 0.302, front)), player);',
    )
    expect(findings.map((f) => f.rule)).toEqual(['fp64-literal-select'])
  })

  test('detects the original selection split across lines, with whitespace before (', () => {
    const findings = lintSource(
      'spray.ts',
      'let a = 1.0;\nlet radius = select (\n  select\n(0.236, 0.323, car),\n  (select /* tyre */ (0.318,\n    0.302, front)),\n  player,\n);',
    )
    expect(findings.map((f) => [f.rule, f.line, f.text])).toEqual([
      ['fp64-literal-select', 2, 'let radius = select ('],
    ])
    expect(lintSource('sum.ts', 'let e = select(1.0, 0.5, car)\n  + select(2.0, 3.0, front);')[0]?.line).toBe(
      1,
    )
  })

  test('detects the light volume loop that Direct3D miscompiled', () => {
    const findings = lintSource('clusters.ts', '  for (var k = 0u; k < 2u && image != 1u; k++) {')
    expect(findings.map((f) => f.rule)).toEqual(['compound-loop'])
    expect(lintSource('clusters.ts', 'for (var k = 0u; k < 2u; k++) {}')).toEqual([])
  })

  test('ignores selects inside comments', () => {
    const text =
      '// let r = select(select(0.2, 0.3, a), select(0.1, 0.4, b), c);\n/* select(1.0, 2.0, a) +\n select(3.0, 4.0, b) */ let ok = 1.0;'
    expect(lintSource('comments.ts', text)).toEqual([])
  })

  test('accepts the forms DXC folds to f32', () => {
    for (const line of [
      'let a = select(select(0.236, 0.323, car), 0.302, player);',
      'let b = 2.0 * select(0.59, 0.81, car);',
      'let c = select(9.56, (select(11.47, 2.33, front)), car);',
      'let d = select(vec2f(0.236, 0.053), vec2f(0.323, 0.102), car);',
    ])
      expect(lintSource('ok.ts', line)).toEqual([])
    expect(lintSource('sum.ts', 'let e = select(1.0, 0.5, car) + select(2.0, 3.0, front);')).toHaveLength(1)
  })

  test('detects raw vertex colour arithmetic, as in the Gutland wildflowers', () => {
    const before = 'color += vec3f(0.39) * sunlight * pow(sunward, 6.0) * vVertexColor.r;'
    const after = 'color += vec3f(0.39) * sunlight * pow(sunward, 6.0) * painted(vVertexColor.r);'
    expect(lintSource('light.ts', before).map((f) => f.rule)).toEqual(['painted-interpolant'])
    expect(lintSource('light.ts', after)).toEqual([])
    expect(
      lintSource('codes.ts', 'if (vVertexColor.a < 0.99) { let k = step(0.16, vVertexColor.a); }'),
    ).toEqual([])
  })

  test('detects sqrt of a raw varying, as on the Bangkok bike', () => {
    const findings = lintSource('ducatij.ts', 'varying paint: vec4f;\nlet v = 0.085 + 0.915 * sqrt(paint.a);')
    expect(findings.map((f) => f.rule)).toEqual(['unguarded-varying'])
  })

  test('detects direct column indexing of mat3x3f uniforms, as in Bangkok lamps on iOS 26', () => {
    const before = 'output.uv.w = dot(view, uniform.matrix_view3[1]);'
    const after = 'output.uv.w = dot(view, uniform.matrix_view3 * vec3f(0.0, 1.0, 0.0));'
    expect(lintSource('lamps.ts', before).map((f) => f.rule)).toEqual(['uniform-mat3-index'])
    expect(lintSource('lamps.ts', after)).toEqual([])
    expect(
      lintSource('custom.ts', 'uniform basis: mat3x3f;\nlet up = uniform.basis[1];').map((f) => f.rule),
    ).toEqual(['uniform-mat3-index'])
  })
})

describe('gate parsers', () => {
  test('reads DXIL feature requirements', () => {
    const disassembly = `;
; Note: shader requires additional functionality:
;       Double-precision floating point
;
  %9 = select i1 %5, double 3.020000e-01, double 3.180000e-01`
    expect(checkDxil(disassembly, false).map((f) => f.gate)).toEqual(['fp64'])
    expect(
      checkDxil(
        '; Note: shader requires additional functionality:\n;       Wave level operations\n;\n',
        false,
      ),
    ).toHaveLength(1)
    expect(checkDxil(';\n%1 = fadd fast float %0, 1.0', false)).toEqual([])
  })

  test('reads SPIR-V capabilities', () => {
    const words = new Uint32Array([0x07230203, 0x10300, 0, 8, 0, (2 << 16) | 17, 1, (2 << 16) | 17, 10])
    const binary = new Uint8Array(words.buffer)
    expect(spirvCapabilityNames(binary)).toEqual(['Capability1', 'Float64'])
    expect(checkSpirv(binary, true).map((f) => f.gate)).toEqual(['fp64'])
  })

  test('parses tint reflection and checks bindings against layouts', () => {
    const bindings = parseTintBindings(`Entry Point = fragmentMain
\t[0][1]:
\t\t resource_type = SampledTexture
\t\t dim = 2d
\t\t sampled_kind = UInt
\t\t sampler_type = filtering
\t\t image_format = None
`)
    const [binding] = bindings.get('fragmentMain') ?? []
    expect(binding?.type).toBe('SampledTexture')
    if (!binding) return
    expect(
      bindingProblem(binding, { binding: 1, visibility: 2, texture: { sampleType: 'uint' } }, 'fragment'),
    ).toBe('')
    expect(bindingProblem(binding, { binding: 1, visibility: 2, texture: {} }, 'fragment')).toContain('float')
    expect(
      bindingProblem(binding, { binding: 1, visibility: 1, texture: { sampleType: 'uint' } }, 'fragment'),
    ).toContain('not visible')
    expect(bindingProblem(binding, undefined, 'fragment')).toContain('missing')
  })

  test('counts inter-stage variables through attribute parentheses', () => {
    const code = `struct Out { @builtin(position) p: vec4f, @location(0) a: vec4f, @location(16) b: vec4f }
@vertex fn vertexMain(@location(0) p: vec4f) -> Out { var o: Out; return o; }`
    expect(interStageProblems(code, 'vertexMain', 'vertex')[0]).toContain('maxInterStageShaderVariables')
    expect(interStageProblems(code, 'missing', 'vertex')[0]).toContain('not found')
  })

  test('checks descriptors, workgroups and features', () => {
    const targets = Array.from({ length: 3 }, () => ({ format: 'rgba32float' }))
    expect(descriptorProblems({ fragment: { targets } }, {})[0]).toContain('48 color bytes')
    expect(descriptorProblems({ fragment: { targets: [{ format: 'mystery' }] } }, {})[0]).toContain(
      'unreviewed',
    )
    expect(workgroupProblems('@compute @workgroup_size(16, 16, 2) fn main() {}', 'main')[0]).toContain('512')
    expect(workgroupProblems('@compute @workgroup_size(size) fn main() {}', 'main')[0]).toContain(
      'non-literal',
    )
    expect(requiredFeatures('enable f16;\nenable subgroups;')).toEqual(['shader-f16', 'subgroups'])
    expect(stageEntryPoints('@vertex fn v() {}\n@fragment\nfn f() {}')).toEqual({
      vertex: ['v'],
      fragment: ['f'],
      compute: [],
    })
  })
})

describe('corpus output', () => {
  const corpus = (): Corpus => ({
    schema: corpusSchema,
    profile: 'test',
    captured: '',
    build: { commit: 'abc', dirty: false },
    browser: 'test',
    device: { features: ['core-features-and-limits'], limits: {}, adapter: {}, wgslLanguageFeatures: [] },
    modules: {
      '0123456789abcdef': {
        file: 'modules/0123456789abcdef.wgsl',
        bytes: 9,
        names: ['test'],
        phases: ['p'],
        entryPoints: { vertex: [], fragment: [], compute: ['main'] },
        code: '@compute @workgroup_size(1) fn main() {}',
      },
    },
    bindGroupLayouts: {},
    pipelines: [],
  })

  test('refuses a foreign non-empty directory', () => {
    const dir = mkdtempSync(join(tmpdir(), 'corpus-'))
    writeFileSync(join(dir, 'keep.txt'), 'mine')
    expect(() => writeCorpus(dir, corpus())).toThrow('Refusing')
    expect(readFileSync(join(dir, 'keep.txt'), 'utf8')).toBe('mine')
  })

  test('replaces only its own files and round-trips', () => {
    const dir = mkdtempSync(join(tmpdir(), 'corpus-'))
    writeCorpus(dir, corpus())
    writeFileSync(join(dir, 'notes.txt'), 'unrelated')
    mkdirSync(join(dir, 'modules', 'nested'))
    writeFileSync(join(dir, 'modules', 'nested', 'keep.wgsl'), 'unrelated')
    const next = corpus()
    next.modules = {}
    writeCorpus(dir, next)
    expect(existsSync(join(dir, 'modules/0123456789abcdef.wgsl'))).toBe(false)
    expect(readFileSync(join(dir, 'notes.txt'), 'utf8')).toBe('unrelated')
    expect(readFileSync(join(dir, 'modules', 'nested', 'keep.wgsl'), 'utf8')).toBe('unrelated')
    writeCorpus(dir, corpus())
    expect(Object.keys(loadCorpus(dir).modules)).toEqual(['0123456789abcdef'])
  })
})

describe('shared library sources', () => {
  test('guards keep a repeated module single', () => {
    const code = libraryModule()
    expect(code.match(/fn lineCoverage\(/g)).toHaveLength(1)
    expect(code).not.toContain('#')
    expect(resolveGuards('#ifndef A\n#define A\nx\n#endif\n#ifndef A\ny\n#endif')).toBe('x')
  })

  test('the reference filter conserves mean density', () => {
    let sum = 0
    for (let i = 0; i < 400; i++) sum += referenceCoverage(i / 400, 0.1, 0.37, 1024)
    expect(Math.abs(sum / 400 - 0.1)).toBeLessThan(2e-3)
  })
})

describe('TypeGPU pilot', () => {
  test('the committed water normal WGSL matches its TypeGPU source', () => {
    const game = join(import.meta.dirname, '../..')
    const run = spawnSync(process.execPath, ['--preload', './gpu/preload.ts', 'gpu/generate.ts', '--check'], {
      cwd: game,
      encoding: 'utf8',
    })
    expect(`${run.stdout}${run.stderr}`).toContain('Generated WGSL is current')
    expect(run.status).toBe(0)
  })
})

describe('PlayCanvas extension points', () => {
  const game = join(import.meta.dirname, '../..')

  test('the game never reads or rewrites engine chunk source at runtime', () => {
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) walk(path)
        else if (entry.name.endsWith('.ts')) {
          const text = readFileSync(path, 'utf8')
          if (/ShaderChunks\.get\(|\.set\(\s*'(?:transformVS|lightFunctionLightPS)'/.test(text))
            offenders.push(path)
        }
      }
    }
    walk(join(game, 'src'))
    expect(offenders).toEqual([])
  })

  test('every installed engine build has both hooks with empty defaults', () => {
    for (const build of ['playcanvas', 'playcanvas.dbg', 'playcanvas.prf']) {
      const wgsl = join(game, 'node_modules/playcanvas/build', build, 'src/scene/shader-lib/wgsl')
      const transform = readFileSync(join(wgsl, 'chunks/common/vert/transform.js'), 'utf8')
      const light = readFileSync(join(wgsl, 'chunks/lit/frag/lighting/lightFunctionLight.js'), 'utf8')
      const chunks = readFileSync(join(wgsl, 'collections/shader-chunks-wgsl.js'), 'utf8')
      expect(transform).toMatch(/#include "transformWorldPositionVS"\s+return posW;\s*\}/)
      expect(light).toMatch(
        /var shadowAttenuation: f32 = shadow;\s+#include "lightShadowAttenuationPS"\s+dAtten = dAtten \* shadowAttenuation;/,
      )
      expect(chunks).toContain('transformWorldPositionVS: ""')
      expect(chunks).toContain('lightShadowAttenuationPS: ""')
    }
  })
})

describe('Gutland wind', () => {
  test('one dawn wave feeds verge, grass and wheat', async () => {
    const generated = await import('../../src/world/sway.generated.ts')
    for (const code of [generated.vergeSwayWGSL, generated.grassSwayWGSL, generated.wheatWindWGSL]) {
      expect(code.match(/^fn dawnWave\(/gm)).toHaveLength(1)
      expect(code.match(/\bdawnWave\(/g)?.length).toBeGreaterThan(1)
    }
    const game = join(import.meta.dirname, '../..')
    for (const file of ['gpu/sway.ts', 'src/world/grass.ts', 'src/world/wheat.ts', 'src/world/light.ts'])
      expect(readFileSync(join(game, file), 'utf8')).not.toContain('0.73, 0.429')
  })
})
