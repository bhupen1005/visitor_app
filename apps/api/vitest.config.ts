import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Integration tests live under src/**/*.integration.test.ts and only run
    // when RUN_INTEGRATION=1 is set (they need a live Postgres).
    exclude: ['src/**/*.integration.test.ts', 'node_modules', 'dist'],
    testTimeout: 15_000,
  },
});
