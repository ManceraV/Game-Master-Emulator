import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    // jsdom + userEvent con todos los paquetes probándose a la vez: 5 s se quedan cortos.
    testTimeout: 15_000,
  },
});
