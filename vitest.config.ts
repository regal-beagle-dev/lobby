import { defineConfig } from 'vitest/config';

// Unit tests sit beside the code they test, as *.test.ts.
// The browser tests in tests/ are *.spec.ts, and Playwright runs those.
export default defineConfig({
  test: {
    include: ['jamma/**/*.test.ts', 'lobby/**/*.test.{ts,tsx}'],
  },
});
