import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The SPA is served same-origin by the API's ServeStaticModule out of `public/`,
// so build straight into ../public. In dev, proxy the API + SSE to :3000 (no CORS,
// EventSource streams through). `emptyOutDir:false` keeps public/ledger-demo.html.
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    outDir: '../public',
    emptyOutDir: false,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/health': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
});
