/**
 * E2E (docs/01 §1.12, fase 1): "se juega una aventura completa en solitario desde el móvil y el
 * ordenador". Se compila la web y la sirve la propia API, como en producción: misma CSP, mismo
 * origen y la base de datos en memoria (PGlite), así cada ejecución empieza de cero.
 */
import { defineConfig, devices } from '@playwright/test';

// `E2E_PORT` permite ejecutar varias copias a la vez (p. ej. en worktrees distintos).
const PORT = Number(process.env['E2E_PORT'] ?? 4173);
const BASE_URL = `http://localhost:${PORT}`;
/** Servicio de imágenes de mentira (fake-openai.ts). */
const PAINTER_PORT = PORT + 1000;
// En Windows se usa el Edge del sistema (sin descargar navegadores); en CI, el Chromium de Playwright.
const channel =
  process.env['PLAYWRIGHT_CHANNEL'] ?? (process.platform === 'win32' ? 'msedge' : undefined);

// Sin GPU (CI), Chromium solo da WebGL por software si se le pide.
const launchOptions = { args: ['--enable-unsafe-swiftshader'] };

export default defineConfig({
  testDir: './tests',
  outputDir: './.results',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI']
    ? [['list'], ['html', { open: 'never', outputFolder: './.report' }]]
    : 'list',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    locale: 'es-ES',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Con «menos movimiento» los dados 3D (Automático) se apagan: las pruebas no los esperan.
    // `dados-3d.spec.ts` lo cambia para probarlos.
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'ordenador', use: { ...devices['Desktop Chrome'], channel, launchOptions } },
    { name: 'movil', use: { ...devices['Pixel 7'], channel, launchOptions } },
  ],
  webServer: [
    {
      command: 'node fake-openai.ts',
      url: `http://127.0.0.1:${PAINTER_PORT}`,
      reuseExistingServer: !process.env['CI'],
      stdout: 'ignore',
      stderr: 'pipe',
      env: { PORT: String(PAINTER_PORT) },
    },
    {
      command: 'pnpm --filter @gme/web build && node src/main.ts',
      cwd: '../apps/api',
      url: `${BASE_URL}/api/v1/health`,
      timeout: 180_000,
      reuseExistingServer: !process.env['CI'],
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        PORT: String(PORT),
        HOST: '127.0.0.1',
        PUBLIC_URL: BASE_URL,
        DATABASE_URL: 'pglite:memory',
        DEV_LOGIN: 'true',
        WEB_DIST_DIR: '../web/dist',
        // Avisos no: una ilustración rechazada a propósito es uno.
        LOG_LEVEL: 'error',
        // Todas las pruebas salen de la misma IP: el límite de producción (600/min) las frenaría.
        RATE_LIMIT_PER_MINUTE: '100000',
        OPENAI_API_KEY: 'de-mentira',
        OPENAI_BASE_URL: `http://127.0.0.1:${PAINTER_PORT}/v1`,
      },
    },
  ],
});
