import { defineConfig } from '@playwright/test';

const frontendBaseUrl = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';

export default defineConfig({
  testDir: './playwright/tests/batch-006/purchase',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ['list'],
    ['json', { outputFile: '../reports/batch-006/purchase/results.json' }],
  ],
  use: {
    baseURL: frontendBaseUrl,
    channel: 'chrome',
    headless: true,
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'off',
    viewport: { width: 1440, height: 900 },
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'b6-api',
      testMatch: /api\/.*\.api\.spec\.ts/,
    },
    {
      name: 'b6-e2e',
      testMatch: /e2e\/.*\.e2e\.spec\.ts/,
    },
  ],
});

