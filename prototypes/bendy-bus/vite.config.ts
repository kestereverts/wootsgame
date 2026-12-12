import { defineConfig } from 'vite'

export default defineConfig({
  resolve: { dedupe: ['playcanvas'] },
  server: { fs: { allow: ['.', '../atmosphere'] } },
})
