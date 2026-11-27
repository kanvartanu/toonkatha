import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

const RANDOM_MESSAGE = 'Use Random from src/random.ts so results can be repeated from a seed.';

function randomnessRules() {
  const blocked = [
    ['Math', 'random'],
    ['crypto', 'getRandomValues'],
    ['crypto', 'randomUUID'],
    ['crypto', 'randomBytes'],
    ['crypto', 'randomInt'],
  ];
  return blocked.map(([object, property]) => ({ object, property, message: RANDOM_MESSAGE }));
}

export default tseslint.config(
  {
    ignores: [
      'node_modules',
      '.npm-cache',
      'dist',
      'coverage',
      'test-results',
      'playwright-report',
      'android',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
  {
    ignores: ['src/random.ts'],
    rules: {
      'no-restricted-properties': ['error', ...randomnessRules()],
    },
  },
  prettier,
);
