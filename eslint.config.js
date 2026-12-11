// @ts-check
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/*.min.js',
      '.specify/**',
      'specs/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // Konstitusi v1.3.0 Prinsip VI: berkas kode maksimum 400 baris.
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Mencegah data sensitif bocor ke log aplikasi; pakai Logger Nest bila perlu.
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['apps/web/**/*.tsx', 'apps/web/**/*.ts'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['apps/api/src/db/seed/**', 'apps/api/src/db/cli/**', 'apps/api/src/db/migrate.ts', 'tools/**'],
    rules: { 'no-console': 'off' },
  },
  {
    // Berkas migrasi hasil pembangkit dikecualikan dari batas baris.
    files: ['apps/api/src/db/migrations/**'],
    rules: { 'max-lines': 'off' },
  },
);
