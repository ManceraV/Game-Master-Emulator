import { execSync } from 'node:child_process';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Commit de esta compilación: Render lo pasa al construir; en local, el de git. */
function gitCommit(): string | null {
  const fromEnv = process.env['RENDER_GIT_COMMIT'] || process.env['GITHUB_SHA'];
  if (fromEnv) return fromEnv.trim().slice(0, 7);
  try {
    const out = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] });
    return out.toString().trim() || null;
  } catch {
    return null;
  }
}

/**
 * Versión de la web (Ajustes → Versión). `build.json` deja el mismo identificador junto a la web
 * compilada: el servidor lo publica en `health` y la pantalla sabe si hay una versión más nueva.
 */
const BUILD = { id: new Date().toISOString(), commit: gitCommit() };

function buildInfo(): Plugin {
  return {
    name: 'gme-build-info',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify(BUILD) });
    },
  };
}

/** Three.js y lo que solo usa la escena 3D: van en un paquete que se descarga aparte. */
const THREE_LIBS =
  /node_modules[\\/](three|@react-three|cannon-es|react-reconciler|its-fine|zustand|suspend-react|react-use-measure)[\\/]/;

// En desarrollo la API corre en :3000; el proxy mantiene el mismo origen para las cookies de sesión.
export default defineConfig({
  plugins: [react(), tailwindcss(), buildInfo()],
  define: { __APP_BUILD__: JSON.stringify(BUILD) },
  server: {
    port: 5173,
    strictPort: true,
    // `/oauth/consent` no va aquí: es una página de la SPA.
    proxy: Object.fromEntries(
      ['/api', '/mcp', '/oauth/authorize', '/oauth/token', '/oauth/register', '/.well-known'].map(
        (path) => [path, { target: 'http://127.0.0.1:3000', changeOrigin: false }],
      ),
    ),
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    // Sin scripts en línea para cumplir la CSP `script-src 'self'`.
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        // Trozos estables: las librerías y los textos del libro cambian menos que la app.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 3,
            },
            {
              name: 'vendor',
              test: (id: string) => id.includes('node_modules') && !THREE_LIBS.test(id),
              priority: 2,
            },
            // Dados y efectos 3D (docs/09): con prioridad baja, para que no se lleve consigo
            // dependencias compartidas (React) y la carga inicial no lo importe.
            { name: 'three', test: THREE_LIBS, priority: 1 },
            { name: 'content', test: /packages[\\/]content[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
});
