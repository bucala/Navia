import { defineConfig } from '@playwright/test';

/**
 * Browser tests against the real Worker (wrangler dev serves dist/ and the
 * API, with a throwaway local D1). Run `npm run build` first.
 */
const PORT = 8799;
const STATE = '.wrangler/e2e';

export default defineConfig({
  testDir: 'e2e',
  timeout: 40_000,
  fullyParallel: true,
  workers: 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    serviceWorkers: 'block',
    locale: 'sk-SK',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npx wrangler d1 migrations apply pantheon-db --local --persist-to ${STATE} && npx wrangler dev --port ${PORT} --persist-to ${STATE}`,
    url: `http://localhost:${PORT}`,
    timeout: 90_000,
    reuseExistingServer: !process.env.CI,
    env: { CI: '1', WRANGLER_SEND_METRICS: 'false' },
  },
});
