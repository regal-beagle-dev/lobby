import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The lobby: index.html and everything it loads, built into dist/.
// jamma is built after it, into the same folder, by vite.jamma.config.ts.
export default defineConfig({
  // Relative links, so the built pages don't care what address they are served from.
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  // In the arcade a gateway sends /api/ to conduit. Here the dev and preview servers do,
  // to the conduit that tests/compose.yaml runs, so the pages and the API share one origin.
  // conduit refuses a write from any other, and tests/compose.yaml tells it that origin is
  // http://localhost:4173. So `pnpm dev` and `pnpm preview` both use that port, one at a time.
  server: {
    port: 4173,
    strictPort: true,
    proxy: {
      // The Host header goes through as the browser sent it, because conduit checks it.
      '/api': { target: 'http://127.0.0.1:4174', changeOrigin: false },
      // conduit's admin page and its style sheets, which the arcade's gateway also sends on.
      '/admin': { target: 'http://127.0.0.1:4174', changeOrigin: false },
      '/static': { target: 'http://127.0.0.1:4174', changeOrigin: false },
    },
  },
  // `pnpm preview` serves dist/ as the image would. The browser tests use it.
  preview: {
    port: 4173,
    strictPort: true,
  },
});
