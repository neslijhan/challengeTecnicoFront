import js from '@eslint/js';
import tseslint from 'typescript-eslint';
export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.angular/**',
      'artifacts/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'playwright-pages-report/**',
      'test-pages-results/**',
      'apps/transactions-react/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } },
  },
  { files: ['**/*.ts', '**/*.tsx'], rules: { '@typescript-eslint/no-explicit-any': 'error' } },
  {
    files: ['packages/http-sdk/src/**/*.ts'],
    rules: { complexity: ['error', { max: 15, variant: 'classic' }] },
  },
  {
    files: ['apps/*/src/**/*.ts', 'apps/*/src/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@frontend-platform/http-sdk/*',
                '!@frontend-platform/http-sdk/rxjs',
                '!@frontend-platform/http-sdk/angular',
                '!@frontend-platform/http-sdk/react',
                '**/http-sdk/src/**',
                '**/apps/**',
              ],
              message: 'Consume package exports and preserve independent applications.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/http-sdk/src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/adapters/**', '@angular/*', 'react', 'rxjs', 'node:*'],
              message: 'Core depends only on its contracts and policies.',
            },
          ],
        },
      ],
    },
  },
);
