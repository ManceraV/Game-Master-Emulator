import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Cada app de prueba tiene su base: PGlite en memoria o, con TEST_DATABASE_URL, una base
    // nueva en Postgres (D11). En paralelo van bien.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
