import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  adventures,
  allowPurge,
  campaigns,
  type DatabaseHandle,
  oracleEvents,
  openDatabase,
  users,
} from '../src/index.ts';
import { openTestDatabase, rowsOf, testDatabaseKind } from '../src/testing.ts';

let handle: DatabaseHandle;
let adventureId: string;

beforeAll(async () => {
  handle = await openTestDatabase();
  await handle.migrate();
  const [user] = await handle.db.insert(users).values({ displayName: 'Ana' }).returning();
  if (!user) throw new Error('sin usuario');
  const [campaign] = await handle.db
    .insert(campaigns)
    .values({
      ownerId: user.id,
      title: 'La cripta',
      kind: 'oneShot',
      rpgSystem: 'D&D 5e',
      ruleSettings: {} as never,
    })
    .returning();
  if (!campaign) throw new Error('sin campaña');
  const [adventure] = await handle.db
    .insert(adventures)
    .values({ campaignId: campaign.id, number: 1, title: 'Aventura 1', chaosFactor: 5 })
    .returning();
  if (!adventure) throw new Error('sin aventura');
  adventureId = adventure.id;
  await handle.db.insert(oracleEvents).values({
    id: '00000000-0000-4000-8000-000000000001',
    adventureId,
    seq: 0,
    kind: 'dice',
    actorType: 'user',
    actorId: user.id,
    input: {},
    value: {},
    trace: [],
    rolls: [],
    rollSource: 'server',
    engineVersion: '0.1.0',
    contentVersions: {},
    hash: 'a'.repeat(64),
    signature: 'x',
    createdAt: new Date(),
  });
});

afterAll(async () => {
  await handle.close();
});

describe('Migraciones y registro solo de inserción', () => {
  it('crea las tablas con nombres snake_case', async () => {
    const result = await handle.db.execute(
      sql`select column_name from information_schema.columns where table_name = 'oracle_events'`,
    );
    const columns = rowsOf<{ column_name: string }>(result).map((r) => r.column_name);
    expect(columns).toEqual(expect.arrayContaining(['adventure_id', 'prev_hash', 'retcon_of']));
  });

  it('rechaza UPDATE y DELETE sobre oracle_events', async () => {
    await expect(
      handle.db.update(oracleEvents).set({ signature: 'y' }).where(eq(oracleEvents.seq, 0)),
    ).rejects.toThrow();
    await expect(handle.db.delete(oracleEvents)).rejects.toThrow();
    await expect(handle.db.execute(sql`truncate oracle_events`)).rejects.toThrow();
  });

  it('permite purgar solo dentro de una transacción con allowPurge', async () => {
    await expect(
      handle.db.transaction(async (tx) => {
        await tx.delete(adventures).where(eq(adventures.id, adventureId));
      }),
    ).rejects.toThrow();
    await handle.db.transaction(async (tx) => {
      await allowPurge(tx);
      await tx.delete(adventures).where(eq(adventures.id, adventureId));
    });
    expect(await handle.db.select().from(oracleEvents)).toEqual([]);
    // La marca es local a la transacción: fuera de ella el trigger vuelve a bloquear.
    const result = await handle.db.execute(
      sql`select current_setting('gme.allow_purge', true) as purge`,
    );
    expect(rowsOf<{ purge: string | null }>(result)[0]?.purge ?? '').not.toBe('on');
  });
});

// Solo con Postgres de verdad (CI): PGlite es una sola sesión y no tiene con quién competir.
describe.runIf(testDatabaseKind() === 'postgres')('Migraciones al arrancar dos servidores', () => {
  it('migran una sola vez, uno detrás del otro, y sueltan el bloqueo', async () => {
    const journal = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../migrations/meta/_journal.json'), 'utf8'),
    ) as { entries: unknown[] };
    const fresh = await openTestDatabase();
    try {
      const other = await openDatabase(fresh.url ?? '');
      try {
        await Promise.all([fresh.migrate(), other.migrate()]);
        const count = async (query: ReturnType<typeof sql>) =>
          rowsOf<{ n: number }>(await fresh.db.execute(query))[0]?.n;
        expect(await count(sql`select count(*)::int as n from drizzle.__drizzle_migrations`)).toBe(
          journal.entries.length,
        );
        // El bloqueo es de la sesión: si se soltara por otra conexión del pool, seguiría tomado y
        // el siguiente despliegue se quedaría esperando al migrar.
        expect(
          await count(sql`select count(*)::int as n from pg_locks where locktype = 'advisory'
            and database = (select oid from pg_database where datname = current_database())`),
        ).toBe(0);
      } finally {
        await other.close();
      }
    } finally {
      await fresh.close();
    }
  });
});
