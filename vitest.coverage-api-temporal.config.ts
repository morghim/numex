/**
 * Run tests with coverage reported only for src/api and src/temporal.
 * Usage: npx vitest run --coverage --config vitest.coverage-api-temporal.config.ts
 */
import { defineConfig } from 'vitest/config';
import * as path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: [
      'src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
      'scripts/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
    ],
    exclude: [
      'node_modules',
      'dist',
      '.idea',
      '.git',
      '.cache',
      'workspaces/**',
      'workspace-snapshots/**',
      '**/node_modules/**',
    ],
    setupFiles: ['./src/api/__tests__/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text'],
      include: ['src/api/**/*.ts', 'src/temporal/**/*.ts'],
      exclude: [
        'node_modules/',
        '**/*.d.ts',
        '**/*.config.*',
        '**/dist/',
        '**/*.test.ts',
        '**/*.spec.ts',
        '**/__tests__/**',
      ],
    },
    testTimeout: 30000,
    hookTimeout: 10000,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
