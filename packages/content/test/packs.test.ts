import { validateMeaningTable } from '@gme/engine';
import { describe, expect, it } from 'vitest';
import { ContentPack, LOCALES, ORIGINAL_PACKS, originalPack, tableName } from '../src/index.ts';

/** Sufijos de id que debe tener cada pack original, en este orden. */
const EXPECTED_TABLES = [
  'actions',
  'descriptions',
  'elements.characters',
  'elements.locations',
  'elements.objects',
  'elements.dungeon-descriptors',
  'elements.starship-descriptors',
  'elements.undead-descriptors',
];

const normalize = (word: string) => word.trim().toLocaleLowerCase();

describe('packs originales', () => {
  it('hay uno por idioma', () => {
    expect(ORIGINAL_PACKS.map((p) => p.id)).toEqual(['gme-core-es', 'gme-core-en']);
    for (const locale of LOCALES) expect(originalPack(locale)?.locale).toBe(locale);
  });

  for (const pack of ORIGINAL_PACKS) {
    describe(pack.id, () => {
      it('cumple el formato de pack', () => {
        expect(ContentPack.parse(pack)).toEqual(pack);
        expect(pack.source).toBe('original');
        expect(pack.version).toBe('1');
      });

      it('tiene las tablas esperadas con el esquema de ids', () => {
        expect(pack.tables.map((t) => t.id)).toEqual(EXPECTED_TABLES.map((s) => `${pack.id}.${s}`));
        for (const table of pack.tables) {
          const rest = table.id.slice(pack.id.length + 1);
          if (table.family === 'elements') {
            expect(rest).toMatch(/^elements\.[a-z0-9]+(-[a-z0-9]+)*$/);
            expect(table.columns).toHaveLength(1);
          } else {
            expect(rest).toBe(table.family);
            expect(table.columns).toHaveLength(2);
          }
          expect(table.name.trim()).not.toBe('');
        }
      });

      it.each(pack.tables.map((t) => [t.id, t] as const))(
        '%s es válida y sin duplicados',
        (_, table) => {
          expect(() => {
            validateMeaningTable(table);
          }).not.toThrow();
          table.columns.forEach((column, i) => {
            expect(column, `columna ${i + 1}`).toHaveLength(100);
            for (const word of column) {
              expect(word).toBe(word.trim());
              expect(word.length).toBeGreaterThan(0);
              expect(word).not.toMatch(/[,\n]/);
            }
            const seen = new Map<string, number>();
            const duplicates = column.filter((w) => {
              const n = (seen.get(normalize(w)) ?? 0) + 1;
              seen.set(normalize(w), n);
              return n > 1;
            });
            expect(duplicates, `columna ${i + 1}`).toEqual([]);
          });
        },
      );
    });
  }

  it('los dos idiomas tienen la misma estructura', () => {
    const shape = (p: ContentPack) =>
      p.tables.map((t) => [t.id.slice(p.id.length), t.family, t.columns.map((c) => c.length)]);
    const [es, en] = ORIGINAL_PACKS;
    expect(es && shape(es)).toEqual(en && shape(en));
  });
});

describe('tableName', () => {
  it('usa el nombre de los packs originales', () => {
    expect(tableName('gme-core-es.elements.undead-descriptors')).toBe('No muertos');
    expect(tableName('gme-core-en.actions')).toBe('Actions');
  });

  it('humaniza los ids de otros packs', () => {
    expect(tableName('mythic-2e.elements.visions-and-dreams')).toBe('Visions and dreams');
    expect(tableName('mi-pack.descriptions')).toBe('Descriptions');
    expect(tableName('')).toBe('');
  });
});
