import { defineConfig } from 'vite';

// What only the browser tests need, built into dist/ after the site: the test hooks, at
// /test-hooks.js, and a stand-in game from tests/public/, at /play/test-game/.
// `pnpm build` doesn't run this, and the image is made with `pnpm build`, so none of it ships.
export default defineConfig({
  publicDir: 'tests/public',
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'tests/hooks.ts',
      formats: ['es'],
      fileName: 'test-hooks',
    },
  },
});
