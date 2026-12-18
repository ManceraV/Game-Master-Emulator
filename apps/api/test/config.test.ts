import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPrivateKey } from 'node:crypto';
import { ConfigError, loadConfig, signingKeyFromSeed } from '../src/config.ts';

describe('Configuración', () => {
  it('desarrollo: PGlite local, cookies sin Secure y sin proveedores', () => {
    const config = loadConfig({}, '/repo/apps/api');
    expect(config.databaseUrl).toMatch(/^pglite:.*dev-db$/);
    expect(config.secureCookies).toBe(false);
    expect(config.google).toBeNull();
    expect(config.devLogin).toBe(false);
    expect(config.rateLimitPerMinute).toBe(600);
  });

  it('voz del GM: con clave y voz, ElevenLabs con turbo y el tope de Creator; sin ellas, nada', () => {
    expect(loadConfig({}, '/').voice).toBeNull();
    expect(loadConfig({ ELEVENLABS_API_KEY: 'k' }, '/').voice).toBeNull();
    expect(
      loadConfig(
        { ELEVENLABS_API_KEY: ' clave ', ELEVENLABS_VOICE_ID: 'qMcg3QC5gVYdQWvgdscG' },
        '/',
      ).voice,
    ).toEqual({
      provider: 'elevenlabs',
      apiKey: 'clave',
      voiceId: 'qMcg3QC5gVYdQWvgdscG',
      voices: {},
      model: 'eleven_v4_turbo',
      monthlyCredits: 121_000,
    });
    // Un valor raro no tumba el servicio: la voz se apaga o vuelve a su valor por defecto.
    const odd = loadConfig(
      {
        ELEVENLABS_API_KEY: 'clave',
        ELEVENLABS_VOICE_ID: 'no/vale',
        ELEVENLABS_MODEL: 'Raro!',
        TTS_MONTHLY_CREDITS: 'muchos',
      },
      '/',
    );
    expect(odd.voice).toBeNull();
    const fallback = loadConfig(
      {
        ELEVENLABS_API_KEY: 'clave',
        ELEVENLABS_VOICE_ID: 'voz12345',
        ELEVENLABS_MODEL: 'Raro!',
        TTS_MONTHLY_CREDITS: 'muchos',
      },
      '/',
    ).voice;
    expect(fallback?.model).toBe('eleven_v4_turbo');
    expect(fallback?.monthlyCredits).toBe(121_000);
  });

  it('avisos: con una clave válida, quién los manda; sin ella o con una rara, apagados', () => {
    const key = Buffer.alloc(32, 7);
    const PUBLIC_URL = 'https://gme.example';
    expect(loadConfig({}, '/').push).toBeNull();
    expect(loadConfig({ VAPID_PRIVATE_KEY: 'cualquier cosa' }, '/').push).toBeNull();
    // Como la genera Render (base64) y como la da `push:key` (con los signos de las URL).
    for (const text of [key.toString('base64'), ` ${key.toString('base64url')} `]) {
      expect(loadConfig({ VAPID_PRIVATE_KEY: text, PUBLIC_URL }, '/').push).toEqual({
        privateKey: key,
        subject: PUBLIC_URL,
      });
    }
    // Sin HTTPS no hay una dirección que sirva de remitente.
    expect(loadConfig({ VAPID_PRIVATE_KEY: key.toString('base64') }, '/').push?.subject).toBe(
      'mailto:dev@localhost',
    );
  });

  it('varias voces: una variable por tipo de personaje; las que no valen se ignoran', () => {
    const voice = loadConfig(
      {
        ELEVENLABS_API_KEY: 'clave',
        ELEVENLABS_VOICE_ID: 'narrador1',
        ELEVENLABS_VOICE_DEEP_MALE: ' vozgrave1 ',
        ELEVENLABS_VOICE_FEMALE: 'vozfemenina1',
        ELEVENLABS_VOICE_HIGH: 'no/vale',
        ELEVENLABS_DIALOGUE_MODEL: 'eleven_v4',
      },
      '/',
    ).voice;
    expect(voice?.voices).toEqual({ deepMale: 'vozgrave1', female: 'vozfemenina1' });
    expect(voice?.dialogueModel).toBe('eleven_v4');
  });

  it('imágenes: un servicio por cada clave; el elegido va primero, y la de la voz no basta', () => {
    expect(loadConfig({}, '/').images).toEqual({ services: [], monthlyLimit: 60 });
    const keys = {
      OPENAI_API_KEY: ' a ',
      GEMINI_API_KEY: 'b',
      ELEVENLABS_API_KEY: 'c',
      FAL_KEY: 'd',
      FAL_IMAGE_MODEL: 'fal-ai/z-image/turbo',
      GEMINI_IMAGE_MODEL: '../../otra?cosa',
    };
    expect(loadConfig(keys, '/').images.services).toEqual([
      { id: 'openai', apiKey: 'a' },
      { id: 'gemini', apiKey: 'b' },
      { id: 'fal', apiKey: 'd', model: 'fal-ai/z-image/turbo' },
    ]);
    const ids = (env: Record<string, string>) =>
      loadConfig({ ...keys, ...env }, '/').images.services.map((s) => s.id);
    expect(ids({ IMAGE_SERVICE: 'Gemini' })).toEqual(['gemini', 'openai', 'fal']);
    // Los créditos de ElevenLabs son los de la voz: hay que pedirlo a propósito.
    expect(ids({ IMAGE_SERVICE: 'elevenlabs' })).toEqual(['elevenlabs', 'openai', 'gemini', 'fal']);
    expect(ids({ ELEVENLABS_IMAGE_MODEL: 'gpt-image-2.6' })).toContain('elevenlabs');
    expect(ids({ IMAGE_SERVICE: 'midjourney' })).toEqual(['openai', 'gemini', 'fal']);
    // La clave de Higgsfield tiene dos partes, y sus modelos, hasta cuatro.
    const higgsfield = {
      HIGGSFIELD_API_KEY: 'id:secreto',
      HIGGSFIELD_IMAGE_MODEL: 'higgsfield-ai/soul/v2/standard',
    };
    expect(loadConfig(higgsfield, '/').images.services).toEqual([
      { id: 'higgsfield', apiKey: 'id:secreto', model: 'higgsfield-ai/soul/v2/standard' },
    ]);
  });

  it('imágenes: el tope del mes y un servidor que hable como OpenAI', () => {
    const images = (env: Record<string, string>) =>
      loadConfig({ OPENAI_API_KEY: 'a', ...env }, '/').images;
    expect(images({ IMAGE_MONTHLY_LIMIT: '0' }).monthlyLimit).toBe(0);
    expect(images({ IMAGE_MONTHLY_LIMIT: 'muchas' }).monthlyLimit).toBe(60);
    expect(images({ OPENAI_BASE_URL: 'http://localhost:9999/v1/' }).services[0]?.baseUrl).toBe(
      'http://localhost:9999/v1',
    );
    expect(images({ OPENAI_BASE_URL: 'ftp://x' }).services[0]).not.toHaveProperty('baseUrl');
  });

  it('GM en la web: con clave, Opus 5.5 a esfuerzo medio y 15 USD al mes; sin clave o con tope 0, nada', () => {
    expect(loadConfig({}, '/').gm).toBeNull();
    expect(loadConfig({ ANTHROPIC_API_KEY: ' k ' }, '/').gm).toEqual({
      apiKey: 'k',
      model: 'claude-opus-5-5',
      effort: 'medium',
      monthlyLimitMicros: 15_000_000,
    });
    expect(loadConfig({ ANTHROPIC_API_KEY: 'k', GM_MONTHLY_LIMIT_USD: '0' }, '/').gm).toBeNull();
    const custom = loadConfig(
      {
        ANTHROPIC_API_KEY: 'k',
        ANTHROPIC_BASE_URL: 'http://localhost:9999/',
        GM_MODEL: 'claude-sonnet-5-5',
        GM_EFFORT: 'High',
        GM_MONTHLY_LIMIT_USD: '7.5',
      },
      '/',
    ).gm;
    expect(custom).toEqual({
      apiKey: 'k',
      baseUrl: 'http://localhost:9999',
      model: 'claude-sonnet-5-5',
      effort: 'high',
      monthlyLimitMicros: 7_500_000,
    });
    // Un valor raro no tumba el servicio: se queda el de por defecto.
    const odd = loadConfig(
      {
        ANTHROPIC_API_KEY: 'k',
        GM_MODEL: 'gpt-5',
        GM_EFFORT: 'mucho',
        GM_MONTHLY_LIMIT_USD: '5000',
      },
      '/',
    ).gm;
    expect(odd).toMatchObject({
      model: 'claude-opus-5-5',
      effort: 'medium',
      monthlyLimitMicros: 15_000_000,
    });
  });

  it('producción: exige HTTPS, Postgres, clave de firma y al menos un proveedor', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', DEV_LOGIN: 'true' }, '/')).toThrow(
      ConfigError,
    );
    try {
      loadConfig({ NODE_ENV: 'production', DEV_LOGIN: 'true' }, '/');
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('DEV_LOGIN');
      expect(message).toContain('https');
      expect(message).toContain('Postgres');
      expect(message).toContain('ORACLE_SIGNING_KEY');
      expect(message).toContain('Google');
    }
  });

  it('lee los secretos de ficheros (Docker secrets)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gme-config-'));
    writeFileSync(join(dir, 'google'), 'secreto-google\n');
    writeFileSync(
      join(dir, 'key'),
      '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
    );
    writeFileSync(join(dir, 'db'), 'postgres://gme:pw@postgres:5432/gme');
    const config = loadConfig(
      {
        NODE_ENV: 'production',
        PUBLIC_URL: 'https://gme.example',
        GOOGLE_CLIENT_ID: 'id',
        GOOGLE_CLIENT_SECRET_FILE: join(dir, 'google'),
        ORACLE_SIGNING_KEY_FILE: join(dir, 'key'),
        DATABASE_URL_FILE: join(dir, 'db'),
      },
      '/',
    );
    expect(config.google).toEqual({ clientId: 'id', clientSecret: 'secreto-google' });
    expect(config.signingKeyPem).toContain('BEGIN PRIVATE KEY');
    expect(config.databaseUrl).toBe('postgres://gme:pw@postgres:5432/gme');
    expect(config.secureCookies).toBe(true);
    expect(config.devLogin).toBe(false);
  });

  it('Render: URL pública de RENDER_EXTERNAL_URL, clave derivada de un secreto y código de acceso', () => {
    const seed = 'q'.repeat(44);
    const config = loadConfig(
      {
        NODE_ENV: 'production',
        RENDER_EXTERNAL_URL: 'https://gme.onrender.com',
        DATABASE_URL: 'postgres://gme:pw@db.neon.tech/gme?sslmode=require',
        ORACLE_SIGNING_SEED: seed,
        ACCESS_CODE: 'un-codigo-largo-de-acceso',
      },
      '/',
    );
    expect(config.publicUrl.origin).toBe('https://gme.onrender.com');
    expect(config.secureCookies).toBe(true);
    expect(config.accessCode).toBe('un-codigo-largo-de-acceso');
    expect(config.google).toBeNull();
    // La misma semilla da siempre la misma clave Ed25519.
    expect(config.signingKeyPem).toBe(signingKeyFromSeed(seed));
    expect(createPrivateKey(config.signingKeyPem ?? '').asymmetricKeyType).toBe('ed25519');
    expect(signingKeyFromSeed('r'.repeat(44))).not.toBe(config.signingKeyPem);
  });

  it('rechaza un código de acceso o una semilla demasiado cortos', () => {
    expect(() => loadConfig({ ACCESS_CODE: 'corto' }, '/')).toThrow(ConfigError);
    expect(() => loadConfig({ ORACLE_SIGNING_SEED: 'corta' }, '/')).toThrow(ConfigError);
  });

  it('limpia espacios y comillas de DATABASE_URL y explica el error sin mostrar la contraseña', () => {
    const base = {
      NODE_ENV: 'production',
      PUBLIC_URL: 'https://gme.example',
      ORACLE_SIGNING_SEED: 's'.repeat(44),
      ACCESS_CODE: 'un-codigo-largo-de-acceso',
    };
    const url = 'postgresql://gme:secreto@ep-x.neon.tech/gme?sslmode=require';
    expect(loadConfig({ ...base, DATABASE_URL: `  '${url}'\n` }, '/').databaseUrl).toBe(url);

    const message = (env: Record<string, string>) => {
      try {
        loadConfig({ ...base, ...env }, '/');
        return '';
      } catch (error) {
        return (error as Error).message;
      }
    };
    expect(message({})).toContain('falta DATABASE_URL');
    const psql = message({ DATABASE_URL: `psql '${url}'` });
    expect(psql).toContain('empieza por «psql');
    expect(psql).not.toContain('secreto');
  });
});
