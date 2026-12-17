/**
 * Qué efecto especial merece cada suceso (docs/09 §7). Solo mira los eventos: no pinta nada.
 *
 * - Un resultado o un icono del dado de Proeza: lo decide `signOf`, de @gme/content.
 * - Las palabras de inspiración, cada una con lo que evoca.
 */
import {
  type Evocation,
  evocationOf,
  type EventSign,
  type Locale,
  loreWord,
  signOf,
} from '@gme/content';
import type { MeaningResult, OracleEvent } from '../lib/types.ts';

export type Sign = EventSign;
export interface FxWord {
  text: string;
  theme: Evocation | null;
}
export type FxCue = { kind: 'sign'; sign: Sign } | { kind: 'words'; words: FxWord[] };

/** Si varios sucesos llegan juntos, se ve el que más pesa. */
const WEIGHT: Readonly<Record<Sign, number>> = {
  success: 1,
  failure: 2,
  triumph: 3,
  disaster: 4,
  rune: 5,
  eye: 6,
};

/** Las palabras de inspiración que trae un suceso, con lo que evoca cada una. */
export function wordsOf(event: OracleEvent, locale: Locale): FxWord[] {
  const word = (text: string): FxWord => ({ text, theme: evocationOf(text, locale) });
  switch (event.kind) {
    case 'meaning':
      return event.value.words.map(word);
    case 'randomEvent':
      return event.value.meaning?.words.map(word) ?? [];
    case 'fourW': {
      // Quién, qué, dónde y por qué: un par por línea, con el tema de la primera que se reconozca.
      const { who, what, where, why } = event.value;
      return [who, what, where, why].map(({ words }: MeaningResult) => ({
        text: words.join(' · '),
        theme: words.map((w) => evocationOf(w, locale)).find((x) => x !== null) ?? null,
      }));
    }
    case 'systemRoll':
      return event.value.action === 'lore'
        ? event.value.entries.map((e) => word(loreWord(e.column, e.section, e.row, locale)))
        : [];
    default:
      return [];
  }
}

/** Los efectos de unos sucesos que llegan juntos: como mucho, un signo y luego las palabras. */
export function cuesOf(events: readonly OracleEvent[], locale: Locale): FxCue[] {
  let sign: Sign | null = null;
  let words: FxWord[] = [];
  for (const event of events) {
    if (event.retconnedBy) continue;
    const next = signOf(event);
    if (next && (!sign || WEIGHT[next] > WEIGHT[sign])) sign = next;
    const found = wordsOf(event, locale);
    if (found.length > 0) words = found;
  }
  return [
    ...(sign ? [{ kind: 'sign', sign } as const] : []),
    ...(words.length > 0 ? [{ kind: 'words', words } as const] : []),
  ];
}
