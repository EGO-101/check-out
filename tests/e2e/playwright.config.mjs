// Playwright config: installed Google Chrome, local server started by tools/e2e.mjs.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.mjs/,
  timeout: 90_000,
  workers: 1,
  outputDir: '../../.e2e-output',
  reporter: [['list'], ['json', { outputFile: '../../docs/evidence/e2e-results.json' }], ['junit', { outputFile: '../../docs/evidence/e2e-junit.xml' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://127.0.0.1:5178',
    channel: 'chrome',
    headless: true,
    locale: 'uz-UZ',
    timezoneId: 'Asia/Tashkent',
    viewport: { width: 1366, height: 768 },
  },
});
