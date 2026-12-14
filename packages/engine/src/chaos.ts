import { EngineError } from './errors.ts';
import { Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import {
  assertChaosFactor,
  CHAOS_MAX,
  CHAOS_MIN,
  type ChaosFactor,
  type Outcome,
} from './types.ts';

/** Cómo cambia el Factor de Caos al cerrar una escena (p. 114). */
export const CHAOS_ADJUSTMENT_MODES = ['standard', 'revertToMean', 'random'] as const;
export type ChaosAdjustmentMode = (typeof CHAOS_ADJUSTMENT_MODES)[number];

export interface ChaosAdjustmentInput {
  chaosFactor: ChaosFactor;
  mode: ChaosAdjustmentMode;
  /** ¿Tuvo el PJ el control de la escena? Obligatorio salvo en modo `random`. */
  pcInControl?: boolean;
}

export interface ChaosAdjustment {
  before: ChaosFactor;
  after: ChaosFactor;
  /** −1, 0 (ajuste ignorado por salirse de 1–9) o +1. */
  delta: -1 | 0 | 1;
  /** El ajuste se ignoró porque se habría salido del rango 1–9. */
  clamped: boolean;
}

export function adjustChaosFactor(rng: Rng, input: ChaosAdjustmentInput): Outcome<ChaosAdjustment> {
  const { chaosFactor: before, mode } = input;
  assertChaosFactor(before);
  const r = new Resolver(rng);

  let wanted: -1 | 1;
  if (mode === 'random') {
    const roll = r.roll(10, 'chaos.random');
    wanted = roll <= before ? -1 : 1;
    r.step('CHAOS.ADJUST', { mode, roll, chaosFactor: before, delta: wanted });
  } else {
    if (input.pcInControl === undefined) {
      throw new EngineError(
        'INVALID_INPUT',
        'Falta indicar si el PJ tuvo el control de la escena.',
        { mode },
      );
    }
    const inControl = input.pcInControl;
    wanted = mode === 'standard' ? (inControl ? -1 : 1) : inControl ? 1 : -1;
    r.step('CHAOS.ADJUST', { mode, pcInControl: inControl, delta: wanted });
  }

  const target = before + wanted;
  if (target < CHAOS_MIN || target > CHAOS_MAX) {
    r.step('CHAOS.CLAMP', { chaosFactor: before, attempted: target });
    return r.done({ before, after: before, delta: 0, clamped: true });
  }
  return r.done({ before, after: target as ChaosFactor, delta: wanted, clamped: false });
}
