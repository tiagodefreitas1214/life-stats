// Lint rules for the page (ADR 0010). TypeScript files get the type-aware-free recommended rules of
// typescript-eslint on top of the core recommended rules, which also check this file and the test server.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** The page reaches its data only through the Repository (ADR 0002), on its own database: it never goes to the network. */
const NO_FETCH = 'The page has no server: reach the data through the repository (src/repository), never the network.';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'test-results/', 'playwright-report/', 'e2e-baseline/'] },
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
  },
  {
    // The rules of hooks, which catch real bugs: a missing dependency, a hook inside a condition.
    files: ['src/**/*.tsx'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message: NO_FETCH }],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'fetch', message: NO_FETCH },
        { object: 'globalThis', property: 'fetch', message: NO_FETCH },
      ],
    },
  },
  {
    files: ['vite.config.ts', 'eslint.config.js', 'test/**/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
  },
);
