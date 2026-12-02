import { defineConfig } from 'vite'
export default defineConfig({
  root: 'apps/admin',
  server: { port: 5174, proxy: { '/v1': 'http://127.0.0.1:8787' } },
})
