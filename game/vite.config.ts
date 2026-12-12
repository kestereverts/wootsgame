import { defineConfig } from 'vite'

export default defineConfig({
  resolve: { dedupe: ['playcanvas'] },
  server: { port: 5174, strictPort: true, fs: { allow: ['.', '../prototypes/atmosphere'] } },
})
