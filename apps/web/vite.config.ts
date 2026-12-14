import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// En desarrollo la API corre en :3000; el proxy mantiene el mismo origen para las cookies de sesión.
export default defineConfig({
  plugins: [react(), tailwindcss()],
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
            { name: 'vendor', test: /node_modules/, priority: 2 },
            { name: 'content', test: /packages[\\/]content[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
});
