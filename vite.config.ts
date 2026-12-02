import { defineConfig } from 'vite'
export default defineConfig({
  root: 'apps/web',
  build: { rollupOptions: { output: { manualChunks: { react: ['react','react-dom/client'] } } } },
  server: { proxy: { '/v1': 'http://127.0.0.1:8787' } },
})
