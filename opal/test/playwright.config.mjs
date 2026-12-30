import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4174', reducedMotion: 'reduce', colorScheme: 'light' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'node serve.mjs',
    url: 'http://127.0.0.1:4174/primitives/toggle-group/fixture.html',
    reuseExistingServer: false,
    timeout: 15000,
  },
});
