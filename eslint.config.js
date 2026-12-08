import js from '@eslint/js';
import query from '@tanstack/eslint-plugin-query';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const CLOUD_SDKS = [
  '@aws-sdk/*',
  '@azure/*',
  '@google-cloud/*',
  '@vercel/*',
  'pg',
  'pg-*',
  'aws-sdk',
];
const FROM_DEPLOY = {
  group: ['**/deploy/**', 'deploy/**'],
  message: 'The core never imports from deploy/.',
};
const NO_CLOUD = {
  group: CLOUD_SDKS,
  message: 'Cloud SDKs may only be imported inside packages/adapters/.',
};
const NO_POLYFILL = {
  group: ['temporal-polyfill'],
  message: 'Import Temporal from @planner/schema (only the shim imports the polyfill).',
};
const NO_AXIOS = {
  group: ['axios'],
  message: 'Components never call Axios. Use the typed functions in src/api/ through a query hook.',
};
const WEB_ONLY_SHARED = {
  group: [
    '@planner/adapters',
    '@planner/adapters/*',
    '@planner/api',
    '@planner/api/*',
    '**/apps/api/**',
  ],
  message: 'apps/web may only import packages/scheduler, schema and permissions.',
};
const imports = (...patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

const NO_LEGACY_DATE = {
  'no-restricted-globals': [
    'error',
    { name: 'Date', message: 'Use Temporal (imported from @planner/schema), not the legacy Date.' },
  ],
  'no-restricted-syntax': [
    'error',
    { selector: "NewExpression[callee.name='Date']", message: 'Use Temporal, not new Date().' },
  ],
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      'data/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node } } },
  {
    // Base rules for all source.
    files: ['**/*.{ts,tsx}'],
    rules: {
      ...NO_LEGACY_DATE,
      ...imports(FROM_DEPLOY, NO_CLOUD, NO_POLYFILL),
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // The Temporal shim is the only file allowed to import the polyfill.
    files: ['packages/schema/src/temporal.ts'],
    rules: imports(FROM_DEPLOY, NO_CLOUD),
  },
  {
    // Adapters may use cloud SDKs, and need Date for SDK interop (converted to Temporal immediately).
    files: ['packages/adapters/**/*.ts'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-syntax': 'off',
      ...imports(FROM_DEPLOY, NO_POLYFILL),
    },
  },
  {
    // A company's own code under deploy/ (plug-ins, the Azure function wrapper) may use cloud SDKs.
    files: ['deploy/**/*.{js,mjs,ts}'],
    rules: {
      ...imports(NO_POLYFILL),
      'no-restricted-globals': 'off',
      'no-restricted-syntax': 'off',
    },
  },
  {
    // The scheduler is pure: no I/O.
    files: ['packages/scheduler/src/**/*.ts'],
    rules: imports(FROM_DEPLOY, NO_CLOUD, NO_POLYFILL, {
      group: ['node:*', 'fs', 'path', 'http'],
      message: 'The scheduler is pure: no I/O.',
    }),
  },
  {
    // Web app: React rules, accessibility, TanStack Query rules, import boundaries, small components.
    files: ['apps/web/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y, '@tanstack/query': query },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      ...query.configs['flat/recommended'].reduce((all, c) => ({ ...all, ...c.rules }), {}),
      ...imports(FROM_DEPLOY, NO_CLOUD, NO_POLYFILL, NO_AXIOS, WEB_ONLY_SHARED),
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Only the API layer talks to Axios.
    files: ['apps/web/src/api/**/*.ts'],
    rules: imports(FROM_DEPLOY, NO_CLOUD, NO_POLYFILL, WEB_ONLY_SHARED),
  },
  {
    files: [
      '**/*.test.{ts,tsx}',
      '**/contracts/**',
      'tests/**',
      'scripts/**',
      '*.config.{js,ts}',
      'apps/web/vite.config.ts',
    ],
    rules: { 'max-lines': 'off', 'no-restricted-globals': 'off', 'no-restricted-syntax': 'off' },
  },
  prettier,
);
