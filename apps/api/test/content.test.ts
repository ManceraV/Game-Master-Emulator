import { ORIGINAL_PACKS } from '@gme/content';
import type { MeaningTablesResponse } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { buildCatalog } from '../src/modules/content/catalog.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';

/** Con los packs originales reales (es y en), sin pack privado. */
let t: TestApp;
let client: Client;

beforeAll(async () => {
  t = await createTestApp({}, { catalog: buildCatalog(ORIGINAL_PACKS) });
  client = new Client(t.app);
  await client.devLogin('Jugadora');
});
afterAll(() => t.close());

describe('Packs originales', () => {
  it('sin pack privado, las tablas por defecto son las del idioma del usuario', async () => {
    const body = await client.json<z.infer<typeof MeaningTablesResponse>>(
      client.get(api('/content/meaning-tables')),
    );
    expect(body.defaults.actions).toBe('gme-core-es.actions');
    expect(body.defaults.descriptions).toBe('gme-core-es.descriptions');
    expect(body.tables.some((table) => table.packId === 'gme-core-en')).toBe(true);
  });

  it('un pack privado en otro idioma no gana a las tablas del idioma del usuario', () => {
    const en = ORIGINAL_PACKS.find((p) => p.id === 'gme-core-en');
    if (!en) throw new Error('falta gme-core-en');
    const privateEn = {
      ...en,
      id: 'libro-en',
      source: 'private' as const,
      tables: en.tables.map((table) => ({
        ...table,
        id: table.id.replace('gme-core-en.', 'libro-en.'),
      })),
    };
    const catalog = buildCatalog([...ORIGINAL_PACKS, privateEn]);
    // En español, las palabras salen en español aunque haya un libro privado en inglés.
    expect(catalog.defaults('es').actions).toBe('gme-core-es.actions');
    expect(catalog.defaults('es').descriptions).toBe('gme-core-es.descriptions');
    // En inglés, el pack privado del mismo idioma sigue teniendo preferencia.
    expect(catalog.defaults('en').actions).toBe('libro-en.actions');
    // Y sigue en el catálogo para quien lo quiera elegir.
    expect(catalog.get('libro-en.actions')).toBeDefined();
  });

  it('las tablas sugeridas por género salen solo del pack del idioma del usuario', async () => {
    const created = await client.post(api('/campaigns'), {
      kind: 'oneShot',
      title: 'Noche en la cripta',
      rpgSystem: 'Otro',
      genres: ['horror'],
    });
    expect(created.statusCode).toBe(201);
    const { campaign } = created.json<{ campaign: { suggestedMeaningTables: string[] } }>();
    expect(campaign.suggestedMeaningTables.length).toBeGreaterThan(0);
    for (const id of campaign.suggestedMeaningTables) expect(id).toMatch(/^gme-core-es\./);
  });
});
