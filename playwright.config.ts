import { defineConfig, devices } from '@playwright/test';

// The tests run against the production build, served like GitHub Pages serves it.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Most of the time goes into watching animations, so a second worker costs little.
  workers: 2,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  // A call takes up to five seconds on the panel, and longer where the browser has to draw without a graphics card.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: 'http://localhost:4322', trace: 'on-first-retry' },
  // Everything runs in Chromium. Firefox and Safari's engine run what could differ there, in CI.
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', grep: /@browsers/, use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', grep: /@browsers/, use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    { name: 'webkit-phone', grep: /@phone/, use: devices['iPhone 15'] },
  ],
  webServer: { command: 'node scripts/serve.mjs 4322', url: 'http://localhost:4322', reuseExistingServer: !process.env.CI },
});
