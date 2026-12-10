import { defineConfig } from '@playwright/test';
const origin = process.env['E2E_PAGES_URL'] ?? 'http://127.0.0.1:4175';
const base = (process.env['PAGES_BASE_PATH'] ?? '/challengeTecnicoFront').replace(/\/$/, '');
export default defineConfig({
  testDir: './tests/pages',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  outputDir: 'test-pages-results',
  reporter: [['list'], ['html', { outputFolder: 'playwright-pages-report', open: 'never' }]],
  use: {
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    baseURL: origin + base + '/',
  },
  webServer: {
    command: 'node tests/pages/server.mjs',
    url: origin + base + '/',
    reuseExistingServer: false,
  },
});
