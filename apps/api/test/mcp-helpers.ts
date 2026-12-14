import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { type Client, ORIGIN } from './helpers.ts';

export const REDIRECT_URI = 'http://localhost:33418/callback';
export const RESOURCE = `${ORIGIN}/mcp`;

export function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export const form = (values: Record<string, string>) => new URLSearchParams(values).toString();

export async function registerMcpClient(app: FastifyInstance, name = 'Claude Code') {
  const response = await app.inject({
    method: 'POST',
    url: '/oauth/register',
    payload: { redirect_uris: [REDIRECT_URI], client_name: name },
  });
  if (response.statusCode !== 201)
    throw new Error(`register ${response.statusCode}: ${response.body}`);
  return response.json<{ client_id: string }>().client_id;
}

export function authorizeParams(clientId: string, challenge: string, state = 'st4te') {
  return {
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    scope: 'gme:play',
    resource: RESOURCE,
  };
}

/** La usuaria (con sesión en `client`) aprueba y se canjea el código. */
export async function connectMcp(app: FastifyInstance, client: Client) {
  const clientId = await registerMcpClient(app);
  const { verifier, challenge } = pkce();
  const params = authorizeParams(clientId, challenge);
  const decision = await client.post('/api/v1/oauth/consent', { ...params, decision: 'approve' });
  if (decision.statusCode !== 200)
    throw new Error(`consent ${decision.statusCode}: ${decision.body}`);
  const code = new URL(decision.json<{ redirectTo: string }>().redirectTo).searchParams.get('code');
  const token = await app.inject({
    method: 'POST',
    url: '/oauth/token',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: form({
      grant_type: 'authorization_code',
      code: code ?? '',
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: verifier,
    }),
  });
  if (token.statusCode !== 200) throw new Error(`token ${token.statusCode}: ${token.body}`);
  const tokens = token.json<{ access_token: string; refresh_token: string }>();
  return { clientId, accessToken: tokens.access_token, refreshToken: tokens.refresh_token };
}

let rpcId = 1;

/** Llamada JSON-RPC a /mcp con Bearer. */
export async function mcp(
  app: FastifyInstance,
  token: string | null,
  method: string,
  params: Record<string, unknown> = {},
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: 'POST',
    url: '/mcp',
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      'mcp-protocol-version': '2025-06-18',
      ...(token !== null && { authorization: `Bearer ${token}` }),
    },
    payload: { jsonrpc: '2.0', id: rpcId++, method, params },
  });
}

/** Texto de la primera parte del resultado de una tool. */
export function toolText(response: LightMyRequestResponse): string {
  const body = response.json<{
    result?: { content: { type: string; text: string }[]; isError?: boolean };
    error?: unknown;
  }>();
  if (!body.result) throw new Error(`MCP error: ${response.body}`);
  return body.result.content.map((c) => c.text).join('\n');
}
