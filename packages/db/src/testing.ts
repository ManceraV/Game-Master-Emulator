/**
 * La base de datos de los tests (D11). La elige `TEST_DATABASE_URL`:
 * - sin ella, PGlite en memoria dentro del proceso, como siempre: rápido y sin servicios;
 * - `postgres://…` o `postgresql://…`, un servidor Postgres y un usuario que pueda crear bases:
 *   cada base de prueba es una base nueva de ese servidor, con el driver de producción
 *   (postgres.js), que se borra al cerrar. Así corre en CI contra Postgres 17;
 * - `pglite-socket`, un PGlite propio detrás de un servidor TCP en 127.0.0.1, también con el
 *   driver de producción. Prueba ese camino en una máquina sin Postgres, pero no la concurrencia:
 *   PGlite es una sola sesión y atiende las consultas de una en una.
 *
 * Solo para tests: la app no lo importa y no entra en la imagen.
 */
import { randomBytes } from 'node:crypto';
import { type DatabaseHandle, type OpenDatabaseOptions, openDatabase } from './client.ts';

export type TestDatabaseKind = 'pglite' | 'pglite-socket' | 'postgres';

export interface TestDatabaseHandle extends DatabaseHandle {
  kind: TestDatabaseKind;
  /** Conexión de la base para abrir otra, como haría un segundo servidor; `null` con PGlite. */
  url: string | null;
}

/** Qué base dan los tests con este entorno. */
export function testDatabaseKind(env: NodeJS.ProcessEnv = process.env): TestDatabaseKind {
  const server = env['TEST_DATABASE_URL']?.trim() ?? '';
  if (server === '') return 'pglite';
  if (server === 'pglite-socket') return 'pglite-socket';
  if (server.startsWith('postgres://') || server.startsWith('postgresql://')) return 'postgres';
  throw new Error('TEST_DATABASE_URL debe ser postgres://…, postgresql://… o pglite-socket.');
}

/**
 * Una base solo para quien la abre, sin migrar (con `pglite-socket` llega ya migrada; ver
 * `overSocket`). `close()` la borra.
 */
export async function openTestDatabase(
  options: OpenDatabaseOptions = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<TestDatabaseHandle> {
  const kind = testDatabaseKind(env);
  if (kind === 'pglite') {
    return { ...(await openDatabase('pglite:memory', options)), kind, url: null };
  }
  if (kind === 'pglite-socket') return overSocket(options);
  return onServer(env['TEST_DATABASE_URL']?.trim() ?? '', options);
}

/**
 * `execute` devuelve las filas tal cual con postgres.js y dentro de `rows` con PGlite: así las
 * pruebas que leen SQL a mano valen con los dos drivers.
 */
export function rowsOf<T>(result: unknown): T[] {
  return Array.isArray(result) ? (result as T[]) : (result as { rows: T[] }).rows;
}

async function onServer(server: string, options: OpenDatabaseOptions): Promise<TestDatabaseHandle> {
  const { default: postgres } = await import('postgres');
  // Sin comillas ni mayúsculas: el nombre sale de aquí y no de fuera.
  const name = `gme_test_${randomBytes(6).toString('hex')}`;
  const admin = async (statement: string) => {
    const sql = postgres(server, { max: 1, onnotice: () => undefined });
    try {
      await sql.unsafe(statement);
    } finally {
      await sql.end();
    }
  };
  await admin(`create database ${name}`);
  const url = new URL(server);
  url.pathname = `/${name}`;
  const handle = await openDatabase(url.href, options);
  return {
    ...handle,
    kind: 'postgres',
    url: url.href,
    async close() {
      try {
        await handle.close();
      } finally {
        // FORCE: si una prueba falló a medias y dejó conexiones abiertas, la base se borra igual.
        await admin(`drop database if exists ${name} with (force)`);
      }
    },
  };
}

/**
 * pglite-socket reparte los mensajes de varias conexiones sobre la única sesión de PGlite, pero
 * postgres.js manda cada consulta en dos tandas (Parse y, tras la respuesta, Bind) y lo que se cuela
 * en medio, aunque sea el saludo de otra conexión, borra la sentencia a medias. Por eso aquí el
 * pool tiene una sola conexión, y lee los tipos (los enum) al conectar en vez de abrir otra para
 * eso; y por eso la base llega ya migrada: al conectar, los tipos tienen que existir.
 */
async function overSocket(options: OpenDatabaseOptions): Promise<TestDatabaseHandle> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0, maxConnections: 4 });
  await server.start();
  const url = `postgres://postgres@${server.getServerConn()}/postgres`;
  const single = { ...options, singleConnection: true };
  const setup = await openDatabase(url, single);
  try {
    await setup.migrate();
  } finally {
    await setup.close();
  }
  const handle = await openDatabase(url, single);
  return {
    ...handle,
    kind: 'pglite-socket',
    url,
    async close() {
      try {
        await handle.close();
      } finally {
        await server.stop();
        await db.close();
      }
    },
  };
}
