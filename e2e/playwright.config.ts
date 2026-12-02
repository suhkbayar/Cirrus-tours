import { defineConfig, devices } from '@playwright/test';
import { WEB_URL } from './env';

export default defineConfig({
  testDir: './tests',
  // One worker, in order: the specs share one database and the admin spec needs a quiet New tab.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      testIgnore: /auth\.setup\.ts/,
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
  ],
  // `yarn dev` starts both apps (web 5173, admin 5174) plus the package watchers. The webServer waits for the
  // web port only; global-setup waits for the admin port. Already running servers are reused.
  webServer: {
    command: 'yarn dev',
    cwd: '..',
    url: WEB_URL,
    reuseExistingServer: true,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
