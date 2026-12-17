/** En producción la API sirve la SPA compilada (docs/01 §1.4, una sola imagen). */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { notFound } from './errors.ts';

/**
 * Identificador de la compilación de la web (`build.json`, lo escribe `vite.config.ts`). La web
 * compara el suyo con este para saber si la pantalla abierta es de una versión anterior.
 */
export function readWebBuild(distDir: string | null): string | null {
  if (!distDir) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(distDir, 'build.json'), 'utf8'));
    if (typeof parsed === 'object' && parsed !== null && 'id' in parsed) {
      return typeof parsed.id === 'string' ? parsed.id : null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function registerSpa(app: FastifyInstance, distDir: string | null): Promise<void> {
  if (!distDir || !existsSync(join(distDir, 'index.html'))) {
    app.setNotFoundHandler((request) => {
      throw notFound(`La ruta ${request.method} ${request.url.split('?')[0] ?? ''}`);
    });
    return;
  }
  await app.register(fastifyStatic, {
    root: distDir,
    wildcard: false,
    index: false,
    setHeaders(reply, path) {
      // Los assets llevan hash en el nombre; index.html nunca se cachea.
      void reply.header(
        'cache-control',
        path.includes(join('assets', '')) ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
    },
  });
  app.setNotFoundHandler((request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    // Un fichero que no existe (p. ej. un asset de la versión anterior tras un despliegue) es un
    // 404, no index.html: si no, el navegador recibe HTML donde esperaba JavaScript.
    const looksLikeFile = /\.[a-z0-9]+$/i.test(path);
    if (request.method !== 'GET' || path.startsWith('/api/') || looksLikeFile) {
      throw notFound(`La ruta ${request.method} ${path}`);
    }
    return reply.header('cache-control', 'no-cache').sendFile('index.html');
  });
}
