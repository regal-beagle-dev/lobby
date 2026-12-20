import { defineConfig, devices } from '@playwright/test';

// The browser tests run against the built files, served the way `npm run preview` serves them.
const origin = 'http://localhost:4173';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  // A test.only left in by mistake fails CI, so it can't quietly skip the rest.
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: origin,
    trace: 'retain-on-failure',
  },
  // WebKit stands in for Safari on the iPads and phones.
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'npm run preview',
    url: origin,
    reuseExistingServer: !process.env.CI,
  },
});
