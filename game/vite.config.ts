import { defineConfig, type PreviewServer, parseSync, Visitor, type ViteDevServer } from 'vite'
import { compactTemplate } from './compact-wgsl.ts'

async function runs(server: PreviewServer | ViteDevServer) {
  const { runService } = await import('./server/api.ts')
  const service = runService()
  server.middlewares.use((req, res, next) => {
    if (req.url?.startsWith('/api/')) service.request(req, res)
    else next()
  })
  server.httpServer?.once('close', service.close)
}

const shared = defineConfig({
  plugins: [
    { name: 'woot-runs', configureServer: runs, configurePreviewServer: runs },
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
            const compact = compactTemplate(node.quasis.map((q) => q.value.raw))
            for (const [i, q] of node.quasis.entries()) {
              const text = compact[i] ?? q.value.raw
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
