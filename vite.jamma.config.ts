import { defineConfig } from 'vite';

// jamma is built by itself, into the lobby's dist/, as one ES module with a fixed name.
// Every game imports it from /jamma.js, so it can't be split up or carry a hash in its name.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    // The lobby's build is already in there.
    emptyOutDir: false,
    lib: {
      entry: 'jamma/index.ts',
      formats: ['es'],
      fileName: 'jamma',
    },
    rolldownOptions: {
      output: { codeSplitting: false },
    },
  },
});
