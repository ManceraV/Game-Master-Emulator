/**
 * Rutas del MCP (docs/06-mcp.md):
 *
 *   GET  /.well-known/oauth-protected-resource[/mcp]   RFC 9728
 *   GET  /.well-known/oauth-authorization-server       RFC 8414
 *   POST /oauth/register                               RFC 7591 (clientes públicos)
 *   GET  /oauth/authorize                              → /oauth/consent (página de la SPA)
 *   POST /oauth/token                                  authorization_code + PKCE, refresh_token
 *   POST /mcp                                          Streamable HTTP sin estado, Bearer
 *
 * Y en `/api/v1` (cookie de sesión + control de Origin): la información y la decisión del
 * consentimiento y las "Apps conectadas" de Ajustes.
 */
import { OAuthAuthorizeParams } from '@gme/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../../config.ts';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import { badRequest, notFound } from '../../http/errors.ts';
import { audit } from '../audit/audit.ts';
import type { LiveHub } from '../live/hub.ts';
import type { PortraitsService } from '../images/portraits.ts';
import type { ImagesService } from '../images/service.ts';
import type { VoiceService } from '../voice/service.ts';
import type { PlayDeps } from '../play/service.ts';
import {
  clientForRedirect,
  exchangeToken,
  issueCode,
  listGrants,
  MCP_SCOPE,
  OAuthError,
  principalForToken,
  redirectableError,
  redirectWith,
  registerClient,
  RegistrationRequest,
  resourceUrl,
  revokeGrant,
  sweepExpired,
  TokenRequest,
} from './oauth.ts';
import { handleMcpRequest } from './server.ts';

export interface McpDeps extends PlayDeps {
  config: Config;
  /** Voz del GM (D15): `gm_narrate` empieza a generar el audio al publicar la narración. */
  voice: VoiceService;
  /** Ilustraciones (D26): `gm_illustrate` las pide y `read_journal` las cuenta. */
  images: ImagesService;
  portraits: PortraitsService;
  /** Baja la imagen que Claude hizo con otro conector (D32). */
  fetchImage: (url: string) => Promise<Uint8Array>;
  /** Tiempo real (D23): lo que hace Claude llega a las mesas abiertas. */
  live: LiveHub;
}

const NO_STORE = { 'cache-control': 'no-store', pragma: 'no-cache' };

function sendOAuthError(reply: FastifyReply, error: unknown) {
  if (error instanceof OAuthError) {
    return reply.code(error.status).headers(NO_STORE).send(error.body());
  }
  throw error;
}

export function registerMcpRoutes(
  app: FastifyInstance,
  deps: McpDeps,
  endpointDeps: EndpointDeps,
): void {
  const { config, db } = deps;
  const issuer = config.publicUrl.origin;
  const resource = resourceUrl(config.publicUrl);
  const resourceMetadataUrl = `${issuer}/.well-known/oauth-protected-resource/mcp`;

  // ── Metadatos ───────────────────────────────────────────────────────────

  const protectedResource = () => ({
    resource,
    authorization_servers: [issuer],
    scopes_supported: [MCP_SCOPE],
    bearer_methods_supported: ['header'],
    resource_name: 'Game Master Emulator',
  });
  for (const path of [
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/mcp',
  ]) {
    app.get(path, { schema: { hide: true } }, () => protectedResource());
  }
  app.get('/.well-known/oauth-authorization-server', { schema: { hide: true } }, () => ({
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    registration_endpoint: `${issuer}/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [MCP_SCOPE],
    authorization_response_iss_parameter_supported: true,
  }));

  // ── Endpoints OAuth (aceptan application/x-www-form-urlencoded) ─────────

  void app.register((scope, _options, done) => {
    scope.addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'string', bodyLimit: 16 * 1024 },
      (_request, body, parsed) => {
        parsed(null, Object.fromEntries(new URLSearchParams(String(body))));
      },
    );
    const limited = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };

    scope.post(
      '/oauth/register',
      { ...limited, schema: { hide: true } },
      async (request, reply) => {
        const input = RegistrationRequest.safeParse(request.body);
        if (!input.success) {
          return reply
            .code(400)
            .headers(NO_STORE)
            .send({ error: 'invalid_client_metadata', error_description: 'Metadatos no válidos.' });
        }
        try {
          const client = await registerClient(db, input.data);
          return await reply.code(201).headers(NO_STORE).send(client);
        } catch (error) {
          return sendOAuthError(reply, error);
        }
      },
    );

    scope.get(
      '/oauth/authorize',
      { ...limited, schema: { hide: true } },
      async (request, reply) => {
        const params = OAuthAuthorizeParams.safeParse(request.query);
        if (!params.success) {
          return reply
            .code(400)
            .send({ error: 'invalid_request', error_description: 'Parámetros no válidos.' });
        }
        try {
          await clientForRedirect(db, params.data);
        } catch (error) {
          return sendOAuthError(reply, error);
        }
        const problem = redirectableError(params.data, resource);
        if (problem) {
          return reply.redirect(
            redirectWith(params.data.redirect_uri, {
              error: problem.code,
              error_description: problem.message,
              state: params.data.state,
              iss: issuer,
            }),
          );
        }
        // La SPA pide la sesión (si falta, manda al login con `next`) y muestra el consentimiento.
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(params.data)) {
          if (typeof value === 'string') query.set(key, value);
        }
        return reply.redirect(`/oauth/consent?${query.toString()}`);
      },
    );

    scope.post('/oauth/token', { ...limited, schema: { hide: true } }, async (request, reply) => {
      const input = TokenRequest.safeParse(request.body ?? {});
      if (!input.success) {
        return reply
          .code(400)
          .headers(NO_STORE)
          .send({ error: 'invalid_request', error_description: 'Petición no válida.' });
      }
      try {
        const tokens = await exchangeToken(db, input.data, resource, deps.now());
        return await reply.headers(NO_STORE).send(tokens);
      } catch (error) {
        return sendOAuthError(reply, error);
      }
    });
    done();
  });

  // ── /mcp ────────────────────────────────────────────────────────────────

  const challenge = (reply: FastifyReply, error?: string) =>
    reply
      .code(401)
      .header(
        'www-authenticate',
        `Bearer resource_metadata="${resourceMetadataUrl}"${error ? `, error="${error}"` : ''}`,
      )
      .send({ error: error ?? 'unauthorized', error_description: 'Falta un token válido.' });

  const mcpHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) return challenge(reply);
    const principal = await principalForToken(db, header.slice(7).trim(), resource, deps.now());
    if (!principal) return challenge(reply, 'invalid_token');
    if (request.method !== 'POST') {
      // Modo sin estado: ni stream SSE por GET ni sesiones que cerrar con DELETE.
      return reply.code(405).header('allow', 'POST').send({ error: 'method_not_allowed' });
    }
    return handleMcpRequest(request, reply, deps, principal);
  };
  app.route({
    method: ['GET', 'POST', 'DELETE'],
    url: '/mcp',
    schema: { hide: true },
    handler: mcpHandler,
  });

  // ── Consentimiento y apps conectadas (JSON con sesión) ──────────────────

  const on = endpointRegistrar(app, endpointDeps);

  on('oauthConsentInfo', async ({ query }) => {
    const client = await clientForRedirect(db, query).catch((error: unknown) => {
      if (error instanceof OAuthError) throw badRequest(error.message);
      throw error;
    });
    const problem = redirectableError(query, resource);
    if (problem) throw badRequest(problem.message);
    return {
      clientName: client.name,
      clientUri: client.clientUri,
      redirectHost: new URL(query.redirect_uri).host,
      scope: MCP_SCOPE,
    };
  });

  on('oauthDecision', async ({ actor, body }) => {
    const { decision, ...params } = body;
    const client = await clientForRedirect(db, params).catch((error: unknown) => {
      if (error instanceof OAuthError) throw badRequest(error.message);
      throw error;
    });
    const problem = redirectableError(params, resource);
    if (problem || decision === 'deny') {
      return {
        redirectTo: redirectWith(params.redirect_uri, {
          error: problem?.code ?? 'access_denied',
          ...(problem && { error_description: problem.message }),
          state: params.state,
          iss: issuer,
        }),
      };
    }
    const code = await issueCode(
      db,
      { userId: actor.userId, client, params, resource },
      deps.now(),
    );
    await audit(db, 'mcpAuthorized', actor.userId, { clientId: client.id });
    return {
      redirectTo: redirectWith(params.redirect_uri, { code, state: params.state, iss: issuer }),
    };
  });

  on('listConnectedApps', async ({ actor }) => {
    const grants = await listGrants(db, actor.userId);
    return {
      apps: grants.map((g) => ({
        id: g.id,
        clientName: g.clientName,
        createdAt: g.createdAt.toISOString(),
        lastUsedAt: g.lastUsedAt.toISOString(),
      })),
    };
  });

  on('revokeConnectedApp', async ({ actor, params }) => {
    const revoked = await revokeGrant(db, actor.userId, params.grantId, deps.now());
    if (!revoked) throw notFound('La app conectada');
    await audit(db, 'mcpRevoked', actor.userId, { grantId: params.grantId });
    return { ok: true as const };
  });

  // Códigos y tokens caducados: limpieza cada hora.
  const sweep = setInterval(
    () => {
      void sweepExpired(db, deps.now()).catch((error: unknown) => {
        app.log.error({ err: error }, 'limpieza de tokens MCP');
      });
    },
    60 * 60 * 1000,
  );
  sweep.unref();
  app.addHook('onClose', (_instance, done) => {
    clearInterval(sweep);
    done();
  });
}
