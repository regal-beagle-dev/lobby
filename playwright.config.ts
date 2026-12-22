import { defineConfig, devices } from '@playwright/test';

// The browser tests run against the built files, served the way `pnpm preview` serves them:
// over https, as the arcade is, with a certificate made on the spot that nothing trusts.
const origin = 'https://localhost:4173';

export default defineConfig({
  testDir: 'tests',
  // The real conduit, which the preview server passes /api/ on to.
  globalSetup: './tests/conduit.ts',
  fullyParallel: true,
  // A test.only left in by mistake fails CI, so it can't quietly skip the rest.
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: origin,
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
  },
  // WebKit stands in for Safari on the iPads and phones.
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'pnpm run preview',
    url: origin,
    ignoreHTTPSErrors: true,
    reuseExistingServer: !process.env.CI,
  },
});
