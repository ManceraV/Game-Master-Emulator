/**
 * Rutas de identidad: login OAuth (redirecciones del navegador), sesión, sesiones activas, cuenta.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { API_PREFIX, safeNextPath } from '@gme/contracts';
import { type Database, users } from '@gme/db';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Config } from '../../config.ts';
import { type EndpointDeps, registerEndpoint } from '../../http/endpoint.ts';
import { AppError, notFound } from '../../http/errors.ts';
import { audit } from '../audit/audit.ts';
import type { Actor } from './actor.ts';
import type { OAuthProvider, ProviderId } from './oauth.ts';
import {
  createSession,
  listSessions,
  oauthCookieName,
  resolveSession,
  revokeSession,
  sessionCookieName,
} from './sessions.ts';
import { deleteUser, findOrCreateUser, linkAccount, updateUser, userDto } from './users.ts';

export interface IdentityDeps {
  config: Config;
  db: Database;
  oauth: Partial<Record<ProviderId, OAuthProvider>>;
  now: () => Date;
}

const OAuthCookie = z.object({
  provider: z.enum(['google', 'discord']),
  state: z.string().min(16),
  codeVerifier: z.string().min(16),
  nonce: z.string().min(16),
  link: z.boolean(),
  next: z.string().max(2000).nullable().default(null),
});

const CallbackQuery = z.object({
  code: z.string().max(2000).optional(),
  state: z.string().max(200).optional(),
  error: z.string().max(200).optional(),
});

const randomToken = () => randomBytes(32).toString('base64url');
const ProviderParam = z.object({ provider: z.enum(['google', 'discord']) });
const StartQuery = z.object({ next: z.string().max(2000).optional() });

/** Compara en tiempo constante (los hashes igualan la longitud). */
function sameSecret(given: string, expected: string): boolean {
  const digest = (v: string) => createHash('sha256').update(v, 'utf8').digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/** «Ana  López» y «ana lópez» son la misma cuenta. */
const accountKeyFromName = (name: string) =>
  name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

/** Autenticación por cookie, memorizada por petición. */
export function sessionAuthenticator(deps: IdentityDeps) {
  const cache = new WeakMap<FastifyRequest, Promise<(Actor & { sessionId: string }) | null>>();
  const cookie = sessionCookieName(deps.config.secureCookies);
  return (request: FastifyRequest): Promise<Actor | null> => {
    let pending = cache.get(request);
    if (!pending) {
      const token = request.cookies[cookie];
      pending = token
        ? resolveSession(deps.db, token, deps.now()).then((s) =>
            s
              ? { type: 'user', userId: s.user.id, sessionId: s.sessionId, locale: s.user.locale }
              : null,
          )
        : Promise.resolve(null);
      cache.set(request, pending);
    }
    return pending;
  };
}

export function registerIdentityRoutes(
  app: FastifyInstance,
  deps: IdentityDeps,
  endpointDeps: EndpointDeps,
): void {
  const { config, db } = deps;
  const sessionCookie = sessionCookieName(config.secureCookies);
  const oauthCookie = oauthCookieName(config.secureCookies);
  const cookieBase = {
    path: '/',
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'lax' as const,
  };

  async function startSession(request: FastifyRequest, reply: FastifyReply, userId: string) {
    const session = await createSession(db, {
      userId,
      userAgent: request.headers['user-agent'] ?? null,
      ttlDays: config.sessionTtlDays,
      now: deps.now(),
    });
    void reply.setCookie(sessionCookie, session.token, {
      ...cookieBase,
      expires: session.expiresAt,
    });
    await audit(db, 'login', userId, { sessionId: session.sessionId });
    return session;
  }

  // ── OAuth (redirecciones, fuera del mapa JSON) ───────────────────────────

  app.get(
    `${API_PREFIX}/auth/:provider/start`,
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } }, schema: { hide: true } },
    async (request, reply) => {
      const parsed = ProviderParam.safeParse(request.params);
      const provider = parsed.success ? deps.oauth[parsed.data.provider] : undefined;
      if (!parsed.success || !provider) return reply.redirect('/login?error=unavailable');
      const current = await endpointDeps.authenticate(request);
      const query = StartQuery.safeParse(request.query);
      const pending = {
        provider: provider.id,
        state: randomToken(),
        codeVerifier: randomToken(),
        nonce: randomToken(),
        link: current !== null,
        next: query.success ? safeNextPath(query.data.next) : null,
      };
      void reply.setCookie(oauthCookie, JSON.stringify(pending), { ...cookieBase, maxAge: 600 });
      return reply.redirect(provider.authorizationUrl(pending).toString());
    },
  );

  app.get(
    `${API_PREFIX}/auth/:provider/callback`,
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } }, schema: { hide: true } },
    async (request, reply) => {
      const fail = (reason: string) => reply.redirect(`/login?error=${reason}`);
      const raw = request.cookies[oauthCookie];
      void reply.clearCookie(oauthCookie, cookieBase);
      const params = ProviderParam.safeParse(request.params);
      const query = CallbackQuery.safeParse(request.query);
      if (!params.success || !query.success) return fail('invalid');
      if (query.data.error) return fail('denied');
      let pending: z.infer<typeof OAuthCookie>;
      try {
        pending = OAuthCookie.parse(JSON.parse(raw ?? 'null'));
      } catch {
        return fail('expired');
      }
      const provider = deps.oauth[params.data.provider];
      if (
        !provider ||
        pending.provider !== params.data.provider ||
        !query.data.code ||
        query.data.state !== pending.state
      ) {
        return fail('state');
      }
      let identity;
      try {
        identity = await provider.identify({
          code: query.data.code,
          codeVerifier: pending.codeVerifier,
          nonce: pending.nonce,
        });
      } catch (error) {
        request.log.warn({ err: error, provider: provider.id }, 'fallo al canjear el código OAuth');
        return fail('provider');
      }

      const current = pending.link ? await endpointDeps.authenticate(request) : null;
      if (current) {
        try {
          await linkAccount(db, current.userId, identity);
        } catch (error) {
          if (error instanceof AppError) return reply.redirect('/settings?error=accountInUse');
          throw error;
        }
        await audit(db, 'accountLinked', current.userId, { provider: identity.provider });
        return reply.redirect(`/settings?linked=${identity.provider}`);
      }
      const locale = request.headers['accept-language']?.toLowerCase().startsWith('en')
        ? 'en'
        : 'es';
      const user = await findOrCreateUser(db, identity, locale);
      await startSession(request, reply, user.id);
      return reply.redirect(safeNextPath(pending.next) ?? '/');
    },
  );

  // ── JSON ─────────────────────────────────────────────────────────────────

  registerEndpoint(app, endpointDeps, 'authConfig', () =>
    Promise.resolve({
      providers: (['google', 'discord'] as const).filter((p) => deps.oauth[p] !== undefined),
      devLogin: config.devLogin,
      accessCode: config.accessCode !== null,
    }),
  );

  registerEndpoint(app, endpointDeps, 'session', async ({ actor }) => {
    const user = await loadUser(db, actor.userId);
    return { user: await userDto(db, user) };
  });

  registerEndpoint(app, endpointDeps, 'devLogin', async ({ body, request, reply }) => {
    // Doble barrera: la configuración ya rechaza DEV_LOGIN en producción.
    if (!config.devLogin || config.env === 'production') throw notFound('La ruta');
    const user = await findOrCreateUser(
      db,
      {
        provider: 'dev',
        providerAccountId: body.name.toLowerCase(),
        email: null,
        displayName: body.name,
        avatarUrl: null,
      },
      'es',
    );
    await startSession(request, reply, user.id);
    return { user: await userDto(db, user) };
  });

  registerEndpoint(app, endpointDeps, 'accessCodeLogin', async ({ body, request, reply }) => {
    if (!config.accessCode) throw notFound('La ruta');
    if (!sameSecret(body.code, config.accessCode)) {
      request.log.warn('código de acceso incorrecto');
      throw new AppError('UNAUTHENTICATED', 'El código de acceso no es correcto.', 401);
    }
    const name = body.name.normalize('NFC').trim().replace(/\s+/g, ' ');
    const locale = request.headers['accept-language']?.toLowerCase().startsWith('en') ? 'en' : 'es';
    const user = await findOrCreateUser(
      db,
      {
        provider: 'accessCode',
        providerAccountId: accountKeyFromName(name),
        email: null,
        displayName: name,
        avatarUrl: null,
      },
      locale,
    );
    await startSession(request, reply, user.id);
    return { user: await userDto(db, user) };
  });

  registerEndpoint(app, endpointDeps, 'logout', async ({ actor, reply }) => {
    await revokeSession(db, actor.userId, actor.sessionId, deps.now());
    await audit(db, 'logout', actor.userId, { sessionId: actor.sessionId });
    void reply.clearCookie(sessionCookie, cookieBase);
    return { ok: true as const };
  });

  registerEndpoint(app, endpointDeps, 'listSessions', async ({ actor }) => {
    const rows = await listSessions(db, actor.userId, deps.now());
    return {
      sessions: rows.map((s) => ({
        id: s.id,
        current: s.id === actor.sessionId,
        createdAt: s.createdAt.toISOString(),
        lastSeenAt: s.lastSeenAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        userAgent: s.userAgent,
      })),
    };
  });

  registerEndpoint(app, endpointDeps, 'revokeSession', async ({ actor, params, reply }) => {
    const revoked = await revokeSession(db, actor.userId, params.sessionId, deps.now());
    if (!revoked) throw notFound('La sesión');
    await audit(db, 'sessionRevoked', actor.userId, { sessionId: params.sessionId });
    if (params.sessionId === actor.sessionId) void reply.clearCookie(sessionCookie, cookieBase);
    return { ok: true as const };
  });

  registerEndpoint(app, endpointDeps, 'updateMe', async ({ actor, body }) => {
    const user = await updateUser(db, actor.userId, body);
    return { user: await userDto(db, user) };
  });

  registerEndpoint(app, endpointDeps, 'deleteMe', async ({ actor, reply }) => {
    await deleteUser(db, actor.userId);
    await audit(db, 'accountDeleted', null, {});
    void reply.clearCookie(sessionCookie, cookieBase);
    return { ok: true as const };
  });
}

async function loadUser(db: Database, userId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw notFound('El usuario');
  return user;
}
