import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Cada archivo levanta su base (PGlite o, con TEST_DATABASE_URL, Postgres): en la máquina de
    // CI tarda más de los 10 s de serie.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
