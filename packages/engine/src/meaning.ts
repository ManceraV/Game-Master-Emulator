import { EngineError } from './errors.ts';
import { Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import type { Outcome } from './types.ts';

/** Actions y Descriptions tienen dos columnas; cada tabla Elements, una (p. 47–51). */
export const MEANING_FAMILIES = ['actions', 'descriptions', 'elements'] as const;
export type MeaningFamily = (typeof MEANING_FAMILIES)[number];

export const MEANING_TABLE_SIZE = 100;

/** El motor no incluye contenido: las tablas llegan como datos desde un pack (docs/02 §2.5). */
export interface MeaningTable {
  id: string;
  family: MeaningFamily;
  columns: readonly (readonly string[])[];
}

export function validateMeaningTable(table: MeaningTable): void {
  const expectedColumns = table.family === 'elements' ? 1 : 2;
  if (table.columns.length !== expectedColumns) {
    throw new EngineError(
      'INVALID_INPUT',
      `La tabla ${table.id} (${table.family}) debe tener ${expectedColumns} columna(s).`,
      { tableId: table.id, columns: table.columns.length },
    );
  }
  table.columns.forEach((column, c) => {
    if (column.length !== MEANING_TABLE_SIZE || column.some((w) => w.trim().length === 0)) {
      throw new EngineError(
        'INVALID_INPUT',
        `La columna ${c + 1} de ${table.id} debe tener ${MEANING_TABLE_SIZE} entradas no vacías.`,
        { tableId: table.id, column: c + 1, entries: column.length },
      );
    }
  });
}

export interface MeaningResult {
  tableId: string;
  family: MeaningFamily;
  words: [string, string];
  /** Tiradas d100 (1–100) que dieron cada palabra. */
  rolls: [number, number];
  /** Misma palabra dos veces en una tabla Elements: interpretar con más intensidad (p. 50). */
  doubled: boolean;
}

function wordAt(column: readonly string[], roll: number): string {
  return column[roll - 1] ?? '';
}

export function rollMeaning(rng: Rng, table: MeaningTable): Outcome<MeaningResult> {
  validateMeaningTable(table);
  const r = new Resolver(rng);
  const first = table.columns[0] ?? [];
  const second = table.columns[1] ?? first;
  const rollA = r.roll(MEANING_TABLE_SIZE, 'meaning.first');
  const rollB = r.roll(MEANING_TABLE_SIZE, 'meaning.second');
  const words: [string, string] = [wordAt(first, rollA), wordAt(second, rollB)];
  const doubled = table.family === 'elements' && rollA === rollB;
  r.step('MEANING.ROLL', { tableId: table.id, first: words[0], second: words[1] });
  if (doubled) r.step('MEANING.DOUBLED', { word: words[0] });
  return r.done({ tableId: table.id, family: table.family, words, rolls: [rollA, rollB], doubled });
}

export interface FourWTables {
  who: MeaningTable;
  what: MeaningTable;
  where: MeaningTable;
  why: MeaningTable;
}

/**
 * Primera escena con 4W (p. 64, 187): por defecto, quién = Characters, qué = Actions,
 * dónde = Locations y por qué = Actions. El llamador elige las tablas.
 */
export function rollFourW(
  rng: Rng,
  tables: FourWTables,
): Outcome<Record<keyof FourWTables, MeaningResult>> {
  const r = new Resolver(rng);
  r.step('MEANING.4W', {
    who: tables.who.id,
    what: tables.what.id,
    where: tables.where.id,
    why: tables.why.id,
  });
  return r.done({
    who: r.absorb(rollMeaning(rng, tables.who)),
    what: r.absorb(rollMeaning(rng, tables.what)),
    where: r.absorb(rollMeaning(rng, tables.where)),
    why: r.absorb(rollMeaning(rng, tables.why)),
  });
}
