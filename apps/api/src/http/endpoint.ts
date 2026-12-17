/**
 * Registra en Fastify una ruta del mapa `endpoints` de @gme/contracts: misma ruta, mismos esquemas
 * de entrada y salida (validados con Zod) y el mismo tipado en el handler.
 */
import { createHash } from 'node:crypto';
import {
  API_PREFIX,
  canonicalJson,
  type EndpointDef,
  type EndpointName,
  type Endpoints,
  endpoints,
  IDEMPOTENCY_HEADER,
  LIVE_CLIENT_HEADER,
} from '@gme/contracts';
import { type Database, idempotencyKeys } from '@gme/db';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type { Actor } from '../modules/identity/actor.ts';
import type { LiveHub } from '../modules/live/hub.ts';
import { AppError, badRequest, conflict, unauthenticated } from './errors.ts';

type Def<N extends EndpointName> = Endpoints[N];
type Out<T> = T extends z.ZodType ? z.output<T> : undefined;
type Field<N extends EndpointName, K extends string> =
  Def<N> extends Record<K, infer S> ? Out<S> : undefined;

export interface HandlerContext<N extends EndpointName> {
  params: Field<N, 'params'>;
  query: Field<N, 'query'>;
  body: Field<N, 'body'>;
  actor: Def<N> extends { public: true } ? Actor | null : Actor;
  request: FastifyRequest;
  reply: FastifyReply;
}

export type Handler<N extends EndpointName> = (
  ctx: HandlerContext<N>,
) => Promise<z.input<Def<N>['response']>>;

export interface EndpointDeps {
  db: Database;
  /** Resuelve la sesión de la cookie (o `null`). */
  authenticate(request: FastifyRequest): Promise<Actor | null>;
  /** Avisa a las mesas abiertas de lo que cambia (D23). */
  live: LiveHub;
}

/** La pestaña que hace el cambio, si se identifica. */
function liveClient(request: FastifyRequest): string | null {
  const header = request.headers[LIVE_CLIENT_HEADER];
  return typeof header === 'string' && /^[\w-]{8,64}$/.test(header) ? header : null;
}

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export function registerEndpoint<N extends EndpointName>(
  app: FastifyInstance,
  deps: EndpointDeps,
  name: N,
  handler: Handler<N>,
): void {
  const def: EndpointDef = endpoints[name];
  const status = def.status ?? 200;
  app.route({
    method: def.method,
    url: API_PREFIX + def.path,
    ...(def.rateLimitPerMinute && {
      config: { rateLimit: { max: def.rateLimitPerMinute, timeWindow: '1 minute' } },
    }),
    ...(def.bodyLimit && { bodyLimit: def.bodyLimit }),
    schema: {
      operationId: name,
      ...(def.params && { params: def.params }),
      ...(def.query && { querystring: def.query }),
      ...(def.body && { body: def.body }),
      response: { [status]: def.response },
    },
    handler: async (request, reply) => {
      const actor = await deps.authenticate(request);
      if (!def.public && !actor) throw unauthenticated();
      const handle = async () => {
        const result = await handler({
          params: request.params,
          query: request.query,
          body: request.body,
          actor,
          request,
          reply,
        } as HandlerContext<N>);
        return result as unknown;
      };
      const run =
        def.method === 'GET' ? handle : () => deps.live.announcing(liveClient(request), handle);
      reply.code(status);
      if (def.play && actor) return withIdempotency(deps.db, name, actor, request, reply, run);
      return run();
    },
  });
}

/**
 * `Idempotency-Key` (docs/01 §1.6): la primera petición reserva la clave; un reintento con la
 * misma clave y el mismo cuerpo recibe la respuesta guardada en lugar de volver a tirar.
 */
async function withIdempotency(
  db: Database,
  name: string,
  actor: Actor,
  request: FastifyRequest,
  reply: FastifyReply,
  run: () => Promise<unknown>,
): Promise<unknown> {
  const header = request.headers[IDEMPOTENCY_HEADER];
  if (header === undefined) return run();
  if (typeof header !== 'string' || header.length < 8 || header.length > 200) {
    throw badRequest('Idempotency-Key debe tener entre 8 y 200 caracteres.');
  }
  const requestHash = createHash('sha256')
    .update(canonicalJson({ name, params: request.params, body: request.body ?? null }))
    .digest('hex');
  const where = and(eq(idempotencyKeys.userId, actor.userId), eq(idempotencyKeys.key, header));

  const claimed = await db
    .insert(idempotencyKeys)
    .values({ userId: actor.userId, key: header, requestHash })
    .onConflictDoNothing()
    .returning({ key: idempotencyKeys.key });

  if (claimed.length === 0) {
    const [existing] = await db.select().from(idempotencyKeys).where(where).limit(1);
    if (!existing) return run();
    if (Date.now() - existing.createdAt.getTime() > IDEMPOTENCY_TTL_MS) {
      await db.delete(idempotencyKeys).where(where);
      return withIdempotency(db, name, actor, request, reply, run);
    }
    if (existing.requestHash !== requestHash) {
      throw new AppError('BAD_REQUEST', 'Esa Idempotency-Key ya se usó con otra petición.', 422);
    }
    if (existing.statusCode === null) throw conflict('La petición original sigue en curso.');
    void reply.header('idempotent-replayed', 'true').code(existing.statusCode);
    return existing.response;
  }

  try {
    const result = await run();
    await db
      .update(idempotencyKeys)
      .set({ statusCode: reply.statusCode, response: result })
      .where(where);
    return result;
  } catch (error) {
    await db.delete(idempotencyKeys).where(where);
    throw error;
  }
}

/** `on('getCampaign', handler)`: atajo para registrar varias rutas con las mismas dependencias. */
export function endpointRegistrar(app: FastifyInstance, deps: EndpointDeps) {
  return <N extends EndpointName>(name: N, handler: Handler<N>): void => {
    registerEndpoint(app, deps, name, handler);
  };
}
