/**
 * Copias de seguridad (D28, docs/11): lo que se puede probar sin un Postgres aparte. La prueba
 * completa, con pg_dump, es infra/backup/test.sh y corre en CI.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { campaigns, type DatabaseHandle, openDatabase, sessions } from '../src/index.ts';
import { seedGame } from './backup-fixture.ts';

const folder = resolve(import.meta.dirname, '../../../infra/backup');
const read = (name: string) => readFileSync(resolve(folder, name), 'utf8');

describe('huella de la base', () => {
  let handle: DatabaseHandle;
  const rows = async <T>(query: string): Promise<T[]> => {
    const result: unknown = await handle.db.execute(sql.raw(query));
    return (result as { rows: T[] }).rows;
  };
  /** Lo mismo que psql con \gexec: ejecuta la consulta que devuelve la consulta. */
  const fingerprint = async () => {
    const [built] = await rows<{ string_agg: string }>(read('fingerprint.sql'));
    const found = await rows<{ tabla: string; filas: unknown; huella: unknown }>(
      built?.string_agg ?? '',
    );
    return new Map(found.map((r) => [r.tabla, `${String(r.filas)}|${String(r.huella)}`]));
  };

  beforeAll(async () => {
    handle = await openDatabase('pglite:memory');
    await handle.migrate();
    await seedGame(handle.db);
  });
  afterAll(() => handle.close());

  it('cuenta cada tabla, también las migraciones, menos las que la copia deja vacías', async () => {
    const found = await fingerprint();
    expect(found.get('public.campaigns')).toMatch(/^1\|-?\d+$/);
    expect(found.get('public.lists')).toBe('0|0');
    expect(found.has('drizzle.__drizzle_migrations')).toBe(true);
    const skipped = [...read('dump.sh').matchAll(/--exclude-table-data=(\S+)/g)].map((m) => m[1]);
    const all = await rows<{ tabla: string }>(
      "select 'public.' || tablename as tabla from pg_tables where schemaname = 'public'",
    );
    expect(all.map((r) => r.tabla).filter((name) => !found.has(name))).toEqual(
      expect.arrayContaining(skipped),
    );
    expect(found.size).toBe(all.length + 1 - skipped.length);
  });

  it('cambia si cambia un solo dato, y no por lo que no se copia', async () => {
    const before = await fingerprint();
    await handle.db.delete(sessions);
    expect(await fingerprint()).toEqual(before);
    await handle.db.update(campaigns).set({ title: 'Otra' });
    const after = await fingerprint();
    expect([...after].filter(([name, value]) => before.get(name) !== value)).toHaveLength(1);
    expect(after.get('public.campaigns')).not.toBe(before.get('public.campaigns'));
  });
});

describe('qué copias se retiran', () => {
  const script = resolve(folder, 'retention.mjs');
  let surplus: (names: readonly string[]) => string[];
  beforeAll(async () => {
    ({ surplus } = (await import(pathToFileURL(script).href)) as {
      surplus: (names: readonly string[]) => string[];
    });
  });
  const day = (offset: number) =>
    `copia-${new Date(Date.UTC(2026, 0, 1 + offset)).toISOString().slice(0, 10)}-0823`;

  it('tras un año quedan 7 diarias, 4 semanales y 6 mensuales', () => {
    // Como en la realidad: cada día llega una y se retiran las que sobran.
    let kept: string[] = [];
    for (let i = 0; i < 365; i += 1) {
      kept.push(day(i));
      const gone = new Set(surplus(kept));
      kept = kept.filter((name) => !gone.has(name));
    }
    expect(kept.map((name) => name.slice(6, 16))).toEqual([
      '2026-07-31',
      '2026-08-31',
      '2026-09-30',
      '2026-10-31',
      '2026-11-30',
      '2026-12-13',
      '2026-12-20',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
    ]);
  });

  it('del mismo día se queda la última, y no toca lo que no es una copia', () => {
    expect(
      surplus(['copia-2026-12-17-0823', 'copia-2026-12-17-1910', 'v1.0', 'copia-importante']),
    ).toEqual(['copia-2026-12-17-0823']);
  });

  it('si las copias se paran, no borra las últimas por viejas', () => {
    expect(surplus(['copia-2020-01-01-0823', 'copia-2020-01-02-0823'])).toEqual([]);
    expect(surplus([])).toEqual([]);
  });

  it('como la usa publish.sh: nombres por la entrada, los que sobran por la salida', () => {
    const input = 'copia-2026-12-17-0823\ncopia-2026-12-17-1910\n';
    expect(execFileSync(process.execPath, [script], { input, encoding: 'utf8' })).toBe(
      'copia-2026-12-17-0823\n',
    );
  });
});
