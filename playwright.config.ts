import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
import { angularURL, promiseURL } from './tests/e2e/demo-urls';
const mockURL = process.env['E2E_MOCK_URL'] ?? 'http://127.0.0.1:3001';
const httpsURL = process.env['E2E_HTTPS_URL'] ?? 'https://localhost:3443';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { browserName: 'chromium', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: [
    {
      command: 'pnpm --filter @demo/mock-server start:https',
      url: httpsURL + '/health',
      // Excepción exclusiva del healthcheck contra el certificado local de pruebas.
      ignoreHTTPSErrors: true,
      env: { HTTPS_PORT: new URL(httpsURL).port, DEMO_PROMISE_ORIGIN: promiseURL },
      reuseExistingServer: false,
    },
    {
      command: `pnpm --filter @demo/movements-angular exec vite preview --outDir "$SDK_PREVIEW_DIR" --host 127.0.0.1 --port ${Number(new URL(promiseURL).port)} --strictPort`,
      url: promiseURL,
      env: {
        SDK_PREVIEW_DIR:
          process.env['E2E_PROMISE_DIR'] ??
          resolve('apps/movements-angular/dist/movements/browser'),
      },
      reuseExistingServer: false,
    },
    {
      command: 'pnpm --filter @demo/mock-server start',
      url: mockURL + '/health',
      env: {
        PORT: new URL(mockURL).port,
        DEMO_ANGULAR_ORIGIN: angularURL,
      },
      reuseExistingServer: false,
    },
    {
      command: `pnpm --filter @demo/accounts-angular exec vite preview --outDir "$SDK_PREVIEW_DIR" --host 127.0.0.1 --port ${Number(new URL(angularURL).port)} --strictPort`,
      url: angularURL,
      env: {
        SDK_PREVIEW_DIR:
          process.env['E2E_ANGULAR_DIR'] ?? resolve('apps/accounts-angular/dist/accounts/browser'),
      },
      reuseExistingServer: false,
    },
  ],
});
