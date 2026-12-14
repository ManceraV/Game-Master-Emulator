/**
 * Login con Google (OIDC) y Discord (OAuth 2.0), ambos con PKCE y `state` (docs/01 §1.8.3).
 * Los tokens de los proveedores no se guardan: solo se usan para leer la identidad.
 */
import { Discord, Google } from 'arctic';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import type { OAuthClientConfig } from '../../config.ts';

export type ProviderId = 'google' | 'discord';

export interface OAuthIdentity {
  provider: ProviderId;
  providerAccountId: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
}

export interface OAuthProvider {
  id: ProviderId;
  authorizationUrl(input: { state: string; codeVerifier: string; nonce: string }): URL;
  /** Canjea el código y devuelve la identidad verificada. */
  identify(input: { code: string; codeVerifier: string; nonce: string }): Promise<OAuthIdentity>;
}

export class OAuthIdentityError extends Error {}

const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

const GoogleClaims = z.object({
  sub: z.string().min(1),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  name: z.string().optional(),
  picture: z.string().optional(),
  nonce: z.string().optional(),
});

export function googleProvider(config: OAuthClientConfig, redirectUri: string): OAuthProvider {
  const client = new Google(config.clientId, config.clientSecret, redirectUri);
  return {
    id: 'google',
    authorizationUrl({ state, codeVerifier, nonce }) {
      const url = client.createAuthorizationURL(state, codeVerifier, [
        'openid',
        'email',
        'profile',
      ]);
      url.searchParams.set('nonce', nonce);
      url.searchParams.set('prompt', 'select_account');
      return url;
    },
    async identify({ code, codeVerifier, nonce }) {
      const tokens = await client.validateAuthorizationCode(code, codeVerifier);
      // Firma, emisor, audiencia, caducidad y nonce del id_token.
      const { payload } = await jwtVerify(tokens.idToken(), googleJwks, {
        issuer: GOOGLE_ISSUERS,
        audience: config.clientId,
      });
      const claims = GoogleClaims.parse(payload);
      if (claims.nonce !== nonce)
        throw new OAuthIdentityError('El nonce del id_token no coincide.');
      return {
        provider: 'google',
        providerAccountId: claims.sub,
        email: claims.email_verified === true ? (claims.email ?? null) : null,
        displayName: claims.name ?? claims.email?.split('@')[0] ?? 'Jugador',
        avatarUrl: claims.picture ?? null,
      };
    },
  };
}

const DiscordUser = z.object({
  id: z.string().min(1),
  username: z.string(),
  global_name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  verified: z.boolean().optional(),
  avatar: z.string().nullable().optional(),
});

export function discordProvider(
  config: OAuthClientConfig,
  redirectUri: string,
  fetchImpl: typeof fetch = fetch,
): OAuthProvider {
  const client = new Discord(config.clientId, config.clientSecret, redirectUri);
  return {
    id: 'discord',
    authorizationUrl({ state, codeVerifier }) {
      return client.createAuthorizationURL(state, codeVerifier, ['identify', 'email']);
    },
    async identify({ code, codeVerifier }) {
      const tokens = await client.validateAuthorizationCode(code, codeVerifier);
      const response = await fetchImpl('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${tokens.accessToken()}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new OAuthIdentityError(`Discord respondió ${response.status}.`);
      const user = DiscordUser.parse(await response.json());
      return {
        provider: 'discord',
        providerAccountId: user.id,
        email: user.verified === true ? (user.email ?? null) : null,
        displayName: user.global_name ?? user.username,
        avatarUrl: user.avatar
          ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png`
          : null,
      };
    },
  };
}
