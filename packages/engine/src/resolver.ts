import { EngineError } from './errors.ts';
import type { Rng } from './rng.ts';
import type { RuleId } from './rules.ts';
import type { DiceRoll, Outcome, TraceParam, TraceStep } from './types.ts';

/**
 * Acumula tiradas y pasos de traza mientras se resuelve una operación.
 * Interno: la API pública solo expone `Outcome`.
 */
export class Resolver {
  private readonly rng: Rng;
  private readonly rolls: DiceRoll[] = [];
  private readonly trace: TraceStep[] = [];

  constructor(rng: Rng) {
    this.rng = rng;
  }

  roll(sides: number, purpose: string): number {
    const result = this.rng.die(sides);
    if (!Number.isInteger(result) || result < 1 || result > sides) {
      throw new EngineError('INVALID_ROLL', `El RNG devolvió ${result} para un d${sides}.`, {
        sides,
        result,
      });
    }
    this.rolls.push({ sides, result, purpose });
    this.step('DICE.ROLL', { sides, result, purpose });
    return result;
  }

  step(rule: RuleId, params: Record<string, TraceParam> = {}): void {
    this.trace.push({ rule, params });
  }

  /** Incorpora las tiradas y la traza de una suboperación y devuelve su valor. */
  absorb<T>(outcome: Outcome<T>): T {
    this.rolls.push(...outcome.rolls);
    this.trace.push(...outcome.trace);
    return outcome.value;
  }

  done<T>(value: T): Outcome<T> {
    return { value, rolls: [...this.rolls], trace: [...this.trace] };
  }
}

/** RNG para operaciones que no deben tirar dados: si se usa, es un error de programación. */
export const NO_DICE: Rng = {
  die() {
    throw new EngineError('NOT_ALLOWED', 'Esta operación no tira dados.');
  },
};
