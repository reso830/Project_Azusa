import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  // The failure-scene tests compile routes on demand.
  expect: {
    timeout: 20_000,
  },
  use: {
    baseURL: 'http://127.0.0.1:3100',
    timezoneId: 'Asia/Manila',
    locale: 'en-US',
  },
  projects: [
    {
      name: 'visual',
      testMatch: 'visual/**/*.spec.ts',
      // Both projects mutate the shared browser fixture.
      workers: 1,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'e2e',
      testMatch: 'e2e/**/*.spec.ts',
      // The restore test fingerprints the database shared by these specs.
      workers: 1,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      // Build once per suite. No route recompilation or hot reload during the run.
      command:
        'node --import tsx scripts/test/start-playwright-server.ts && npm run build && node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100',
      url: 'http://127.0.0.1:3100/api/health',
      timeout: 300000,
      reuseExistingServer: false,
      env: {
        PORT: '3100',
        AZUSA_NEXT_DIST_DIR: '.next-playwright',
        AZUSA_DB_DIR: '.azusa/test-playwright/db',
        AZUSA_BACKUP_DIR: '.azusa/test-playwright/backups',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    },
    {
      // Only the two simulated startup-failure scenarios need a non-production server.
      command:
        'node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3101',
      url: 'http://127.0.0.1:3101/api/health',
      timeout: 180000,
      reuseExistingServer: false,
      env: {
        PORT: '3101',
        AZUSA_NEXT_DIST_DIR: '.next-playwright-faults',
        AZUSA_DB_DIR: '.azusa/test-playwright-faults/db',
        AZUSA_BACKUP_DIR: '.azusa/test-playwright-faults/backups',
        AZUSA_ALLOW_TEST_FAULT_INJECTION: '1',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    },
  ],
});
