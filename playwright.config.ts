import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: {
    baseURL: process.env.TEST_URL ?? 'http://localhost:4332',
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: process.env.TEST_URL ? undefined : {
    command: 'npm run dev -- --port 4332 --ignore-lock',
    url: 'http://localhost:4332',
    reuseExistingServer: false,
  },
});
