/**
 * Catálogo de Meaning Tables: packs originales del repo (`@gme/content`) más los packs privados
 * de `CONTENT_PRIVATE_DIR` (`<dir>/<pack>/meaning-tables.json`, ver docs/04 D1).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentPack, ORIGINAL_PACKS } from '@gme/content';
import type { MeaningTableInfo } from '@gme/contracts';
import { type MeaningTable, validateMeaningTable } from '@gme/engine';
import type { z } from 'zod';

export interface CatalogTable extends MeaningTable {
  name: string;
  packId: string;
  packVersion: string;
  locale: string;
  source: string;
}

export interface MeaningDefaults {
  actions: string;
  descriptions: string;
  fourW: { who: string; what: string; where: string; why: string };
}

export interface MeaningCatalog {
  list(): z.input<typeof MeaningTableInfo>[];
  get(id: string): CatalogTable | undefined;
  /**
   * Tablas por defecto en el idioma del usuario: pack privado de ese idioma, si no el original
   * de ese idioma; los de otro idioma solo como último recurso (siguen pudiéndose elegir).
   */
  defaults(locale: 'es' | 'en'): MeaningDefaults;
  /** `{ packId: version }` de las tablas usadas en una jugada. */
  versionsFor(tableIds: readonly string[]): Record<string, string>;
}

export function buildCatalog(packs: readonly z.infer<typeof ContentPack>[]): MeaningCatalog {
  const tables = new Map<string, CatalogTable>();
  for (const pack of packs) {
    for (const table of pack.tables) {
      const entry: CatalogTable = {
        ...table,
        packId: pack.id,
        packVersion: pack.version,
        locale: pack.locale,
        source: pack.source,
      };
      validateMeaningTable(entry);
      if (tables.has(entry.id)) throw new Error(`Tabla duplicada en el catálogo: ${entry.id}`);
      tables.set(entry.id, entry);
    }
  }

  const byPack = (packId: string, suffix: string) =>
    tables.has(`${packId}.${suffix}`) ? `${packId}.${suffix}` : undefined;

  function defaultsFor(packId: string): MeaningDefaults | undefined {
    const actions = byPack(packId, 'actions');
    const descriptions = byPack(packId, 'descriptions');
    if (!actions || !descriptions) return undefined;
    return {
      actions,
      descriptions,
      fourW: {
        who: byPack(packId, 'elements.characters') ?? actions,
        what: actions,
        where: byPack(packId, 'elements.locations') ?? descriptions,
        why: actions,
      },
    };
  }

  return {
    list: () =>
      [...tables.values()].map((t) => ({
        id: t.id,
        packId: t.packId,
        name: t.name,
        family: t.family,
        locale: t.locale,
      })),
    get: (id) => tables.get(id),
    defaults(locale) {
      // Las palabras tienen que estar en el idioma de quien juega: un pack privado en inglés no
      // gana a las tablas originales en español.
      const sameLocale = packs.filter((p) => p.locale === locale);
      const otherLocale = packs.filter((p) => p.locale !== locale);
      const order = [
        ...sameLocale.filter((p) => p.source === 'private'),
        ...sameLocale.filter((p) => p.source !== 'private'),
        ...otherLocale.filter((p) => p.source === 'private'),
        ...otherLocale.filter((p) => p.source !== 'private'),
      ];
      for (const pack of order) {
        const found = defaultsFor(pack.id);
        if (found) return found;
      }
      throw new Error('No hay ninguna tabla de Actions/Descriptions en el catálogo.');
    },
    versionsFor(tableIds) {
      const versions: Record<string, string> = {};
      for (const id of tableIds) {
        const table = tables.get(id);
        if (table) versions[table.packId] = table.packVersion;
      }
      return versions;
    },
  };
}

/** Lee los packs privados; un pack inválido se ignora con aviso, no tumba el servidor. */
export function loadPrivatePacks(
  dir: string | null,
  warn: (message: string) => void,
): z.infer<typeof ContentPack>[] {
  if (!dir || !existsSync(dir)) return [];
  const packs: z.infer<typeof ContentPack>[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(dir, entry.name, 'meaning-tables.json');
    if (!existsSync(file)) continue;
    try {
      const pack = ContentPack.parse(JSON.parse(readFileSync(file, 'utf8')));
      packs.push({ ...pack, source: 'private' });
    } catch (error) {
      warn(`Pack privado inválido en ${file}: ${(error as Error).message}`);
    }
  }
  return packs;
}

export function loadCatalog(privateDir: string | null, warn: (m: string) => void): MeaningCatalog {
  return buildCatalog([...ORIGINAL_PACKS, ...loadPrivatePacks(privateDir, warn)]);
}
