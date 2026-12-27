import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['evals/**/*.eval.ts'],
    setupFiles: ['./evals/setup.ts'],
    testTimeout: 900_000,
    hookTimeout: 180_000,
  },
});
