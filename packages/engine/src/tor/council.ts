/**
 * Consejos de The One Ring 2e (reglas básicas pp. 104-108; Strider Mode p. 15): Resistencia,
 * Presentación, Interacción y final. Funciones puras: la tirada de cada héroe es una tirada de
 * habilidad normal (`rollTor`); aquí solo se cuenta el tiempo y los éxitos.
 */
import { EngineError } from '../errors.ts';
import { NO_DICE, Resolver } from '../resolver.ts';
import type { Rng } from '../rng.ts';
import type { Outcome } from '../types.ts';
import type { TorSkill } from './data.ts';
import { tellingTable, type TellingResult } from './strider.ts';

function fail(message: string): never {
  throw new EngineError('RULE_VIOLATION', message);
}

/** Petición razonable (3), audaz (6) o descabellada (9) (p. 105). */
export const TOR_RESISTANCES = [3, 6, 9] as const;
export type TorResistance = (typeof TOR_RESISTANCES)[number];

/** Actitud de la audiencia (p. 106). */
export const TOR_ATTITUDES = ['reluctant', 'open', 'friendly'] as const;
export type TorAttitude = (typeof TOR_ATTITUDES)[number];

/** Reacia: pierde 1 dado; abierta: nada; amistosa: gana 1 dado. Solo en la Interacción. */
export const ATTITUDE_DICE: Readonly<Record<TorAttitude, number>> = {
  reluctant: -1,
  open: 0,
  friendly: 1,
};

/** Habilidades que el libro propone para cada etapa (pp. 106-107). */
export const COUNCIL_INTRODUCTION_SKILLS: readonly TorSkill[] = ['awe', 'courtesy', 'riddle'];
export const COUNCIL_INTERACTION_SKILLS: readonly TorSkill[] = [
  'enhearten',
  'insight',
  'persuade',
  'riddle',
  'song',
];

export interface TorCouncilState {
  goal: string;
  audience: string;
  resistance: TorResistance;
  attitude: TorAttitude;
  /** Tiradas de Interacción permitidas; `null` hasta la Presentación. */
  timeLimit: number | null;
  /** Tiradas de Interacción hechas. */
  attempts: number;
  /** Éxitos acumulados (cada icono cuenta uno más). */
  successes: number;
  /** La Presentación falló: si no llegan a la Resistencia, acaba en desastre. */
  introductionFailed: boolean;
  spokespersonId: string | null;
}

export type TorCouncilStage = 'introduction' | 'interaction';

export const councilStage = (council: TorCouncilState): TorCouncilStage =>
  council.timeLimit === null ? 'introduction' : 'interaction';

/** Actitud con la que la audiencia trata a un héroe: hay Virtudes que la hacen siempre amistosa. */
export const attitudeTowards = (council: TorCouncilState, friendly: boolean): TorAttitude =>
  friendly ? 'friendly' : council.attitude;

/** Dados que pone o quita la audiencia en la tirada siguiente. */
export const councilDice = (council: TorCouncilState, friendly = false): number =>
  councilStage(council) === 'interaction' ? ATTITUDE_DICE[attitudeTowards(council, friendly)] : 0;

/** Se acabó el tiempo sin llegar a la Resistencia: la mesa elige cómo termina. */
export const councilTimeUp = (council: TorCouncilState): boolean =>
  council.timeLimit !== null &&
  council.attempts >= council.timeLimit &&
  council.successes < council.resistance;

// ── Empezar ────────────────────────────────────────────────────────────────

/** Sin Maestro del Saber, si la mesa duda: dos opciones, una probable, y la Tabla decide. */
export interface TorTellingChoice<T> {
  likely: T;
  other: T;
}

export interface TorCouncilStartInput {
  goal: string;
  audience: string;
  resistance: TorResistance | TorTellingChoice<TorResistance>;
  attitude: TorAttitude | TorTellingChoice<TorAttitude>;
}

export interface TorCouncilStartValue {
  council: TorCouncilState;
  /** Tirada de la Tabla de Respuestas si la mesa la pidió («¿es la opción probable?»). */
  resistanceTelling: TellingResult | null;
  attitudeTelling: TellingResult | null;
}

export function startCouncil(rng: Rng, input: TorCouncilStartInput): Outcome<TorCouncilStartValue> {
  const r = new Resolver(rng);
  const decide = <T extends string | number>(
    choice: T | TorTellingChoice<T>,
  ): { value: T; telling: TellingResult | null } => {
    if (typeof choice !== 'object') return { value: choice, telling: null };
    if (choice.likely === choice.other) fail('Elijan dos opciones distintas para la Tabla.');
    const telling = r.absorb(tellingTable(rng, 'likely'));
    return { value: telling.answer === 'yes' ? choice.likely : choice.other, telling };
  };
  const resistance = decide(input.resistance);
  const attitude = decide(input.attitude);
  r.step('TOR.COUNCIL.START', {
    resistance: resistance.value,
    attitude: attitude.value,
    told: resistance.telling !== null || attitude.telling !== null,
  });
  return r.done({
    council: {
      goal: input.goal,
      audience: input.audience,
      resistance: resistance.value,
      attitude: attitude.value,
      timeLimit: null,
      attempts: 0,
      successes: 0,
      introductionFailed: false,
      spokespersonId: null,
    },
    resistanceTelling: resistance.telling,
    attitudeTelling: attitude.telling,
  });
}

// ── Tiradas ────────────────────────────────────────────────────────────────

export interface TorCouncilProgress {
  stage: TorCouncilStage;
  /** Éxitos que suma esta tirada: 1 + iconos si sale bien (en la Presentación, 0). */
  gained: number;
  successes: number;
  resistance: number;
  attempts: number;
  timeLimit: number;
  /** Dados que puso o quitó la audiencia. */
  attitudeDice: number;
  /** `null`: el consejo sigue; `timeUp`: la mesa elige fracaso o éxito con pesar. */
  result: 'success' | 'timeUp' | 'disaster' | null;
}

export interface TorCouncilRollValue {
  council: TorCouncilState;
  progress: TorCouncilProgress;
}

/** Cuenta una tirada del consejo: la Presentación fija el tiempo; la Interacción suma éxitos. */
export function councilRoll(
  council: TorCouncilState,
  roll: { success: boolean; icons: number },
  heroId: string,
  opts: {
    /** Tiradas de más para la Interacción (una por héroe «Amistoso y cercano»). */
    extraTime?: number;
    /** La audiencia es amistosa con este héroe. */
    friendly?: boolean;
  } = {},
): Outcome<TorCouncilRollValue> {
  const r = new Resolver(NO_DICE);
  if (council.timeLimit === null) {
    // Presentación (p. 106): éxito = Resistencia + 1 por icono; fallo = Resistencia y riesgo de desastre.
    const extraTime = opts.extraTime ?? 0;
    const timeLimit = council.resistance + (roll.success ? roll.icons : 0) + extraTime;
    if (extraTime > 0) r.step('TOR.VIRTUE', { virtue: 'friendly-and-familiar', effect: 'council' });
    r.step('TOR.COUNCIL.INTRODUCTION', {
      success: roll.success,
      icons: roll.icons,
      resistance: council.resistance,
      timeLimit,
    });
    return r.done({
      council: {
        ...council,
        timeLimit,
        introductionFailed: !roll.success,
        spokespersonId: heroId,
      },
      progress: {
        stage: 'introduction',
        gained: 0,
        successes: 0,
        resistance: council.resistance,
        attempts: 0,
        timeLimit,
        attitudeDice: 0,
        result: null,
      },
    });
  }
  if (council.successes >= council.resistance) fail('El consejo ya se ganó: terminen el consejo.');
  if (council.attempts >= council.timeLimit) {
    fail('Se acabó el tiempo del consejo: elijan cómo termina.');
  }
  // Interacción (p. 106-107): cada éxito suma 1 y cada icono, uno más.
  const gained = roll.success ? 1 + roll.icons : 0;
  const successes = council.successes + gained;
  const attempts = council.attempts + 1;
  const result =
    successes >= council.resistance
      ? 'success'
      : attempts >= council.timeLimit
        ? successes === 0 || council.introductionFailed
          ? 'disaster'
          : 'timeUp'
        : null;
  r.step('TOR.COUNCIL.INTERACTION', {
    gained,
    successes,
    resistance: council.resistance,
    attempts,
    timeLimit: council.timeLimit,
    result: result ?? 'ongoing',
  });
  return r.done({
    council: { ...council, successes, attempts },
    progress: {
      stage: 'interaction',
      gained,
      successes,
      resistance: council.resistance,
      attempts,
      timeLimit: council.timeLimit,
      attitudeDice: councilDice(council, opts.friendly),
      result,
    },
  });
}

// ── Final ──────────────────────────────────────────────────────────────────

export const TOR_COUNCIL_OUTCOMES = ['success', 'failure', 'woe', 'disaster'] as const;
export type TorCouncilOutcome = (typeof TOR_COUNCIL_OUTCOMES)[number];

export interface TorCouncilEndValue {
  outcome: TorCouncilOutcome;
  goal: string;
  audience: string;
  resistance: number;
  successes: number;
  attempts: number;
  timeLimit: number | null;
  /** La Compañía se retiró antes de agotar el tiempo. */
  withdrawn: boolean;
}

/**
 * Final del consejo (p. 108). Éxito si llegan a la Resistencia; desastre si fallaron todas o tras
 * una mala Presentación; si se acaba el tiempo con algún éxito, la mesa elige fracasar o lograrlo
 * con pesar. Antes de tiempo, la Compañía solo puede retirarse (fracaso).
 */
export function endCouncil(
  council: TorCouncilState,
  choice: 'failure' | 'woe' | null,
): Outcome<TorCouncilEndValue> {
  const r = new Resolver(NO_DICE);
  const over = council.timeLimit !== null && council.attempts >= council.timeLimit;
  let outcome: TorCouncilOutcome;
  let withdrawn = false;
  if (council.successes >= council.resistance) {
    outcome = 'success';
  } else if (over && (council.successes === 0 || council.introductionFailed)) {
    outcome = 'disaster';
  } else if (over) {
    if (!choice) fail('Se acabó el tiempo: elijan fracasar o lograrlo con pesar.');
    outcome = choice;
  } else {
    if (choice === 'woe') fail('Solo se logra con pesar cuando se acaba el tiempo.');
    outcome = 'failure';
    withdrawn = true;
  }
  r.step('TOR.COUNCIL.END', {
    outcome,
    successes: council.successes,
    resistance: council.resistance,
    withdrawn,
  });
  return r.done({
    outcome,
    goal: council.goal,
    audience: council.audience,
    resistance: council.resistance,
    successes: council.successes,
    attempts: council.attempts,
    timeLimit: council.timeLimit,
    withdrawn,
  });
}
