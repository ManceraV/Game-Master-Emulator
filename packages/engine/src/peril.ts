import { EngineError } from './errors.ts';
import { NO_DICE, Resolver } from './resolver.ts';
import type { Outcome } from './types.ts';

/** Peril Points: evitan un desenlace que acabaría la aventura (p. 170). */
export interface PerilState {
  quantity: number;
  remaining: number;
  replenishEachSession: boolean;
}

export function createPerilState(quantity = 2, replenishEachSession = false): PerilState {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new EngineError('INVALID_INPUT', 'La cantidad de Peril Points debe ser un entero ≥ 0.', {
      quantity,
    });
  }
  return { quantity, remaining: quantity, replenishEachSession };
}

export function spendPerilPoint(state: PerilState): Outcome<PerilState> {
  if (state.remaining <= 0) throw new EngineError('NOT_ALLOWED', 'No quedan Peril Points.');
  const r = new Resolver(NO_DICE);
  const remaining = state.remaining - 1;
  r.step('PERIL.SPENT', { remaining });
  return r.done({ ...state, remaining });
}

/** Al empezar una sesión de juego, si así se configuró, se reponen. */
export function startPlaySession(state: PerilState): Outcome<PerilState> {
  const r = new Resolver(NO_DICE);
  if (!state.replenishEachSession || state.remaining === state.quantity) return r.done(state);
  r.step('PERIL.REPLENISH', { from: state.remaining, to: state.quantity });
  return r.done({ ...state, remaining: state.quantity });
}
