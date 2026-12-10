import { defineConfig, devices } from '@playwright/test';

const frontendUrl = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';

export default defineConfig({
  testDir: './playwright/tests/batch-012',
  timeout: 60_000,
  expect: {
    timeout: 12_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['json', { outputFile: '../reports/batch-012/shop/results.json' }],
    ['html', { outputFolder: '../reports/batch-012/shop/html-report', open: 'never' }],
  ],
  use: {
    baseURL: frontendUrl,
    channel: 'chrome',
    headless: true,
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'off',
    ignoreHTTPSErrors: true,
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'b12-api',
      testMatch: /.*\/api\/.*\.api\.spec\.ts/,
    },
    {
      name: 'b12-e2e',
      testMatch: /.*\/e2e\/.*\.e2e\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        viewport: { width: 1366, height: 860 },
      },
    },
  ],
});

