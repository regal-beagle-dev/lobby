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
  // `npm run preview` serves dist/ as the image would. The browser tests use it.
  preview: {
    port: 4173,
    strictPort: true,
  },
});
