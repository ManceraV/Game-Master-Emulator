/**
 * Qué efecto especial merece cada suceso (docs/09 §7). Solo mira los eventos: no pinta nada.
 *
 * - Un resultado: éxito, fracaso y sus versiones grandes.
 * - Un icono del dado de Proeza de The One Ring: la runa de Gandalf o el Ojo de Sauron. Manda
 *   sobre el resultado.
 * - Las palabras de inspiración, cada una con lo que evoca.
 */
import { type Evocation, evocationOf, type Locale, loreWord } from '@gme/content';
import type { MeaningResult, OracleEvent, SystemRollEventT } from '../lib/types.ts';

export type Tone = 'success' | 'failure' | 'triumph' | 'disaster';
export type Sign = Tone | 'rune' | 'eye';
export interface FxWord {
  text: string;
  theme: Evocation | null;
}
export type FxCue = { kind: 'sign'; sign: Sign } | { kind: 'words'; words: FxWord[] };

type Answer = Extract<OracleEvent, { kind: 'fateQuestion' }>['value']['answer'];

const ANSWER_TONE: Readonly<Record<Answer, Tone>> = {
  exceptionalYes: 'triumph',
  yes: 'success',
  no: 'failure',
  exceptionalNo: 'disaster',
};

/** Si varios sucesos llegan juntos, se ve el que más pesa. */
const WEIGHT: Readonly<Record<Sign, number>> = {
  success: 1,
  failure: 2,
  triumph: 3,
  disaster: 4,
  rune: 5,
  eye: 6,
};

const isSign = (face: unknown): face is 'rune' | 'eye' => face === 'rune' || face === 'eye';

interface HeroRoll {
  feat: { kept: unknown } | null;
  success: boolean;
  degree: 'success' | 'great' | 'extraordinary' | null;
}

function heroSign({ feat, success, degree }: HeroRoll): Sign {
  if (isSign(feat?.kept)) return feat.kept;
  if (!success) return 'failure';
  return degree === 'great' || degree === 'extraordinary' ? 'triumph' : 'success';
}

function torSign(value: SystemRollEventT['value']): Sign | null {
  switch (value.action) {
    case 'roll':
      return heroSign(value);
    case 'combatAttack':
    case 'combatTask':
      return value.roll ? heroSign(value.roll) : null;
    case 'combatFoeAttack':
      // Aquí tira el enemigo: que falle es lo que sale bien.
      if (!value.roll.success) return 'success';
      if (value.roll.feat.kept === 'eye') return 'eye';
      return value.wound ? 'disaster' : 'failure';
    case 'telling':
      if (isSign(value.face)) return value.face;
      return value.answer === 'yes' ? 'success' : 'failure';
    case 'fortune':
      return value.table === 'fortune' ? 'triumph' : 'disaster';
    case 'journeyEvent':
      return isSign(value.face) ? value.face : null;
    case 'revelation':
      return 'eye';
    default:
      return null;
  }
}

export function signOf(event: OracleEvent): Sign | null {
  switch (event.kind) {
    case 'fateQuestion':
      return ANSWER_TONE[event.value.answer];
    case 'npcBehavior':
    case 'npcStatistic':
    case 'discoveryCheck':
      return ANSWER_TONE[event.value.fate.answer];
    case 'systemRoll':
      return torSign(event.value);
    default:
      return null;
  }
}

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
