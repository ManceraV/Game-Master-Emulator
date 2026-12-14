import { Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import {
  assertChaosFactor,
  type ChaosFactor,
  ODDS,
  type Odds,
  oddsIndex,
  type Outcome,
} from './types.ts';
import { EngineError } from './errors.ts';

/** Una celda de la Fate Chart: umbrales de Sí excepcional, Sí y No excepcional (p. 19). */
export interface FateCell {
  /** Tirada ≤ este valor → Sí excepcional. `null` = imposible ("X" en el libro). */
  exceptionalYes: number | null;
  /** Tirada ≤ este valor → Sí. */
  yes: number;
  /** Tirada ≥ este valor → No excepcional. `null` = imposible ("x" en el libro). */
  exceptionalNo: number | null;
}

/**
 * La Fate Chart es una escalera de 13 peldaños recorrida en diagonal: peldaño = odds + CF − 3.
 * Verificado celda a celda contra las tablas impresas (test/fate-chart.test.ts).
 */
export const FATE_LADDER: readonly FateCell[] = [
  { exceptionalYes: null, yes: 1, exceptionalNo: 81 },
  { exceptionalYes: 1, yes: 5, exceptionalNo: 82 },
  { exceptionalYes: 2, yes: 10, exceptionalNo: 83 },
  { exceptionalYes: 3, yes: 15, exceptionalNo: 84 },
  { exceptionalYes: 5, yes: 25, exceptionalNo: 86 },
  { exceptionalYes: 7, yes: 35, exceptionalNo: 88 },
  { exceptionalYes: 10, yes: 50, exceptionalNo: 91 },
  { exceptionalYes: 13, yes: 65, exceptionalNo: 94 },
  { exceptionalYes: 15, yes: 75, exceptionalNo: 96 },
  { exceptionalYes: 17, yes: 85, exceptionalNo: 98 },
  { exceptionalYes: 18, yes: 90, exceptionalNo: 99 },
  { exceptionalYes: 19, yes: 95, exceptionalNo: 100 },
  { exceptionalYes: 20, yes: 99, exceptionalNo: null },
];

/** Cuánto influye el Factor de Caos en las respuestas (p. 147). */
export const CHAOS_FLAVORS = ['standard', 'mid', 'low', 'none'] as const;
export type ChaosFlavor = (typeof CHAOS_FLAVORS)[number];

/**
 * Las tablas Mid-, Low- y No-Chaos (p. 221–222) equivalen a la tabla estándar con el CF comprimido.
 * Índice = CF real − 1.
 */
const EFFECTIVE_CHAOS: Record<ChaosFlavor, readonly ChaosFactor[]> = {
  standard: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  mid: [3, 4, 4, 5, 5, 5, 6, 6, 7],
  low: [4, 4, 5, 5, 5, 5, 5, 6, 6],
  none: [5, 5, 5, 5, 5, 5, 5, 5, 5],
};

export function effectiveChaos(chaosFactor: ChaosFactor, flavor: ChaosFlavor): ChaosFactor {
  assertChaosFactor(chaosFactor);
  return EFFECTIVE_CHAOS[flavor][chaosFactor - 1] ?? 5;
}

export function fateChartCell(odds: Odds, effectiveChaosFactor: ChaosFactor): FateCell {
  assertChaosFactor(effectiveChaosFactor);
  const rung = Math.min(12, Math.max(0, oddsIndex(odds) + effectiveChaosFactor - 3));
  const cell = FATE_LADDER[rung];
  if (!cell) throw new EngineError('INVALID_INPUT', `Probabilidad desconocida: ${odds}.`);
  return cell;
}

/** Modificadores del Fate Check (p. 26). */
export const ODDS_MODIFIER: Readonly<Record<Odds, number>> = {
  impossible: -5,
  nearlyImpossible: -4,
  veryUnlikely: -2,
  unlikely: -1,
  fiftyFifty: 0,
  likely: 1,
  veryLikely: 2,
  nearlyCertain: 4,
  certain: 5,
};

export const CHAOS_MODIFIER: Readonly<Record<ChaosFactor, number>> = {
  1: -5,
  2: -4,
  3: -2,
  4: -1,
  5: 0,
  6: 1,
  7: 2,
  8: 4,
  9: 5,
};

export const FATE_METHODS = ['chart', 'check'] as const;
export type FateMethod = (typeof FATE_METHODS)[number];

export const FATE_ANSWERS = ['exceptionalYes', 'yes', 'no', 'exceptionalNo'] as const;
export type FateAnswer = (typeof FATE_ANSWERS)[number];

export const isYes = (answer: FateAnswer): boolean =>
  answer === 'yes' || answer === 'exceptionalYes';
export const isExceptional = (answer: FateAnswer): boolean =>
  answer === 'exceptionalYes' || answer === 'exceptionalNo';

export interface FateQuestionInput {
  odds: Odds;
  /** CF real de la aventura. */
  chaosFactor: ChaosFactor;
  method?: FateMethod;
  chaosFlavor?: ChaosFlavor;
  /** La pregunta sustituye una regla del RPG: CF 5 y eventos ignorados (p. 28–30). */
  asRpgRule?: boolean;
  /** Con `asRpgRule`, `false` convierte los excepcionales en Sí/No normales. */
  degreesOfSuccess?: boolean;
}

export interface FateQuestionResult {
  answer: FateAnswer;
  /** Respuesta antes de ignorar los excepcionales (igual a `answer` si no se ignoraron). */
  rawAnswer: FateAnswer;
  method: FateMethod;
  odds: Odds;
  chaosFactor: ChaosFactor;
  /** CF usado para consultar la tabla o calcular modificadores. */
  effectiveChaosFactor: ChaosFactor;
  chart: { roll: number; cell: FateCell } | null;
  check: { dice: [number, number]; modifier: number; total: number } | null;
  randomEvent: {
    triggered: boolean;
    /** Disparado pero ignorado por ser una regla del RPG; la UI puede ofrecerlo igualmente. */
    suppressed: boolean;
  };
}

/** Cifra del doble (11 → 1 … 99 → 9); `null` si no es un doble de 11 a 99. */
function doublesDigit(roll: number): number | null {
  return roll >= 11 && roll <= 99 && roll % 11 === 0 ? roll / 11 : null;
}

function answerFromChart(roll: number, cell: FateCell): FateAnswer {
  if (roll <= cell.yes) {
    return cell.exceptionalYes !== null && roll <= cell.exceptionalYes ? 'exceptionalYes' : 'yes';
  }
  return cell.exceptionalNo !== null && roll >= cell.exceptionalNo ? 'exceptionalNo' : 'no';
}

function answerFromCheckTotal(total: number): FateAnswer {
  if (total >= 18 && total <= 20) return 'exceptionalYes';
  if (total >= 11) return 'yes';
  if (total >= 2 && total <= 4) return 'exceptionalNo';
  return 'no';
}

/** Responde una Pregunta de Destino con la Fate Chart (1d100) o el Fate Check (2d10). */
export function askFateQuestion(rng: Rng, input: FateQuestionInput): Outcome<FateQuestionResult> {
  const { odds, chaosFactor } = input;
  assertChaosFactor(chaosFactor);
  if (!ODDS.includes(odds)) {
    throw new EngineError('INVALID_INPUT', `Probabilidad desconocida: ${odds}.`, { odds });
  }
  const method = input.method ?? 'chart';
  const flavor = input.chaosFlavor ?? 'standard';
  const asRpgRule = input.asRpgRule ?? false;
  const r = new Resolver(rng);

  r.step('FATE.ODDS', { odds, method });
  let effective: ChaosFactor;
  let eventChaos: ChaosFactor;
  if (asRpgRule) {
    effective = 5;
    eventChaos = 5;
    r.step('FATE.AS_RPG_RULE', { chaosFactor, treatedAs: 5 });
  } else {
    effective = effectiveChaos(chaosFactor, flavor);
    eventChaos = chaosFactor;
    if (flavor !== 'standard')
      r.step('FATE.CHAOS_FLAVOR', { flavor, chaosFactor, effectiveChaosFactor: effective });
  }

  let rawAnswer: FateAnswer;
  let doubles: number | null;
  let chart: FateQuestionResult['chart'] = null;
  let check: FateQuestionResult['check'] = null;

  if (method === 'chart') {
    const cell = fateChartCell(odds, effective);
    r.step('FATE.CHART.LOOKUP', {
      odds,
      effectiveChaosFactor: effective,
      exceptionalYes: cell.exceptionalYes,
      yes: cell.yes,
      exceptionalNo: cell.exceptionalNo,
    });
    const roll = r.roll(100, 'fate.chart');
    rawAnswer = answerFromChart(roll, cell);
    r.step('FATE.ANSWER', { roll, yes: cell.yes, answer: rawAnswer });
    doubles = doublesDigit(roll);
    chart = { roll, cell };
  } else {
    const oddsMod = ODDS_MODIFIER[odds];
    const chaosMod = CHAOS_MODIFIER[effective];
    const modifier = oddsMod + chaosMod;
    r.step('FATE.CHECK.MODIFIERS', { oddsModifier: oddsMod, chaosModifier: chaosMod, modifier });
    const a = r.roll(10, 'fate.check');
    const b = r.roll(10, 'fate.check');
    const total = a + b + modifier;
    rawAnswer = answerFromCheckTotal(total);
    r.step('FATE.ANSWER', { dice: a + b, modifier, total, answer: rawAnswer });
    doubles = a === b ? a : null;
    check = { dice: [a, b], modifier, total };
  }

  const triggered = doubles !== null && doubles <= eventChaos;
  r.step('FATE.RANDOM_EVENT.CHECK', { doubles, chaosFactor: eventChaos, triggered });

  let answer = rawAnswer;
  if (asRpgRule && input.degreesOfSuccess === false && isExceptional(rawAnswer)) {
    answer = isYes(rawAnswer) ? 'yes' : 'no';
    r.step('FATE.EXCEPTIONAL_IGNORED', { rawAnswer, answer });
  }

  return r.done({
    answer,
    rawAnswer,
    method,
    odds,
    chaosFactor,
    effectiveChaosFactor: effective,
    chart,
    check,
    randomEvent: { triggered, suppressed: triggered && asRpgRule },
  });
}

export interface FateProbabilities {
  exceptionalYes: number;
  /** Sí total (incluye el excepcional). */
  yes: number;
  /** No total (incluye el excepcional). */
  no: number;
  exceptionalNo: number;
  randomEvent: number;
}

/**
 * Probabilidades exactas de cada respuesta, sin tirar. Para la UI ("Probable con Caos 5 → 65 %"),
 * el contrafactual y las explicaciones del MCP.
 */
export function fateProbabilities(input: FateQuestionInput): FateProbabilities {
  const { odds, chaosFactor } = input;
  assertChaosFactor(chaosFactor);
  const asRpgRule = input.asRpgRule ?? false;
  const effective = asRpgRule ? 5 : effectiveChaos(chaosFactor, input.chaosFlavor ?? 'standard');
  const randomEvent = (asRpgRule ? 5 : chaosFactor) / 100;

  if ((input.method ?? 'chart') === 'chart') {
    const cell = fateChartCell(odds, effective);
    return {
      exceptionalYes: (cell.exceptionalYes ?? 0) / 100,
      yes: cell.yes / 100,
      no: (100 - cell.yes) / 100,
      exceptionalNo: cell.exceptionalNo === null ? 0 : (101 - cell.exceptionalNo) / 100,
      randomEvent,
    };
  }

  const modifier = ODDS_MODIFIER[odds] + CHAOS_MODIFIER[effective];
  const counts: Record<FateAnswer, number> = { exceptionalYes: 0, yes: 0, no: 0, exceptionalNo: 0 };
  for (let a = 1; a <= 10; a++) {
    for (let b = 1; b <= 10; b++) counts[answerFromCheckTotal(a + b + modifier)]++;
  }
  return {
    exceptionalYes: counts.exceptionalYes / 100,
    yes: (counts.yes + counts.exceptionalYes) / 100,
    no: (counts.no + counts.exceptionalNo) / 100,
    exceptionalNo: counts.exceptionalNo / 100,
    randomEvent,
  };
}
