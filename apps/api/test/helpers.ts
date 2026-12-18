import { generateKeyPairSync } from 'node:crypto';
import type { DatabaseHandle } from '@gme/db';
import { openTestDatabase } from '@gme/db/testing';
import { seededRng } from '@gme/engine';
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app.ts';
import { type Config, loadConfig } from '../src/config.ts';
import { buildCatalog, type MeaningCatalog } from '../src/modules/content/catalog.ts';
import type { OAuthIdentity, OAuthProvider, ProviderId } from '../src/modules/identity/oauth.ts';
import { createSigner, type OracleSigner } from '../src/modules/play/signer.ts';
import type { ImageProvider } from '../src/modules/images/provider.ts';
import type { PushFetch } from '../src/modules/push/send.ts';
import type { GmModel } from '../src/modules/gm-web/model.ts';
import type { TtsProvider } from '../src/modules/voice/provider.ts';

export const ORIGIN = 'http://localhost:5173';

const column = (prefix: string) => Array.from({ length: 100 }, (_, i) => `${prefix}${i + 1}`);

/** Pack sintético: los tests no dependen del contenido real. */
export const testCatalog = () =>
  buildCatalog([
    {
      id: 'test',
      name: 'Test',
      version: '1',
      locale: 'es',
      source: 'original',
      tables: [
        {
          id: 'test.actions',
          name: 'Acciones',
          family: 'actions',
          columns: [column('verbo'), column('tema')],
        },
        {
          id: 'test.descriptions',
          name: 'Descripciones',
          family: 'descriptions',
          columns: [column('adv'), column('adj')],
        },
        {
          id: 'test.elements.characters',
          name: 'Personajes',
          family: 'elements',
          columns: [column('pj')],
        },
        {
          id: 'test.elements.locations',
          name: 'Lugares',
          family: 'elements',
          columns: [column('lugar')],
        },
      ],
    },
  ]);

/** Proveedor OAuth falso: el `code` es el id de la cuenta en el proveedor. */
export function fakeProvider(id: ProviderId): OAuthProvider & { lastNonce: string | null } {
  const provider = {
    id,
    lastNonce: null as string | null,
    authorizationUrl({ state }: { state: string }) {
      return new URL(`https://${id}.example/authorize?state=${state}`);
    },
    identify({ code, nonce }: { code: string; nonce: string }): Promise<OAuthIdentity> {
      provider.lastNonce = nonce;
      if (code === 'fail') return Promise.reject(new Error('código inválido'));
      return Promise.resolve({
        provider: id,
        providerAccountId: code,
        email: `${code}@example.com`,
        displayName: `Usuario ${code}`,
        avatarUrl: null,
      });
    },
  };
  return provider;
}

export interface TestApp {
  app: FastifyInstance;
  handle: DatabaseHandle;
  config: Config;
  signer: OracleSigner;
  close(): Promise<void>;
}

export async function createTestApp(
  env: Record<string, string> = {},
  options: {
    catalog?: MeaningCatalog;
    voiceProvider?: TtsProvider | null;
    imageProviders?: readonly ImageProvider[];
    fetchImage?: (url: string) => Promise<Uint8Array>;
    push?: { fetch: PushFetch; gatherMs: number };
    now?: () => Date;
    gmModel?: GmModel | null;
  } = {},
): Promise<TestApp> {
  const config = loadConfig(
    { NODE_ENV: 'test', DEV_LOGIN: 'true', PUBLIC_URL: ORIGIN, ...env },
    '/',
  );
  // PGlite en memoria, o una base nueva en Postgres con TEST_DATABASE_URL (D11).
  const handle = await openTestDatabase();
  await handle.migrate();
  const pem = generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' });
  const signer = createSigner(pem);
  let seed = 1;
  const app = await buildApp({
    config,
    db: handle.db,
    signer,
    catalog: options.catalog ?? testCatalog(),
    oauth: { google: fakeProvider('google'), discord: fakeProvider('discord') },
    rng: () => seededRng(seed++),
    logger: false,
    ...(options.voiceProvider !== undefined && { voiceProvider: options.voiceProvider }),
    ...(options.imageProviders && { imageProviders: options.imageProviders }),
    ...(options.fetchImage && { fetchImage: options.fetchImage }),
    ...(options.push && { push: options.push }),
    ...(options.now && { now: options.now }),
    ...(options.gmModel !== undefined && { gmModel: options.gmModel }),
  });
  return {
    app,
    handle,
    config,
    signer,
    async close() {
      await app.close();
      await handle.close();
    },
  };
}

/** Cliente con cookie de sesión y `Origin` como lo mandaría el navegador. */
export class Client {
  cookie: string | null = null;
  private readonly app: FastifyInstance;

  constructor(app: FastifyInstance) {
    this.app = app;
  }

  async request(options: InjectOptions & { url: string }): Promise<LightMyRequestResponse> {
    const headers: Record<string, string> = {
      origin: ORIGIN,
      ...(options.headers as Record<string, string>),
    };
    if (this.cookie) headers['cookie'] = this.cookie;
    const response = await this.app.inject({ ...options, headers });
    const setCookie = response.cookies.find((c) => c.name.endsWith('gme_session'));
    if (setCookie) this.cookie = setCookie.value ? `${setCookie.name}=${setCookie.value}` : null;
    return response;
  }

  get = (url: string) => this.request({ method: 'GET', url });
  post = (url: string, payload: unknown = {}, headers: Record<string, string> = {}) =>
    this.request({ method: 'POST', url, payload: payload as Record<string, unknown>, headers });
  patch = (url: string, payload: unknown) =>
    this.request({ method: 'PATCH', url, payload: payload as Record<string, unknown> });
  delete = (url: string, payload?: unknown) =>
    this.request({
      method: 'DELETE',
      url,
      ...(payload !== undefined && { payload: payload as Record<string, unknown> }),
    });

  async json<T = Record<string, unknown>>(response: Promise<LightMyRequestResponse>): Promise<T> {
    const r = await response;
    return r.json<T>();
  }

  async devLogin(name: string): Promise<{ id: string }> {
    const response = await this.post('/api/v1/auth/dev-login', { name });
    if (response.statusCode !== 200)
      throw new Error(`dev-login ${response.statusCode}: ${response.body}`);
    return response.json<{ user: { id: string } }>().user;
  }
}

export const api = (path: string) => `/api/v1${path}`;
