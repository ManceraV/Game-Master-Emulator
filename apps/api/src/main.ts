/** Arranque: configuración → base de datos y migraciones → contenido → clave → HTTP. */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { idempotencyKeys, openDatabase } from '@gme/db';
import { lt } from 'drizzle-orm';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { loadCatalog } from './modules/content/catalog.ts';
import { discordProvider, googleProvider, type OAuthProvider } from './modules/identity/oauth.ts';
import { createSigner, loadOrCreateDevKey } from './modules/play/signer.ts';

const config = loadConfig(process.env, process.cwd());

const repoPrivateContent = resolve(import.meta.dirname, '../../../content-private');
const privateDir =
  config.contentPrivateDir ??
  (config.env !== 'production' && existsSync(repoPrivateContent) ? repoPrivateContent : null);

const database = await openDatabase(config.databaseUrl, {
  ...(config.migrationsDir && { migrationsFolder: config.migrationsDir }),
});
await database.migrate();

const signer = createSigner(config.signingKeyPem ?? loadOrCreateDevKey(config.devSigningKeyPath));

const redirect = (provider: string) =>
  new URL(`/api/v1/auth/${provider}/callback`, config.publicUrl).toString();
const oauth: Partial<Record<'google' | 'discord', OAuthProvider>> = {
  ...(config.google && { google: googleProvider(config.google, redirect('google')) }),
  ...(config.discord && { discord: discordProvider(config.discord, redirect('discord')) }),
};

const warnings: string[] = [];
const catalog = loadCatalog(privateDir, (m) => warnings.push(m));

const app = await buildApp({ config, db: database.db, signer, catalog, oauth });
for (const warning of warnings) app.log.warn(warning);
app.log.info(
  {
    env: config.env,
    database: database.driver,
    tables: catalog.list().length,
    privateContent: privateDir !== null,
    providers: Object.keys(oauth),
    devLogin: config.devLogin,
    push: config.push !== null,
    signingKey: signer.kid,
  },
  'Game Master Emulator listo',
);
if (!config.push && (process.env['VAPID_PRIVATE_KEY'] || process.env['VAPID_PRIVATE_KEY_FILE'])) {
  app.log.warn('VAPID_PRIVATE_KEY no es una clave válida: los avisos quedan apagados (docs/12).');
}
if (config.env !== 'production' && !config.signingKeyPem) {
  app.log.warn(
    'Clave de firma de desarrollo en .data/; en producción usa ORACLE_SIGNING_KEY_FILE.',
  );
}

// Las claves de idempotencia caducan a las 24 h.
const sweep = setInterval(
  () => {
    void database.db
      .delete(idempotencyKeys)
      .where(lt(idempotencyKeys.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)))
      .catch((error: unknown) => {
        app.log.error({ err: error }, 'limpieza de idempotencia');
      });
  },
  60 * 60 * 1000,
);
sweep.unref();

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'cerrando');
  clearInterval(sweep);
  await app.close();
  await database.close();
  process.exit(0);
};
process.once('SIGINT', () => {
  void shutdown('SIGINT');
});
process.once('SIGTERM', () => {
  void shutdown('SIGTERM');
});

await app.listen({ host: config.host, port: config.port });
