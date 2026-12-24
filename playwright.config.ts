import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    headless: true,
  },
  webServer: {
    command: 'node dist/server/index.js',
    port: 4173,
    env: {
      PORT: '4173',
    },
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
