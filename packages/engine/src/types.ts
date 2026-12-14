import { EngineError } from './errors.ts';
import type { RuleId } from './rules.ts';

/** Probabilidades de una Pregunta de Destino, de menor a mayor (p. 18). El índice importa. */
export const ODDS = [
  'impossible',
  'nearlyImpossible',
  'veryUnlikely',
  'unlikely',
  'fiftyFifty',
  'likely',
  'veryLikely',
  'nearlyCertain',
  'certain',
] as const;
export type Odds = (typeof ODDS)[number];

export const oddsIndex = (odds: Odds): number => ODDS.indexOf(odds);

export type ChaosFactor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const CHAOS_MIN = 1;
export const CHAOS_MAX = 9;

export function isChaosFactor(n: number): n is ChaosFactor {
  return Number.isInteger(n) && n >= CHAOS_MIN && n <= CHAOS_MAX;
}

export function assertChaosFactor(n: number): asserts n is ChaosFactor {
  if (!isChaosFactor(n)) {
    throw new EngineError(
      'INVALID_INPUT',
      `El Factor de Caos debe ser un entero entre 1 y 9 (recibido: ${n}).`,
      {
        chaosFactor: n,
      },
    );
  }
}

export interface DiceRoll {
  sides: number;
  result: number;
  /** Para qué se tiró, p. ej. 'fate.chart' o 'list.section'. */
  purpose: string;
}

export type TraceParam = string | number | boolean | null;

export interface TraceStep {
  rule: RuleId;
  params: Readonly<Record<string, TraceParam>>;
}

/** Resultado de toda operación del motor: el valor, las tiradas hechas y la explicación. */
export interface Outcome<T> {
  value: T;
  rolls: DiceRoll[];
  trace: TraceStep[];
}
