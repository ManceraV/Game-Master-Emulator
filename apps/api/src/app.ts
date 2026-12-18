/**
 * Composición de la API (docs/01 §1.6): un monolito modular con REST, auth y la SPA. En la fase 2
 * se monta aquí también el adaptador MCP sobre los mismos casos de uso.
 */
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import { API_PREFIX } from '@gme/contracts';
import type { Database } from '@gme/db';
import { cryptoRng, ENGINE_VERSION, type Rng } from '@gme/engine';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { Config } from './config.ts';
import { endpointRegistrar, type EndpointDeps } from './http/endpoint.ts';
import { registerErrorHandler } from './http/errors.ts';
import { registerSecurity } from './http/security.ts';
import { readWebBuild, registerSpa } from './http/spa.ts';
import { registerSharingRoutes } from './modules/campaigns/members-routes.ts';
import { registerBookRoutes } from './modules/books/routes.ts';
import { registerCampaignRoutes } from './modules/campaigns/routes.ts';
import type { MeaningCatalog } from './modules/content/catalog.ts';
import { registerChronicleRoutes } from './modules/chronicle/routes.ts';
import { registerContentRoutes } from './modules/content/routes.ts';
import { anthropicModel, type GmModel } from './modules/gm-web/model.ts';
import { registerGmWebRoutes } from './modules/gm-web/routes.ts';
import { createGmWebService } from './modules/gm-web/service.ts';
import type { OAuthProvider, ProviderId } from './modules/identity/oauth.ts';
import type { ImageProvider } from './modules/images/provider.ts';
import { fetchRemoteImage } from './modules/images/remote.ts';
import { imageProviders } from './modules/images/services.ts';
import { registerImageRoutes } from './modules/images/routes.ts';
import { createPortraitsService } from './modules/images/portraits.ts';
import { createImagesService } from './modules/images/service.ts';
import { createStudio } from './modules/images/studio.ts';
import { registerIdentityRoutes, sessionAuthenticator } from './modules/identity/routes.ts';
import { registerJournalRoutes } from './modules/journal/routes.ts';
import { LiveHub } from './modules/live/hub.ts';
import { registerLiveRoutes } from './modules/live/routes.ts';
import { type McpDeps, registerMcpRoutes } from './modules/mcp/routes.ts';
import { registerPlayRoutes } from './modules/play/routes.ts';
import type { PlayDeps } from './modules/play/service.ts';
import { registerTorRoutes } from './modules/tor/routes.ts';
import type { OracleSigner } from './modules/play/signer.ts';
import { registerPushRoutes } from './modules/push/routes.ts';
import { createSender, type PushFetch } from './modules/push/send.ts';
import { createPushService } from './modules/push/service.ts';
import { createVapid } from './modules/push/vapid.ts';
import { elevenLabsProvider, type TtsProvider } from './modules/voice/provider.ts';
import { registerVoiceRoutes } from './modules/voice/routes.ts';
import { createVoiceService } from './modules/voice/service.ts';

export interface AppDeps {
  config: Config;
  db: Database;
  signer: OracleSigner;
  catalog: MeaningCatalog;
  oauth: Partial<Record<ProviderId, OAuthProvider>>;
  /** RNG del servidor. Por defecto, criptográfico; los tests inyectan uno con semilla. */
  rng?: () => Rng;
  now?: () => Date;
  logger?: boolean;
  /** Voz del GM en el servidor (D15). Por defecto, la de `config.voice`; los tests inyectan una falsa. */
  voiceProvider?: TtsProvider | null;
  /** Servicios de imágenes (D26). Por defecto, los de `config.images`; los tests inyectan falsos. */
  imageProviders?: readonly ImageProvider[];
  /** Baja las imágenes que trae Claude (D32). Los tests no salen a internet. */
  fetchImage?: (url: string) => Promise<Uint8Array>;
  /** Avisos (D34). Los tests ponen un servicio de mentira y no esperan a que se junten. */
  push?: { fetch: PushFetch; gatherMs: number };
  /** GM en la web (D37). Por defecto, Claude con `config.gm`; los tests ponen uno de mentira. */
  gmModel?: GmModel | null;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps;
  const now = deps.now ?? (() => new Date());
  const rng = deps.rng ?? cryptoRng;

  const app = Fastify({
    trustProxy: config.trustProxy,
    bodyLimit: 256 * 1024,
    logger:
      deps.logger === false
        ? false
        : {
            level: config.logLevel,
            // Sin PII: ni cookies, ni IPs, ni la query (puede llevar el código OAuth), ni el token
            // de una invitación (`/join/<token>`, D14).
            serializers: {
              req: (req: { method: string; url: string; id: string }) => ({
                id: req.id,
                method: req.method,
                url: (req.url.split('?')[0] ?? '').replace(/^\/join\/[^/]+/, '/join/***'),
              }),
            },
            redact: ['req.headers.cookie', 'req.headers.authorization'],
          },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandler(app);

  await app.register(cookie);
  await app.register(rateLimit, { max: config.rateLimitPerMinute, timeWindow: '1 minute' });
  await registerSecurity(app, config);
  await app.register(swagger, {
    openapi: {
      info: { title: 'Game Master Emulator API', version: ENGINE_VERSION },
      servers: [{ url: config.publicUrl.origin }],
    },
    transform: jsonSchemaTransform,
  });

  const authenticate = sessionAuthenticator({ config, db: deps.db, oauth: deps.oauth, now });
  const live = new LiveHub();
  const endpointDeps: EndpointDeps = { db: deps.db, authenticate, live };
  const push = createPushService({
    db: deps.db,
    sender: config.push
      ? createSender({
          vapid: createVapid(config.push, now),
          log: {
            warn: (details, message) => {
              app.log.warn(details, message);
            },
          },
          ...(deps.push && { fetch: deps.push.fetch }),
        })
      : null,
    isWatching: (campaignId, userId) => live.isWatching(campaignId, userId),
    now,
    log: {
      error: (details, message) => {
        app.log.error(details, message);
      },
    },
    ...(deps.push && { gatherMs: deps.push.gatherMs }),
  });
  const playDeps: PlayDeps = {
    db: deps.db,
    catalog: deps.catalog,
    signer: deps.signer,
    rng,
    now,
    onPlayed: push.played,
  };
  const studio = createStudio({
    db: deps.db,
    providers: deps.imageProviders ?? imageProviders(config.images),
    monthlyLimit: config.images.monthlyLimit,
    now,
    log: {
      warn: (details, message) => {
        app.log.warn(details, message);
      },
    },
    announce: (campaignId) => {
      live.publish(campaignId, { by: null });
    },
  });
  const images = createImagesService({ db: deps.db, studio, now, onReady: push.illustrated });
  const portraits = createPortraitsService({ db: deps.db, studio, now });
  const voice = createVoiceService({
    db: deps.db,
    provider:
      deps.voiceProvider !== undefined
        ? deps.voiceProvider
        : config.voice
          ? elevenLabsProvider(config.voice)
          : null,
    voices: config.voice?.voices ?? {},
    monthlyCredits: config.voice?.monthlyCredits ?? 0,
    now,
    log: {
      warn: (details, message) => {
        app.log.warn(details, message);
      },
    },
  });

  const fetchImage = deps.fetchImage ?? ((url: string) => fetchRemoteImage(url));
  const mcpDeps: McpDeps = { config, ...playDeps, voice, images, portraits, fetchImage, live };
  const gmWeb = createGmWebService({
    db: deps.db,
    config: config.gm,
    model: deps.gmModel !== undefined ? deps.gmModel : config.gm ? anthropicModel(config.gm) : null,
    mcp: mcpDeps,
    live,
    now,
    log: {
      info: (details, message) => {
        app.log.info(details, message);
      },
      warn: (details, message) => {
        app.log.warn(details, message);
      },
      error: (details, message) => {
        app.log.error(details, message);
      },
    },
  });
  await gmWeb.recover();

  const webBuild = readWebBuild(config.webDistDir);
  await app.register((api, _options, done) => {
    endpointRegistrar(api, endpointDeps)('health', () =>
      Promise.resolve({
        status: 'ok' as const,
        version: ENGINE_VERSION,
        commit: config.commit,
        build: webBuild,
      }),
    );
    registerIdentityRoutes(api, { config, db: deps.db, oauth: deps.oauth, now }, endpointDeps);
    registerCampaignRoutes(api, { db: deps.db, catalog: deps.catalog }, endpointDeps);
    registerSharingRoutes(api, { db: deps.db, now }, endpointDeps);
    registerPlayRoutes(api, playDeps, endpointDeps);
    registerTorRoutes(api, playDeps, endpointDeps);
    registerVoiceRoutes(api, { play: playDeps, voice }, endpointDeps);
    registerJournalRoutes(api, deps.db, endpointDeps);
    registerChronicleRoutes(api, { db: deps.db, now }, endpointDeps);
    registerImageRoutes(api, images, portraits, endpointDeps);
    registerContentRoutes(api, deps.catalog, endpointDeps);
    registerBookRoutes(api, { play: playDeps, images }, endpointDeps);
    registerMcpRoutes(api, mcpDeps, endpointDeps);
    registerGmWebRoutes(api, gmWeb, endpointDeps);
    registerLiveRoutes(api, { db: deps.db, hub: live }, endpointDeps);
    registerPushRoutes(api, { db: deps.db, push }, endpointDeps);
    api.get(`${API_PREFIX}/openapi.json`, { schema: { hide: true } }, () => app.swagger());
    done();
  });

  await registerSpa(app, config.webDistDir);
  return app;
}
