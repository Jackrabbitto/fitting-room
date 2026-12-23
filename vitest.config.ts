import { defineConfig } from 'vitest/config';

// Unit checks run in plain Node: the core has no page code, and neither do its checks.
// The page itself is driven in Chrome by Playwright (npm run e2e).
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/{src,test}/**/*.test.ts'],
    environment: 'node',
    testTimeout: 180_000,
    hookTimeout: 60_000,
  },
});
