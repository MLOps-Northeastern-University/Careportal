import { defineConfig, devices } from '@playwright/test';

const PORT = 5199;

/**
 * End-to-end tests (e2e/): the real portal in a real browser, against the fake API
 * with its demo accounts and synthetic patients. `npm run test:e2e`.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Dates in the fake data and on screen line up wherever the tests run.
    timezoneId: 'UTC',
    locale: 'en-US',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: { VITE_USE_FAKE_API: 'true' },
    timeout: 120_000,
  },
});
