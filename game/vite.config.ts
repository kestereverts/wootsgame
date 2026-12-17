import { defineConfig, parseSync, Visitor } from 'vite'
import { compactLocals } from './compact-wgsl.ts'

const shared = defineConfig({
  plugins: [
    {
      name: 'compact-night-wgsl',
      apply: 'build',
      enforce: 'pre',
      transform(code, id) {
        if (!id.includes('/src/bangkok/') || !id.endsWith('.ts') || !code.includes('fn ')) return
        // PlayCanvas compares uniform declarations across stages as text.
        // Keep colon spacing identical to declarations in unmodified chunks.
        const parts: { start: number; end: number; text: string }[] = []
        new Visitor({
          TemplateLiteral(node) {
            if (!node.quasis.some((q) => /\bfn \w+\(/.test(q.value.raw))) return
            const compact = compactLocals(node.quasis.map((q) => q.value.raw).join('\0')).split('\0')
            for (const [i, q] of node.quasis.entries()) {
              const text = (compact[i] ?? q.value.raw)
                .replace(/^[ \t]+/gm, '')
                .replace(/ *([,;=()*{}+<>|&]) */g, '$1')
                .replace(/(?<=[\s(,=+*/<>-])0\.(?=\d)/g, '.')
              if (text !== q.value.raw)
                parts.push({ start: q.start + 1, end: q.end - (q.tail ? 1 : 2), text })
            }
          },
        }).visit(parseSync(id, code).program)
        for (const p of parts.sort((a, b) => b.start - a.start))
          code = code.slice(0, p.start) + p.text + code.slice(p.end)
        return { code, map: null }
      },
    },
  ],
  server: { port: 5174, strictPort: true, fs: { allow: ['.', '../prototypes/atmosphere'] } },
})

export default defineConfig(({ command, mode }) => ({
  ...shared,
  resolve: {
    dedupe: ['playcanvas'],
    // Play with release engine code while retaining hot reload and the in-game frame report.
    ...(command === 'serve' && mode === 'play' ? { conditions: ['module', 'browser', 'production'] } : {}),
  },
}))
