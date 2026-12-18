/**
 * Configuración por variables de entorno (docs/01-arquitectura.md §1.11).
 * Los secretos admiten la variante `*_FILE` para Docker secrets (`/run/secrets/...`).
 */
import { createHash, createPrivateKey } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import {
  IMAGE_SERVICES,
  ImageService,
  VOICE_ID,
  VOICE_TYPES,
  type VoiceType,
} from '@gme/contracts';
import { z } from 'zod';
import { parseVapidKey } from './modules/push/vapid.ts';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .default('false')
  .transform((v) => v === 'true' || v === '1');

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  /** Origen público (lo que ve el navegador): cookies, CSRF y redirect_uri de OAuth. */
  PUBLIC_URL: z.url().default('http://localhost:5173'),
  DATABASE_URL: z.string().default('pglite:.data/dev-db'),
  MIGRATIONS_DIR: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  DISCORD_CLIENT_ID: z.string().optional(),
  DISCORD_CLIENT_SECRET: z.string().optional(),
  /** Clave privada Ed25519 (PEM PKCS#8) con la que se firma el registro. */
  ORACLE_SIGNING_KEY: z.string().optional(),
  /**
   * Alternativa a la clave PEM: un secreto aleatorio (≥ 32 caracteres) del que se deriva la clave
   * Ed25519. Pensado para plataformas que generan secretos (Render `generateValue`).
   */
  ORACLE_SIGNING_SEED: z.string().min(32).optional(),
  /** Código de acceso compartido (≥ 12 caracteres): habilita «Entrar con código». */
  ACCESS_CODE: z.string().min(12).optional(),
  CONTENT_PRIVATE_DIR: z.string().optional(),
  WEB_DIST_DIR: z.string().optional(),
  /** Render lo pone con el commit desplegado: Ajustes lo muestra como versión. */
  RENDER_GIT_COMMIT: z.string().optional(),
  DEV_LOGIN: bool,
  /** Detrás de Caddy: confiar en X-Forwarded-* para la IP del cliente. */
  TRUST_PROXY: bool,
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** Peticiones por minuto e IP en toda la API (las rutas de OAuth tienen su propio límite). */
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(600),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /**
   * Voz del GM en el servidor (D15): sin clave o sin voz, la Mesa usa la del navegador. Un valor
   * raro no tumba el servicio: la voz queda apagada o con su valor por defecto.
   */
  ELEVENLABS_API_KEY: z.string().max(200).optional().catch(undefined),
  ELEVENLABS_VOICE_ID: z.string().regex(VOICE_ID).optional().catch(undefined),
  ELEVENLABS_MODEL: z
    .string()
    .regex(/^[a-z0-9_]{3,60}$/)
    .default('eleven_v4_turbo')
    .catch('eleven_v4_turbo'),
  /** Modelo para las narraciones a varias voces (D27); por defecto, el mismo si lo admite. */
  ELEVENLABS_DIALOGUE_MODEL: z
    .string()
    .regex(/^[a-z0-9_]{3,60}$/)
    .optional()
    .catch(undefined),
  /** Créditos de voz al mes (los del plan; Creator da 121 000). 0 apaga la voz del servidor. */
  TTS_MONTHLY_CREDITS: z.coerce.number().int().min(0).default(121_000).catch(121_000),
  /** Servicio de imágenes por defecto (D26); sin elegir, el primero con clave. */
  IMAGE_SERVICE: ImageService.optional().catch(undefined),
  /** Ilustraciones al mes entre todas las partidas. 0 las apaga. */
  IMAGE_MONTHLY_LIMIT: z.coerce.number().int().min(0).default(60).catch(60),
  /** Otro servidor que hable como la API de OpenAI (p. ej. uno propio). */
  OPENAI_BASE_URL: z
    .url({ protocol: /^https?$/ })
    .optional()
    .catch(undefined),
  /**
   * GM en la web (D37): Claude dirige desde la app con la clave de la API de Anthropic del dueño del
   * servicio. Sin clave no aparece. Un valor raro no tumba el servicio.
   */
  ANTHROPIC_API_KEY: z.string().max(300).optional().catch(undefined),
  /** Otro servidor que hable como la API de Anthropic (las pruebas usan uno falso). */
  ANTHROPIC_BASE_URL: z
    .url({ protocol: /^https?$/ })
    .optional()
    .catch(undefined),
  GM_MODEL: z
    .string()
    .regex(/^claude-[a-z0-9-]{3,60}$/)
    .default('claude-opus-5-5')
    .catch('claude-opus-5-5'),
  /** Cuánto piensa antes de contestar: más es mejor y más caro (docs/16). */
  GM_EFFORT: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).default('medium').catch('medium'),
  /**
   * Dólares al mes entre todas las partidas. 0 apaga el GM en la web. Hasta 2000: el gasto se
   * cuenta en millonésimas de dólar en una columna `integer`, que llega a unos 2147.
   */
  GM_MONTHLY_LIMIT_USD: z.coerce.number().min(0).max(2000).default(15).catch(15),
});

/** Variable con la voz de ElevenLabs de cada tipo de personaje (D27). */
export const VOICE_ENV: Readonly<Record<VoiceType, string>> = {
  male: 'ELEVENLABS_VOICE_MALE',
  deepMale: 'ELEVENLABS_VOICE_DEEP_MALE',
  oldMan: 'ELEVENLABS_VOICE_OLD_MAN',
  female: 'ELEVENLABS_VOICE_FEMALE',
  oldWoman: 'ELEVENLABS_VOICE_OLD_WOMAN',
  high: 'ELEVENLABS_VOICE_HIGH',
  creature: 'ELEVENLABS_VOICE_CREATURE',
};

function characterVoices(raw: RawEnv): Partial<Record<VoiceType, string>> {
  const voices: Partial<Record<VoiceType, string>> = {};
  for (const type of VOICE_TYPES) {
    const id = raw[VOICE_ENV[type]]?.trim();
    if (id && VOICE_ID.test(id)) voices[type] = id;
  }
  return voices;
}

/** Variables de cada servicio de imágenes: su clave y, si se quiere otro, su modelo (D26). */
const IMAGE_ENV: Readonly<Record<ImageService, { key: string; model: string }>> = {
  openai: { key: 'OPENAI_API_KEY', model: 'OPENAI_IMAGE_MODEL' },
  gemini: { key: 'GEMINI_API_KEY', model: 'GEMINI_IMAGE_MODEL' },
  elevenlabs: { key: 'ELEVENLABS_API_KEY', model: 'ELEVENLABS_IMAGE_MODEL' },
  flux: { key: 'BFL_API_KEY', model: 'BFL_IMAGE_MODEL' },
  xai: { key: 'XAI_API_KEY', model: 'XAI_IMAGE_MODEL' },
  ideogram: { key: 'IDEOGRAM_API_KEY', model: 'IDEOGRAM_IMAGE_MODEL' },
  fal: { key: 'FAL_KEY', model: 'FAL_IMAGE_MODEL' },
  replicate: { key: 'REPLICATE_API_TOKEN', model: 'REPLICATE_IMAGE_MODEL' },
  higgsfield: { key: 'HIGGSFIELD_API_KEY', model: 'HIGGSFIELD_IMAGE_MODEL' },
};
/** Un id de modelo (`dueño/nombre` en algunos); va en la URL, así que nada de `..` ni `?`. */
const IMAGE_MODEL = /^[A-Za-z0-9][\w-]*(\.\w[\w-]*)*(\/[A-Za-z0-9][\w-]*(\.\w[\w-]*)*){0,3}$/;

/** Un servicio de imágenes listo para usar. La clave nunca sale del servidor ni va a los logs. */
export interface ImageServiceConfig {
  id: ImageService;
  apiKey: string;
  /** Sin modelo, el que recomienda su adaptador. */
  model?: string;
  baseUrl?: string;
}
export interface ImagesConfig {
  /** Los que tienen clave; el primero es el de por defecto. */
  services: ImageServiceConfig[];
  monthlyLimit: number;
}

function imageServices(
  raw: RawEnv,
  wanted: ImageService | undefined,
  openaiUrl: string | undefined,
): ImageServiceConfig[] {
  const services: ImageServiceConfig[] = [];
  for (const id of IMAGE_SERVICES) {
    const names = IMAGE_ENV[id];
    const apiKey = secret(raw, names.key)?.trim();
    if (!apiKey) continue;
    const model = raw[names.model]?.trim();
    // Su clave ya está puesta para la voz: las imágenes gastan los mismos créditos, así que hay que
    // elegirlas a propósito.
    if (id === 'elevenlabs' && wanted !== id && !model) continue;
    services.push({
      id,
      apiKey,
      ...(model && IMAGE_MODEL.test(model) && { model }),
      ...(id === 'openai' && openaiUrl && { baseUrl: openaiUrl.replace(/\/+$/, '') }),
    });
  }
  return services.sort((a, b) => Number(b.id === wanted) - Number(a.id === wanted));
}

/** GM en la web (D37). La clave nunca sale del servidor ni va a los logs. */
export interface GmWebConfig {
  apiKey: string;
  baseUrl?: string;
  model: string;
  effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  /** Tope de gasto al mes, en millonésimas de dólar. */
  monthlyLimitMicros: number;
}

/** Voz del GM en el servidor (D15). La clave nunca sale del servidor ni va a los logs. */
export interface VoiceConfig {
  provider: 'elevenlabs';
  apiKey: string;
  /** La del narrador. */
  voiceId: string;
  /** Las de los personajes, por tipo (D27). Las campañas pueden poner las suyas. */
  voices: Partial<Record<VoiceType, string>>;
  model: string;
  /** Modelo para hablar a varias voces; sin él, el de siempre si lo admite. */
  dialogueModel?: string;
  monthlyCredits: number;
}

export interface OAuthClientConfig {
  clientId: string;
  clientSecret: string;
}

export interface Config {
  env: 'development' | 'test' | 'production';
  host: string;
  port: number;
  publicUrl: URL;
  /** `true` si el origen público es HTTPS: cookies `Secure` y prefijo `__Host-`. */
  secureCookies: boolean;
  databaseUrl: string;
  migrationsDir: string | undefined;
  google: OAuthClientConfig | null;
  discord: OAuthClientConfig | null;
  signingKeyPem: string | null;
  accessCode: string | null;
  /** Ruta donde guardar una clave de desarrollo si no hay ninguna configurada. */
  devSigningKeyPath: string;
  contentPrivateDir: string | null;
  webDistDir: string | null;
  /** Commit desplegado (7 caracteres), o `null` fuera de Render. */
  commit: string | null;
  devLogin: boolean;
  trustProxy: boolean;
  sessionTtlDays: number;
  rateLimitPerMinute: number;
  logLevel: z.infer<typeof Env>['LOG_LEVEL'];
  voice: VoiceConfig | null;
  images: ImagesConfig;
  push: PushConfig | null;
  gm: GmWebConfig | null;
}

/** Avisos en el celular (D34). La clave nunca sale del servidor ni va a los logs. */
export interface PushConfig {
  privateKey: Buffer;
  /** Quién manda los avisos, para el servicio que los entrega. */
  subject: string;
}

type RawEnv = Record<string, string | undefined>;

/** Lee `NAME` o, si no está, el fichero de `NAME_FILE`. */
function secret(env: RawEnv, name: string): string | undefined {
  const direct = env[name];
  if (direct !== undefined && direct !== '') return direct;
  const file = env[`${name}_FILE`];
  if (file === undefined || file === '') return undefined;
  return readFileSync(file, 'utf8').trim();
}

function oauth(id: string | undefined, secretValue: string | undefined): OAuthClientConfig | null {
  if (!id || !secretValue) return null;
  return { clientId: id, clientSecret: secretValue };
}

export class ConfigError extends Error {}

/** Quita espacios y comillas que se cuelan al pegar la URL en un panel (`'postgres://…'`). */
function cleanDatabaseUrl(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  const quoted = /^(['"])(.*)\1$/s.exec(trimmed);
  const url = (quoted?.[2] ?? trimmed).trim();
  return url === '' ? undefined : url;
}

/** Describe una DATABASE_URL incorrecta sin mostrar credenciales: solo lo que va antes de `://`. */
function describeDatabaseUrl(url: string): string {
  const scheme = url.includes('://') ? url.slice(0, url.indexOf('://')) : url.slice(0, 12);
  return scheme.replace(/[^\w .:+-]/g, '?');
}

/** Cabecera DER de una clave privada Ed25519 PKCS#8 (RFC 8410) seguida de la semilla de 32 bytes. */
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

/** Deriva una clave Ed25519 (PEM PKCS#8) estable a partir de un secreto aleatorio. */
export function signingKeyFromSeed(seed: string): string {
  const bytes = createHash('sha256').update(`gme-oracle-signing-seed/v1:${seed}`).digest();
  return createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, bytes]),
    format: 'der',
    type: 'pkcs8',
  }).export({ format: 'pem', type: 'pkcs8' });
}

export function loadConfig(raw: RawEnv, cwd: string): Config {
  const parsed = Env.safeParse({
    ...raw,
    // Render publica la URL del servicio en RENDER_EXTERNAL_URL.
    PUBLIC_URL: raw['PUBLIC_URL'] || raw['RENDER_EXTERNAL_URL'] || undefined,
    ORACLE_SIGNING_SEED: secret(raw, 'ORACLE_SIGNING_SEED'),
    ACCESS_CODE: secret(raw, 'ACCESS_CODE'),
    GOOGLE_CLIENT_SECRET: secret(raw, 'GOOGLE_CLIENT_SECRET'),
    DISCORD_CLIENT_SECRET: secret(raw, 'DISCORD_CLIENT_SECRET'),
    ORACLE_SIGNING_KEY: secret(raw, 'ORACLE_SIGNING_KEY'),
    DATABASE_URL: cleanDatabaseUrl(secret(raw, 'DATABASE_URL')),
    ELEVENLABS_API_KEY: secret(raw, 'ELEVENLABS_API_KEY')?.trim() || undefined,
    ELEVENLABS_VOICE_ID: raw['ELEVENLABS_VOICE_ID']?.trim() || undefined,
    ELEVENLABS_MODEL: raw['ELEVENLABS_MODEL']?.trim() || undefined,
    ELEVENLABS_DIALOGUE_MODEL: raw['ELEVENLABS_DIALOGUE_MODEL']?.trim() || undefined,
    IMAGE_SERVICE: raw['IMAGE_SERVICE']?.trim().toLowerCase() || undefined,
    IMAGE_MONTHLY_LIMIT: raw['IMAGE_MONTHLY_LIMIT']?.trim() || undefined,
    OPENAI_BASE_URL: raw['OPENAI_BASE_URL']?.trim() || undefined,
    ANTHROPIC_API_KEY: secret(raw, 'ANTHROPIC_API_KEY')?.trim() || undefined,
    ANTHROPIC_BASE_URL: raw['ANTHROPIC_BASE_URL']?.trim() || undefined,
    GM_MODEL: raw['GM_MODEL']?.trim() || undefined,
    GM_EFFORT: raw['GM_EFFORT']?.trim().toLowerCase() || undefined,
    GM_MONTHLY_LIMIT_USD: raw['GM_MONTHLY_LIMIT_USD']?.trim() || undefined,
  });
  if (!parsed.success) {
    throw new ConfigError(`Configuración inválida:\n${z.prettifyError(parsed.error)}`);
  }
  const e = parsed.data;
  const path = (p: string) => (isAbsolute(p) ? p : resolve(cwd, p));
  const publicUrl = new URL(e.PUBLIC_URL);
  // Una clave rara no tumba el servicio: los avisos quedan apagados.
  const pushKey = parseVapidKey(secret(raw, 'VAPID_PRIVATE_KEY')?.trim() ?? '');

  const config: Config = {
    env: e.NODE_ENV,
    host: e.HOST,
    port: e.PORT,
    publicUrl,
    secureCookies: publicUrl.protocol === 'https:',
    databaseUrl: e.DATABASE_URL.startsWith('pglite:.')
      ? `pglite:${path(e.DATABASE_URL.slice('pglite:'.length))}`
      : e.DATABASE_URL,
    migrationsDir: e.MIGRATIONS_DIR ? path(e.MIGRATIONS_DIR) : undefined,
    google: oauth(e.GOOGLE_CLIENT_ID, e.GOOGLE_CLIENT_SECRET),
    discord: oauth(e.DISCORD_CLIENT_ID, e.DISCORD_CLIENT_SECRET),
    signingKeyPem:
      e.ORACLE_SIGNING_KEY ??
      (e.ORACLE_SIGNING_SEED ? signingKeyFromSeed(e.ORACLE_SIGNING_SEED) : null),
    accessCode: e.ACCESS_CODE ?? null,
    devSigningKeyPath: path('.data/oracle-signing-key.pem'),
    contentPrivateDir: e.CONTENT_PRIVATE_DIR ? path(e.CONTENT_PRIVATE_DIR) : null,
    webDistDir: e.WEB_DIST_DIR ? path(e.WEB_DIST_DIR) : null,
    commit: e.RENDER_GIT_COMMIT?.trim().slice(0, 7) || null,
    devLogin: e.DEV_LOGIN && e.NODE_ENV !== 'production',
    trustProxy: e.TRUST_PROXY,
    sessionTtlDays: e.SESSION_TTL_DAYS,
    rateLimitPerMinute: e.RATE_LIMIT_PER_MINUTE,
    logLevel: e.LOG_LEVEL,
    voice:
      e.ELEVENLABS_API_KEY && e.ELEVENLABS_VOICE_ID
        ? {
            provider: 'elevenlabs',
            apiKey: e.ELEVENLABS_API_KEY,
            voiceId: e.ELEVENLABS_VOICE_ID,
            voices: characterVoices(raw),
            model: e.ELEVENLABS_MODEL,
            ...(e.ELEVENLABS_DIALOGUE_MODEL && { dialogueModel: e.ELEVENLABS_DIALOGUE_MODEL }),
            monthlyCredits: e.TTS_MONTHLY_CREDITS,
          }
        : null,
    images: {
      services: imageServices(raw, e.IMAGE_SERVICE, e.OPENAI_BASE_URL),
      monthlyLimit: e.IMAGE_MONTHLY_LIMIT,
    },
    push: pushKey && {
      privateKey: pushKey,
      // Apple rechaza los avisos si esto no es una dirección web o de correo de verdad.
      subject: publicUrl.protocol === 'https:' ? publicUrl.origin : 'mailto:dev@localhost',
    },
    gm:
      e.ANTHROPIC_API_KEY && e.GM_MONTHLY_LIMIT_USD > 0
        ? {
            apiKey: e.ANTHROPIC_API_KEY,
            ...(e.ANTHROPIC_BASE_URL && { baseUrl: e.ANTHROPIC_BASE_URL.replace(/\/+$/, '') }),
            model: e.GM_MODEL,
            effort: e.GM_EFFORT,
            monthlyLimitMicros: Math.round(e.GM_MONTHLY_LIMIT_USD * 1_000_000),
          }
        : null,
  };

  if (config.env === 'production') {
    const problems: string[] = [];
    if (e.DEV_LOGIN) problems.push('DEV_LOGIN no se permite en producción.');
    if (!config.secureCookies) problems.push('PUBLIC_URL debe ser https:// en producción.');
    if (raw['DATABASE_URL'] === undefined && raw['DATABASE_URL_FILE'] === undefined) {
      problems.push('Producción necesita Postgres: falta DATABASE_URL.');
    } else if (!/^postgres(ql)?:\/\//.test(config.databaseUrl)) {
      problems.push(
        `Producción necesita Postgres: DATABASE_URL debe empezar por postgresql:// y empieza por «${describeDatabaseUrl(config.databaseUrl)}».`,
      );
    }
    if (!config.signingKeyPem) {
      problems.push('Falta ORACLE_SIGNING_KEY(_FILE) u ORACLE_SIGNING_SEED(_FILE).');
    }
    if (!config.google && !config.discord && !config.accessCode) {
      problems.push('Configura Google, Discord o ACCESS_CODE.');
    }
    if (problems.length > 0) throw new ConfigError(problems.join('\n'));
  }
  return config;
}
