// @ts-check
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const NODE_ONLY_MODULES = ['node:*', 'fs', 'path', 'http', 'https', 'child_process', 'crypto'];

export default defineConfig(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/.turbo/**',
      'content-private/**',
      // Copias locales del repo que crean los agentes de Claude Code (también en .gitignore).
      '.claude/**',
      'packages/db/migrations/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest']],
  },
  {
    // El motor es puro: nada de IO, red, tiempo ni procesos (docs/02-motor-de-reglas.md §2.0).
    files: ['packages/engine/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: NODE_ONLY_MODULES }],
      'no-restricted-globals': ['error', 'fetch', 'process', 'setTimeout', 'setInterval'],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Usa la interfaz Rng.' },
        { object: 'Date', property: 'now', message: 'El motor no lee la hora.' },
      ],
    },
  },
  {
    // Contratos y contenido también se cargan en el navegador.
    files: ['packages/contracts/src/**/*.ts', 'packages/content/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: NODE_ONLY_MODULES }],
      'no-restricted-globals': ['error', 'process'],
    },
  },
);
