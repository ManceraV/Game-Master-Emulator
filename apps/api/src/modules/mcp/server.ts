/**
 * Adaptador MCP (Streamable HTTP sin estado): cada petición crea su `McpServer` con las tools
 * ligadas al usuario del token, la atiende y se cierra. Las tools llaman a los mismos casos de uso
 * que REST, así que cada tirada queda firmada en el registro con `actorType: 'mcpClient'`.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ENGINE_VERSION } from '@gme/engine';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Actor } from '../identity/actor.ts';
import { serverInstructions } from './guide.ts';
import type { McpPrincipal } from './oauth.ts';
import type { McpDeps } from './routes.ts';
import { registerAllTools } from './tools/index.ts';

/**
 * Actor de los casos de uso para un cliente MCP. `Actor` aún solo declara `type: 'user'`; el
 * registro escribe `actor.type` tal cual y la columna admite `mcpClient` (docs/01 §1.8.2).
 * TODO: ampliar `Actor['type']` en identity/actor.ts y quitar esta conversión.
 */
export function mcpActor(principal: McpPrincipal): Actor {
  const actor = {
    type: 'mcpClient' as const,
    userId: principal.userId,
    sessionId: `mcp:${principal.grantId}`,
    locale: principal.locale,
  };
  return actor as unknown as Actor;
}

export function buildMcpServer(deps: McpDeps, principal: McpPrincipal): McpServer {
  const server = new McpServer(
    { name: 'game-master-emulator', title: 'Game Master Emulator', version: ENGINE_VERSION },
    { instructions: serverInstructions(principal.locale) },
  );
  registerAllTools(server, {
    deps,
    principal,
    actor: mcpActor(principal),
    locale: principal.locale,
  });
  return server;
}

/** Fastify → Request web → transporte del SDK → Response web → Fastify. */
export async function handleMcpRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: McpDeps,
  principal: McpPrincipal,
): Promise<FastifyReply> {
  const server = buildMcpServer(deps, principal);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (typeof value === 'string') headers.set(name, value);
      else if (Array.isArray(value)) headers.set(name, value.join(', '));
    }
    const url = new URL(request.url, deps.config.publicUrl.origin);
    const webRequest = new Request(url, { method: request.method, headers });
    const { response, body } = await deps.live.announcing(null, async () => {
      const response = await transport.handleRequest(webRequest, {
        parsedBody: request.body,
        authInfo: {
          token: 'redacted',
          clientId: principal.clientId,
          scopes: ['gme:play'],
          expiresAt: Math.floor(principal.expiresAt.getTime() / 1000),
          extra: { userId: principal.userId },
        },
      });
      return { response, body: response.body ? await response.text() : '' };
    });
    void reply.code(response.status);
    response.headers.forEach((value, name) => {
      void reply.header(name, value);
    });
    return await reply.send(body);
  } finally {
    await transport.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
}
