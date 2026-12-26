import { readFileSync } from 'node:fs';
import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// The contract: the lobby keeps the list of items an avatar can wear, at /avatar/items.json.
// It is the very file jamma reads its list from, so the two can't disagree.
const avatarItems = (): Plugin => ({
  name: 'avatar-items',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'avatar/items.json',
      source: readFileSync(new URL('./jamma/avatar/items.json', import.meta.url)),
    });
  },
});

// The lobby: index.html and everything it loads, built into dist/.
// jamma is built after it, into the same folder, by vite.jamma.config.ts.
export default defineConfig({
  // The lobby is served from the top of the arcade's address, and its links say so. A page
  // such as /players/<player> is one level down, where a relative link to the lobby's own
  // script would point at /players/assets/ and find nothing.
  base: '/',
  // conduit marks its cookies Secure, as it should, and the arcade is served over https. So
  // the dev and preview servers are too, with a certificate made here that no browser
  // trusts: over plain http, Safari on anything but a Mac throws those cookies away.
  plugins: [react(), basicSsl(), avatarItems()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  // In the arcade a gateway sends /api/ to conduit. Here the dev and preview servers do,
  // to the conduit that tests/compose.yaml runs, so the pages and the API share one origin.
  // conduit refuses a write from any other, and tests/compose.yaml tells it that origin is
  // https://localhost:4173. So `pnpm dev` and `pnpm preview` both use that port, one at a time.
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
