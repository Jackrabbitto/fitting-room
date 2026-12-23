import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // The prototype is kept exactly as handed over, so it is not linted.
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'prototype/**',
      '**/test-results/**',
      '**/playwright-report/**',
      'shots/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // `!` after a lookup that the lines above have just made safe is how the numeric code reads best.
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat.recommended,
    languageOptions: { globals: globals.browser },
  },
  { files: ['tools/preview/host.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['**/*.config.{js,ts}', 'scripts/**', 'apps/web/e2e/**', 'packages/*/test/**'],
    languageOptions: { globals: globals.node },
  },
);
