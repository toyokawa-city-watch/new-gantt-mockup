import { defineConfig } from '@playwright/test';

const url = 'http://127.0.0.1:4179';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 25_000,
  expect: { timeout: 5_000 },
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: url,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'node scripts/serve.mjs --port 4179',
    url,
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
