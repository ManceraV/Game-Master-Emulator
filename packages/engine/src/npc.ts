import { EngineError } from './errors.ts';
import {
  askFateQuestion,
  type FateAnswer,
  type FateQuestionInput,
  type FateQuestionResult,
} from './fate.ts';
import { Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import type { Outcome } from './types.ts';

/** Guía de interpretación de la NPC Behavior Table (p. 109). */
export type NpcBehaviorGuidance =
  'expectedAction' | 'expectedActionIntensified' | 'nextMostExpected' | 'oppositeOrNextIntensified';

const BEHAVIOR_GUIDANCE: Readonly<Record<FateAnswer, NpcBehaviorGuidance>> = {
  yes: 'expectedAction',
  exceptionalYes: 'expectedActionIntensified',
  no: 'nextMostExpected',
  exceptionalNo: 'oppositeOrNextIntensified',
};

export interface NpcBehaviorResult {
  fate: FateQuestionResult;
  guidance: NpcBehaviorGuidance;
  /** Con No, si no está claro qué es lo siguiente más esperable, tirar en una Meaning Table. */
  suggestMeaningRoll: boolean;
  /** El Evento Aleatorio se lee como una acción adicional del PNJ (tirar en una Meaning Table). */
  additionalAction: boolean;
}

/** "¿El PNJ hace X?" (p. 106–109). */
export function npcBehavior(rng: Rng, input: FateQuestionInput): Outcome<NpcBehaviorResult> {
  const r = new Resolver(rng);
  const fate = r.absorb(askFateQuestion(rng, input));
  const guidance = BEHAVIOR_GUIDANCE[fate.answer];
  const additionalAction = fate.randomEvent.triggered && !fate.randomEvent.suppressed;
  r.step('NPC.BEHAVIOR', { answer: fate.answer, guidance, additionalAction });
  return r.done({
    fate,
    guidance,
    suggestMeaningRoll: fate.answer === 'no' || fate.answer === 'exceptionalNo',
    additionalAction,
  });
}

const STATISTIC_MULTIPLIER: Readonly<Record<FateAnswer, number>> = {
  yes: 1,
  exceptionalYes: 1.25,
  no: 0.75,
  exceptionalNo: 0.5,
};

export interface NpcStatisticResult {
  fate: FateQuestionResult;
  multiplier: number;
  /** Valor sugerido sin redondear; la UI redondea según el tipo de estadística. */
  suggestedValue: number;
  /** El Evento Aleatorio indica una condición especial asociada a la estadística (p. 127). */
  specialCondition: boolean;
}

/** "¿Tiene el PNJ un valor de X?" (p. 127). */
export function npcStatistic(
  rng: Rng,
  input: FateQuestionInput & { expectedValue: number },
): Outcome<NpcStatisticResult> {
  if (!Number.isFinite(input.expectedValue)) {
    throw new EngineError('INVALID_INPUT', 'El valor esperado debe ser un número finito.');
  }
  const r = new Resolver(rng);
  const fate = r.absorb(askFateQuestion(rng, input));
  const multiplier = STATISTIC_MULTIPLIER[fate.answer];
  const suggestedValue = input.expectedValue * multiplier;
  const specialCondition = fate.randomEvent.triggered && !fate.randomEvent.suppressed;
  r.step('NPC.STATISTIC', {
    expected: input.expectedValue,
    multiplier,
    suggestedValue,
    specialCondition,
  });
  return r.done({ fate, multiplier, suggestedValue, specialCondition });
}
