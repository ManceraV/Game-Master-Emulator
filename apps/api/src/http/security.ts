/**
 * Cabeceras de seguridad y CSRF (docs/01 §1.8.1 y §1.8.7).
 * TLS lo termina Caddy; aquí van CSP estricta, HSTS (solo producción), COOP/CORP y el control de
 * origen en las mutaciones con cookie.
 */
import helmet from '@fastify/helmet';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.ts';
import { forbidden } from './errors.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function registerSecurity(app: FastifyInstance, config: Config): Promise<void> {
  const production = config.env === 'production';
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: [
          "'self'",
          'data:',
          'https://lh3.googleusercontent.com',
          'https://cdn.discordapp.com',
        ],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        ...(production && { upgradeInsecureRequests: [] }),
      },
    },
    strictTransportSecurity: production
      ? { maxAge: 63_072_000, includeSubDomains: true, preload: true }
      : false,
    referrerPolicy: { policy: 'no-referrer' },
    xFrameOptions: { action: 'deny' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    crossOriginEmbedderPolicy: false,
  });

  app.addHook('onSend', (_request, reply, _payload, done) => {
    void reply.header(
      'permissions-policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    );
    done();
  });

  /**
   * CSRF: además de `SameSite=Lax`, toda mutación debe venir de nuestro origen. Los navegadores
   * envían `Origin` en POST/PATCH/DELETE; un formulario de otro sitio no puede falsificarlo, y el
   * cuerpo JSON obliga a un preflight CORS que no autorizamos.
   */
  const allowedOrigin = config.publicUrl.origin;
  app.addHook('onRequest', (request, _reply, done) => {
    const mutation = !SAFE_METHODS.has(request.method) && request.url.startsWith('/api/');
    if (mutation && request.headers.origin !== allowedOrigin) {
      done(forbidden('Origen no permitido.'));
      return;
    }
    done();
  });
}
