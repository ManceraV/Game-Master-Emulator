import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema.ts';

export type Schema = typeof schema;
export type Database = PgDatabase<PgQueryResultHKT, Schema>;
/** Transacción o base de datos: los repositorios aceptan ambas. */
export type Executor = Pick<Database, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;

export interface DatabaseHandle {
  db: Database;
  driver: 'postgres' | 'pglite';
  /** Aplica las migraciones pendientes (con bloqueo consultivo en Postgres). */
  migrate(): Promise<void>;
  close(): Promise<void>;
}

export interface OpenDatabaseOptions {
  /** Carpeta de migraciones; por defecto, la del paquete. */
  migrationsFolder?: string;
  /**
   * Solo para los tests sobre pglite-socket (`testing.ts`): una sola conexión, que lee los tipos
   * propios (los enum) al conectar. PGlite es una sola sesión y no aguanta dos conexiones a la vez.
   */
  singleConnection?: boolean;
}

const DEFAULT_MIGRATIONS = resolve(import.meta.dirname, '../migrations');
const MIGRATION_LOCK = 7_263_746_300;

/**
 * `postgres://…` → Postgres (postgres.js). `pglite:memory` → PGlite en memoria (tests).
 * `pglite:<carpeta>` → PGlite persistente (desarrollo sin Docker).
 */
export async function openDatabase(
  url: string,
  options: OpenDatabaseOptions = {},
): Promise<DatabaseHandle> {
  const migrationsFolder = options.migrationsFolder ?? DEFAULT_MIGRATIONS;

  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
    const { default: postgres } = await import('postgres');
    const { drizzle } = await import('drizzle-orm/postgres-js');
    const client = postgres(url, {
      max: options.singleConnection ? 1 : 10,
      eager_types: options.singleConnection === true,
      onnotice: () => undefined,
    });
    const db = drizzle({ client, schema, casing: 'snake_case' });
    return {
      db,
      driver: 'postgres',
      async migrate() {
        const { migrate } = await import('drizzle-orm/postgres-js/migrator');
        await db.execute(sql`select pg_advisory_lock(${MIGRATION_LOCK})`);
        try {
          await migrate(db, { migrationsFolder });
        } finally {
          await db.execute(sql`select pg_advisory_unlock(${MIGRATION_LOCK})`);
        }
      },
      close: () => client.end(),
    };
  }

  if (url.startsWith('pglite:')) {
    const location = url.slice('pglite:'.length);
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const client = location === '' || location === 'memory' ? new PGlite() : new PGlite(location);
    const db = drizzle({ client, schema, casing: 'snake_case' });
    return {
      db,
      driver: 'pglite',
      async migrate() {
        const { migrate } = await import('drizzle-orm/pglite/migrator');
        await migrate(db, { migrationsFolder });
      },
      close: () => client.close(),
    };
  }

  throw new Error('DATABASE_URL debe empezar por postgres://, postgresql:// o pglite:.');
}

/**
 * Permite borrar filas de `oracle_events` dentro de la transacción actual (borrado de campaña o
 * de cuenta). Fuera de esto, el trigger rechaza UPDATE y DELETE.
 */
export async function allowPurge(tx: Executor): Promise<void> {
  await tx.execute(sql`select set_config('gme.allow_purge', 'on', true)`);
}
