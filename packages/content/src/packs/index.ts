import type { Locale } from '../locale.ts';
import { PACK_EN } from './en.ts';
import { PACK_ES } from './es.ts';
import type { ContentPack } from './schema.ts';

export { ContentPack, PackTable } from './schema.ts';

/** Packs con contenido original del repo (uno por idioma). */
export const ORIGINAL_PACKS: readonly ContentPack[] = [PACK_ES, PACK_EN];

export function originalPack(locale: Locale): ContentPack | undefined {
  return ORIGINAL_PACKS.find((p) => p.locale === locale);
}

const TABLE_NAMES = new Map(ORIGINAL_PACKS.flatMap((p) => p.tables.map((t) => [t.id, t.name])));

/**
 * Nombre legible de una Meaning Table a partir de su id. Para tablas que no están en los packs
 * originales (pack privado o de usuario) se deriva del último segmento: `…elements.undead-descriptors`
 * → "Undead descriptors".
 */
export function tableName(tableId: string): string {
  const known = TABLE_NAMES.get(tableId);
  if (known !== undefined) return known;
  const slug = tableId.split('.').at(-1) ?? tableId;
  const text = slug.replace(/[-_]+/g, ' ').trim();
  return text.length === 0 ? tableId : text.charAt(0).toUpperCase() + text.slice(1);
}
