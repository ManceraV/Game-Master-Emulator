import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      thresholds: {
        // Mythic: el núcleo del oráculo se mantiene cubierto casi por completo.
        'src/*.ts': { branches: 95, functions: 100, lines: 98, statements: 98 },
        // The One Ring: suelo provisional (2026-12-14) mientras se completan los tests de
        // tor/hero.ts. Objetivo: el mismo nivel que Mythic. No bajar estos números.
        'src/tor/**/*.ts': { branches: 76, functions: 87, lines: 88, statements: 85 },
      },
    },
  },
});
