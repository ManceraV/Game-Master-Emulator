/**
 * Servidor de autorización OAuth 2.1 para el MCP (docs/06-mcp.md, D10).
 *
 * - Clientes públicos con Dynamic Client Registration (RFC 7591) y PKCE S256 obligatorio.
 * - Redirect URIs con coincidencia exacta: solo https o http de loopback (Claude Code).
 * - Códigos de un solo uso (60 s); tokens opacos de los que solo guardamos el SHA-256.
 * - Rotación de refresh tokens: si un refresh ya usado reaparece, se revoca el grant entero.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { OAuthAuthorizeParams } from '@gme/contracts';
import {
  type Database,
  type Executor,
  mcpAuthCodes,
  mcpClients,
  mcpGrants,
  mcpTokens,
  users,
} from '@gme/db';
import { and, desc, eq, gt, isNull, lt } from 'drizzle-orm';
import { z } from 'zod';

export const MCP_SCOPE = 'gme:play';
export const ACCESS_TOKEN_TTL_S = 60 * 60;
export const REFRESH_TOKEN_TTL_S = 30 * 24 * 60 * 60;
export const AUTH_CODE_TTL_S = 60;

export const sha256Hex = (value: string): string =>
  createHash('sha256').update(value).digest('hex');
export const randomToken = (): string => randomBytes(32).toString('base64url');

/** Identificador del recurso protegido: `<PUBLIC_URL>/mcp`. */
export function resourceUrl(publicUrl: URL): string {
  return new URL('/mcp', publicUrl.origin).toString();
}

const sameResource = (a: string, b: string): boolean => {
  const clean = (value: string) => value.split('#')[0]?.replace(/\/+$/, '') ?? '';
  return clean(a) === clean(b);
};

// ── Registro de clientes (RFC 7591) ────────────────────────────────────────

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** https, o http solo para loopback (los CLI escuchan en un puerto local). */
export function acceptableRedirectUri(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.hash !== '' || url.username !== '' || url.password !== '') return false;
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && LOOPBACK.has(url.hostname);
}

export const RegistrationRequest = z.object({
  redirect_uris: z.array(z.string().max(2000)).min(1).max(10),
  client_name: z.string().trim().max(200).optional(),
  client_uri: z.string().max(2000).optional(),
  token_endpoint_auth_method: z.string().max(50).optional(),
  grant_types: z.array(z.string().max(50)).max(5).optional(),
  response_types: z.array(z.string().max(50)).max(5).optional(),
  scope: z.string().max(500).optional(),
});

export interface OAuthErrorBody {
  error: string;
  error_description?: string;
}

export class OAuthError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, description: string, status = 400) {
    super(description);
    this.code = code;
    this.status = status;
  }
  body(): OAuthErrorBody {
    return { error: this.code, error_description: this.message };
  }
}

export async function registerClient(db: Database, input: z.output<typeof RegistrationRequest>) {
  const bad = input.redirect_uris.find((uri) => !acceptableRedirectUri(uri));
  if (bad !== undefined) {
    throw new OAuthError(
      'invalid_redirect_uri',
      'Solo se admiten redirect URIs https o http de loopback.',
    );
  }
  const grantTypes = input.grant_types ?? ['authorization_code', 'refresh_token'];
  if (grantTypes.some((g) => g !== 'authorization_code' && g !== 'refresh_token')) {
    throw new OAuthError('invalid_client_metadata', 'grant_types no soportado.');
  }
  if (input.response_types && input.response_types.some((r) => r !== 'code')) {
    throw new OAuthError('invalid_client_metadata', 'Solo response_type=code.');
  }
  const clientUri =
    input.client_uri && /^https:\/\//.test(input.client_uri) ? input.client_uri : null;
  const id = `gme_${randomBytes(18).toString('base64url')}`;
  const name = input.client_name?.trim() || 'Cliente MCP';
  const [row] = await db
    .insert(mcpClients)
    .values({ id, name, redirectUris: input.redirect_uris, clientUri })
    .returning();
  if (!row) throw new Error('No se pudo registrar el cliente.');
  return {
    client_id: row.id,
    client_id_issued_at: Math.floor(row.createdAt.getTime() / 1000),
    client_name: row.name,
    ...(row.clientUri && { client_uri: row.clientUri }),
    redirect_uris: row.redirectUris,
    grant_types: grantTypes,
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    scope: MCP_SCOPE,
  };
}

// ── Autorización ───────────────────────────────────────────────────────────

type AuthorizeParams = z.output<typeof OAuthAuthorizeParams>;
export type ClientRow = typeof mcpClients.$inferSelect;

/**
 * Errores que NO se pueden devolver al cliente por redirección (cliente desconocido o redirect
 * URI no registrada): se muestran al usuario.
 */
export async function clientForRedirect(db: Executor, params: AuthorizeParams): Promise<ClientRow> {
  const [client] = await db
    .select()
    .from(mcpClients)
    .where(eq(mcpClients.id, params.client_id))
    .limit(1);
  if (!client) throw new OAuthError('invalid_client', 'Cliente MCP desconocido.');
  if (!client.redirectUris.includes(params.redirect_uri)) {
    throw new OAuthError('invalid_request', 'redirect_uri no registrada para este cliente.');
  }
  return client;
}

/** Errores que sí vuelven al cliente: `null` si la petición es válida. */
export function redirectableError(params: AuthorizeParams, resource: string): OAuthError | null {
  if (params.response_type !== 'code') {
    return new OAuthError('unsupported_response_type', 'Solo response_type=code.');
  }
  if (!params.code_challenge || params.code_challenge_method !== 'S256') {
    return new OAuthError('invalid_request', 'PKCE con S256 es obligatorio.');
  }
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(params.code_challenge)) {
    return new OAuthError('invalid_request', 'code_challenge no válido.');
  }
  if (params.resource !== undefined && !sameResource(params.resource, resource)) {
    return new OAuthError('invalid_target', 'Este servidor solo protege su endpoint /mcp.');
  }
  return null;
}

export function redirectWith(redirectUri: string, values: Record<string, string | undefined>) {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) url.searchParams.set(key, value);
  }
  return url.toString();
}

/** El usuario aprueba: crea el grant y un código de un solo uso. Devuelve el código en claro. */
export async function issueCode(
  db: Database,
  input: { userId: string; client: ClientRow; params: AuthorizeParams; resource: string },
  now: Date,
): Promise<string> {
  const code = randomToken();
  await db.transaction(async (tx) => {
    const [grant] = await tx
      .insert(mcpGrants)
      .values({
        userId: input.userId,
        clientId: input.client.id,
        scope: MCP_SCOPE,
        resource: input.resource,
        createdAt: now,
        lastUsedAt: now,
      })
      .returning({ id: mcpGrants.id });
    if (!grant) throw new Error('No se pudo crear la autorización.');
    await tx.insert(mcpAuthCodes).values({
      codeHash: sha256Hex(code),
      grantId: grant.id,
      redirectUri: input.params.redirect_uri,
      codeChallenge: input.params.code_challenge ?? '',
      expiresAt: new Date(now.getTime() + AUTH_CODE_TTL_S * 1000),
      createdAt: now,
    });
  });
  return code;
}

// ── Tokens ─────────────────────────────────────────────────────────────────

export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

async function issueTokens(tx: Executor, grantId: string, now: Date): Promise<TokenResponse> {
  const access = randomToken();
  const refresh = randomToken();
  await tx.insert(mcpTokens).values([
    {
      tokenHash: sha256Hex(access),
      grantId,
      kind: 'access',
      expiresAt: new Date(now.getTime() + ACCESS_TOKEN_TTL_S * 1000),
      createdAt: now,
    },
    {
      tokenHash: sha256Hex(refresh),
      grantId,
      kind: 'refresh',
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_S * 1000),
      createdAt: now,
    },
  ]);
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_TOKEN_TTL_S,
    refresh_token: refresh,
    scope: MCP_SCOPE,
  };
}

export const TokenRequest = z.object({
  grant_type: z.string().max(100),
  code: z.string().max(200).optional(),
  redirect_uri: z.string().max(2000).optional(),
  client_id: z.string().max(200).optional(),
  code_verifier: z.string().max(200).optional(),
  refresh_token: z.string().max(200).optional(),
  resource: z.string().max(2000).optional(),
});

function pkceMatches(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const computed = Buffer.from(createHash('sha256').update(verifier).digest('base64url'));
  const expected = Buffer.from(challenge);
  return computed.length === expected.length && timingSafeEqual(computed, expected);
}

export async function exchangeToken(
  db: Database,
  input: z.output<typeof TokenRequest>,
  resource: string,
  now: Date,
): Promise<TokenResponse> {
  if (input.resource !== undefined && !sameResource(input.resource, resource)) {
    throw new OAuthError('invalid_target', 'Este servidor solo protege su endpoint /mcp.');
  }
  if (input.grant_type === 'authorization_code') return exchangeCode(db, input, now);
  if (input.grant_type === 'refresh_token') return refresh(db, input, now);
  throw new OAuthError('unsupported_grant_type', 'grant_type no soportado.');
}

async function exchangeCode(
  db: Database,
  input: z.output<typeof TokenRequest>,
  now: Date,
): Promise<TokenResponse> {
  if (!input.code || !input.code_verifier || !input.redirect_uri || !input.client_id) {
    throw new OAuthError(
      'invalid_request',
      'Faltan code, code_verifier, redirect_uri o client_id.',
    );
  }
  const { code, code_verifier: verifier, redirect_uri: redirectUri, client_id: clientId } = input;
  return db.transaction(async (tx) => {
    // Un solo uso: el código se borra al canjearlo, salga bien o mal.
    const [row] = await tx
      .delete(mcpAuthCodes)
      .where(eq(mcpAuthCodes.codeHash, sha256Hex(code)))
      .returning();
    const invalid = new OAuthError('invalid_grant', 'Código inválido, caducado o ya usado.');
    if (!row || row.expiresAt.getTime() <= now.getTime()) throw invalid;
    const [grant] = await tx.select().from(mcpGrants).where(eq(mcpGrants.id, row.grantId)).limit(1);
    if (!grant || grant.revokedAt !== null || grant.clientId !== clientId) throw invalid;
    if (row.redirectUri !== redirectUri) throw invalid;
    if (!pkceMatches(verifier, row.codeChallenge)) throw invalid;
    return issueTokens(tx, grant.id, now);
  });
}

async function refresh(
  db: Database,
  input: z.output<typeof TokenRequest>,
  now: Date,
): Promise<TokenResponse> {
  if (!input.refresh_token) throw new OAuthError('invalid_request', 'Falta refresh_token.');
  const tokenHash = sha256Hex(input.refresh_token);
  const invalid = new OAuthError('invalid_grant', 'Refresh token inválido o caducado.');
  // Fuera de la transacción: si detectamos reutilización, la revocación debe persistir.
  const [row] = await db
    .select()
    .from(mcpTokens)
    .where(and(eq(mcpTokens.tokenHash, tokenHash), eq(mcpTokens.kind, 'refresh')))
    .limit(1);
  if (!row) throw invalid;
  if (row.usedAt !== null) {
    // Reutilización de un refresh ya rotado: alguien lo ha robado. Se corta el grant entero.
    await revokeGrantById(db, row.grantId, now);
    throw invalid;
  }
  if (row.expiresAt.getTime() <= now.getTime()) throw invalid;
  return db.transaction(async (tx) => {
    const [grant] = await tx.select().from(mcpGrants).where(eq(mcpGrants.id, row.grantId)).limit(1);
    if (!grant || grant.revokedAt !== null) throw invalid;
    if (input.client_id !== undefined && input.client_id !== grant.clientId) throw invalid;
    const used = await tx
      .update(mcpTokens)
      .set({ usedAt: now })
      .where(and(eq(mcpTokens.tokenHash, tokenHash), isNull(mcpTokens.usedAt)))
      .returning({ tokenHash: mcpTokens.tokenHash });
    if (used.length === 0) throw invalid;
    return issueTokens(tx, grant.id, now);
  });
}

// ── Validación del access token en /mcp ────────────────────────────────────

export interface McpPrincipal {
  userId: string;
  grantId: string;
  clientId: string;
  locale: 'es' | 'en';
  displayName: string;
  expiresAt: Date;
}

export async function principalForToken(
  db: Database,
  token: string,
  resource: string,
  now: Date,
): Promise<McpPrincipal | null> {
  const [row] = await db
    .select({
      grantId: mcpGrants.id,
      clientId: mcpGrants.clientId,
      resource: mcpGrants.resource,
      lastUsedAt: mcpGrants.lastUsedAt,
      userId: users.id,
      locale: users.locale,
      displayName: users.displayName,
      expiresAt: mcpTokens.expiresAt,
    })
    .from(mcpTokens)
    .innerJoin(mcpGrants, eq(mcpGrants.id, mcpTokens.grantId))
    .innerJoin(users, eq(users.id, mcpGrants.userId))
    .where(
      and(
        eq(mcpTokens.tokenHash, sha256Hex(token)),
        eq(mcpTokens.kind, 'access'),
        gt(mcpTokens.expiresAt, now),
        isNull(mcpGrants.revokedAt),
      ),
    )
    .limit(1);
  if (!row || !sameResource(row.resource, resource)) return null;
  if (now.getTime() - row.lastUsedAt.getTime() > 60_000) {
    await db.update(mcpGrants).set({ lastUsedAt: now }).where(eq(mcpGrants.id, row.grantId));
  }
  return {
    userId: row.userId,
    grantId: row.grantId,
    clientId: row.clientId,
    locale: row.locale,
    displayName: row.displayName,
    expiresAt: row.expiresAt,
  };
}

// ── Apps conectadas ────────────────────────────────────────────────────────

export async function listGrants(db: Database, userId: string) {
  // Solo los grants que llegaron a canjear su código (tienen tokens).
  const rows = await db
    .selectDistinctOn([mcpGrants.id], {
      id: mcpGrants.id,
      clientName: mcpClients.name,
      createdAt: mcpGrants.createdAt,
      lastUsedAt: mcpGrants.lastUsedAt,
    })
    .from(mcpGrants)
    .innerJoin(mcpClients, eq(mcpClients.id, mcpGrants.clientId))
    .innerJoin(mcpTokens, eq(mcpTokens.grantId, mcpGrants.id))
    .where(and(eq(mcpGrants.userId, userId), isNull(mcpGrants.revokedAt)))
    .orderBy(mcpGrants.id, desc(mcpGrants.createdAt));
  return rows.sort((a, b) => b.lastUsedAt.getTime() - a.lastUsedAt.getTime());
}

async function revokeGrantById(db: Executor, grantId: string, now: Date) {
  await db.update(mcpGrants).set({ revokedAt: now }).where(eq(mcpGrants.id, grantId));
  await db.delete(mcpTokens).where(eq(mcpTokens.grantId, grantId));
}

export async function revokeGrant(
  db: Database,
  userId: string,
  grantId: string,
  now: Date,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [grant] = await tx
      .select({ id: mcpGrants.id })
      .from(mcpGrants)
      .where(
        and(eq(mcpGrants.id, grantId), eq(mcpGrants.userId, userId), isNull(mcpGrants.revokedAt)),
      )
      .limit(1);
    if (!grant) return false;
    await revokeGrantById(tx, grant.id, now);
    return true;
  });
}

/** Limpieza periódica: códigos y tokens caducados. */
export async function sweepExpired(db: Database, now: Date): Promise<void> {
  await db.delete(mcpAuthCodes).where(lt(mcpAuthCodes.expiresAt, now));
  await db.delete(mcpTokens).where(lt(mcpTokens.expiresAt, now));
}
