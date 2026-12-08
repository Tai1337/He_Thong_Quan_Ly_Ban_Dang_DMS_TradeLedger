import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Local-First default: never auto-fallback to Staging unless explicitly set via PLAYWRIGHT_BASE_URL
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';
const reportRoot = path.resolve(__dirname, '../reports/batch-003/dashboard-catalog');

export default defineConfig({
  testDir: path.resolve(__dirname, './playwright/tests/batch-003/dashboard-catalog'),
  testMatch: /.*\.(api|e2e)\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 75_000,
  expect: {
    timeout: 15_000,
  },
  outputDir: path.join(reportRoot, 'test-results'),
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(reportRoot, 'html'), open: 'never' }],
    ['json', { outputFile: path.join(reportRoot, 'results.json') }],
  ],
  use: {
    baseURL,
    browserName: 'chromium',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    actionTimeout: 20_000,
    navigationTimeout: 45_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'b3-api',
      testMatch: /api\/.*\.api\.spec\.ts$/,
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
    {
      name: 'b3-e2e',
      testMatch: /e2e\/.*\.e2e\.spec\.ts$/,
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
  ],
});

