/**
 * Adaptador de los textos de The One Ring que publica @gme/content (nombres es/en y tablas con
 * redacción propia). Si cambia la fuente, solo se toca este archivo.
 */
import {
  foeName as contentFoeName,
  fortuneText as contentFortuneText,
  journeyDetailText as contentJourneyDetailText,
  type Locale,
  loreWord as contentLoreWord,
  revelationText as contentRevelationText,
  TOR_PROBLEM_CODES,
  torDescription as contentTorDescription,
  torName as contentTorName,
  type TorNameGroup,
  torProblemText as contentTorProblemText,
} from '@gme/content';
import type { JourneyEvent, LoreColumn, TorAdversary } from '@gme/engine';

export type { TorNameGroup };

/** `bree-blood` → `Bree blood` (por si llega un id que el catálogo aún no conoce). */
export function prettifyId(id: string): string {
  const text = id.replace(/[-_]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function torName(group: TorNameGroup, id: string, locale: Locale): string {
  const text = contentTorName(group, id, locale);
  return text === id ? prettifyId(id) : text;
}

export const torDescription = (group: TorNameGroup, id: string, locale: Locale): string =>
  contentTorDescription(group, id, locale);

/** «Soldado orco 2», o el nombre propio que le dio la mesa. */
export const foeName = (
  foe: { id: string; name: string; adversary: TorAdversary | null; ordinal: number },
  locale: Locale,
): string => contentFoeName(foe, locale);

export const fortuneText = (
  table: 'fortune' | 'illFortune',
  entry: number,
  locale: Locale,
): string => contentFortuneText(table, entry, locale);

export const revelationText = (entry: number, locale: Locale): string =>
  contentRevelationText(entry, locale);

export const journeyDetailText = (event: JourneyEvent, row: number, locale: Locale): string =>
  contentJourneyDetailText(event, row, locale);

export const loreWord = (
  column: LoreColumn,
  section: number,
  row: number,
  locale: Locale,
): string => contentLoreWord(column, section, row, locale);

/** Texto de un problema de construcción; `null` si @gme/content no conoce el código. */
export function torProblemText(
  problem: { code: string; params?: Record<string, string | number> | undefined },
  locale: Locale,
): string | null {
  return TOR_PROBLEM_CODES.includes(problem.code) ? contentTorProblemText(problem, locale) : null;
}
