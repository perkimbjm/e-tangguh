import path from 'node:path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: { '@etangguh/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts') },
  },
  test: {
    include: ['src/**/*.spec.ts'],
  },
});
