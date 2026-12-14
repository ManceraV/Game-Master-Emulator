import type { MeaningFamily } from '@gme/engine';
import { z } from 'zod';

export const PackTable = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  family: z.enum(['actions', 'descriptions', 'elements'] satisfies MeaningFamily[]),
  columns: z
    .array(z.array(z.string().min(1)))
    .min(1)
    .max(2),
});
export type PackTable = z.infer<typeof PackTable>;

/** Mismo formato que escribe `tools/extract-mythic-pack.ts`. */
export const ContentPack = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  locale: z.string().min(2),
  source: z.string().min(1),
  tables: z.array(PackTable).min(1),
});
export type ContentPack = z.infer<typeof ContentPack>;

/** Convierte una lista separada por comas (y saltos de línea) en una columna. */
export function words(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0);
}

/** Construye una tabla con el esquema de ids `<packId>.<family>` o `<packId>.elements.<slug>`. */
export function table(
  packId: string,
  slug: string,
  name: string,
  family: MeaningFamily,
  columns: string[][],
): PackTable {
  const id = family === 'elements' ? `${packId}.elements.${slug}` : `${packId}.${family}`;
  return { id, name, family, columns };
}
