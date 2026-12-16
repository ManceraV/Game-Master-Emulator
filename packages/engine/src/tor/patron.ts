/**
 * Misiones de Mecenas de Strider Mode (pp. 5-7): cada Mecenas tiene seis misiones; la mesa elige
 * una, tira un dado de Éxito o acepta la siguiente que aún no cumplió. Aquí solo se decide cuál
 * toca: los textos de cada misión viven en @gme/content (`tor/quests.ts`), redactados por nosotros.
 */
import { EngineError } from '../errors.ts';
import { NO_DICE, Resolver } from '../resolver.ts';
import type { Rng } from '../rng.ts';
import type { Outcome } from '../types.ts';
import type { TorPatron } from './hero.ts';

/** Misiones por Mecenas: una por cara del dado de Éxito. */
export const TOR_QUEST_COUNT = 6;

/** Cómo se elige: la mesa elige una, se tira el dado o se acepta la siguiente en orden. */
export const TOR_QUEST_HOWS = ['pick', 'roll', 'next'] as const;
export type TorQuestHow = (typeof TOR_QUEST_HOWS)[number];

/** Cómo termina una misión: cumplida o abandonada. */
export const TOR_QUEST_OUTCOMES = ['completed', 'abandoned'] as const;
export type TorQuestOutcome = (typeof TOR_QUEST_OUTCOMES)[number];

export interface TorQuestPick {
  patron: TorPatron;
  /** Misión 1-6 de la tabla del Mecenas. */
  number: number;
  how: TorQuestHow;
  /** El dado de Éxito, si se tiró. */
  die: number | null;
}

/**
 * La misión que da el Mecenas. `done`: las que la Compañía ya cumplió con él (para «la siguiente»;
 * elegir o tirar puede repetir una cumplida, como en el libro).
 */
export function patronQuest(
  rng: Rng,
  patron: TorPatron,
  how: TorQuestHow,
  options: { number?: number | undefined; done: readonly number[] },
): Outcome<TorQuestPick> {
  const r = new Resolver(rng);
  let number: number;
  let die: number | null = null;
  if (how === 'pick') {
    const n = options.number;
    if (n === undefined || !Number.isInteger(n) || n < 1 || n > TOR_QUEST_COUNT) {
      throw new EngineError('INVALID_INPUT', 'Elijan una misión del 1 al 6.');
    }
    number = n;
  } else if (how === 'roll') {
    die = r.roll(TOR_QUEST_COUNT, 'tor.quest');
    number = die;
  } else {
    const next = Array.from({ length: TOR_QUEST_COUNT }, (_, i) => i + 1).find(
      (n) => !options.done.includes(n),
    );
    if (next === undefined) {
      throw new EngineError(
        'RULE_VIOLATION',
        'Ya cumplieron las seis misiones de este Mecenas: elijan una o tiren el dado.',
      );
    }
    number = next;
  }
  r.step('TOR.QUEST.START', { patron, number, how, ...(die === null ? {} : { die }) });
  return r.done({ patron, number, how, die });
}

export interface TorQuestEnd {
  patron: TorPatron;
  number: number;
  outcome: TorQuestOutcome;
}

/** Termina la misión en curso: cumplida (sugiere el hito) o abandonada. */
export function endQuest(
  quest: { patron: TorPatron; number: number },
  outcome: TorQuestOutcome,
): Outcome<TorQuestEnd> {
  const r = new Resolver(NO_DICE);
  r.step('TOR.QUEST.END', { patron: quest.patron, number: quest.number, outcome });
  return r.done({ patron: quest.patron, number: quest.number, outcome });
}
