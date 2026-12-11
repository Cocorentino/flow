import { defineConfig } from '@playwright/test';
const url = process.env.FLOW_TEST_URL || 'http://127.0.0.1:4173';
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: url,
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    env: { FLOW_PORT: new URL(url).port || '4173' },
    url,
    reuseExistingServer: !process.env.CI,
  },
});
