import { defineConfig } from '@playwright/test';

/*
 * Drives the built app in Chrome, served the way the live site serves it (same files, same
 * headers). Run from the repository root with `npm run e2e`.
 *
 * Where Chrome is already installed somewhere Playwright does not look, as in Claude Code's
 * cloud sessions, point PLAYWRIGHT_CHROMIUM_EXECUTABLE at it.
 */

const PORT = 4173;

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  // Without a graphics card the scene is drawn in software, several times slower: GitHub's
  // machines need the patience, a laptop does not.
  timeout: process.env.CI ? 180_000 : 90_000,
  expect: { timeout: process.env.CI ? 20_000 : 8_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: 'chromium',
    trace: 'off',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
      // The showroom is WebGL. Machines without a graphics card draw it in software.
      args: [
        '--use-angle=swiftshader',
        '--use-gl=angle',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    },
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
