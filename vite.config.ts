import { defineConfig } from 'vite'

export default defineConfig({
  // Line 10 runs independently on 5173.
  server: { port: 5174, watch: { ignored: ['**/prototypes/**'] } },
  optimizeDeps: { entries: ['index.html'] },
})
