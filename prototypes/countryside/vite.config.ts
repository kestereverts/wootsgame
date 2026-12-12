import { defineConfig } from 'vite'

export default defineConfig({
  resolve: { dedupe: ['playcanvas'] },
  server: { port: 5175, strictPort: true, fs: { allow: ['.', '../atmosphere'] } },
})
