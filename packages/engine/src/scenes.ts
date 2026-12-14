import { Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import { assertChaosFactor, type ChaosFactor, type Outcome } from './types.ts';

export const SCENE_TYPES = ['first', 'expected', 'altered', 'interrupt'] as const;
export type SceneType = (typeof SCENE_TYPES)[number];

export interface SceneTestInput {
  chaosFactor: ChaosFactor;
  /** Aventura preparada: nunca se altera ni interrumpe; empieza con un evento (p. 191). */
  preparedAdventure?: boolean;
}

export interface SceneTestResult {
  roll: number;
  type: Exclude<SceneType, 'first'>;
  /** La escena empieza con un Evento Aleatorio (interrupción, o aventura preparada con r ≤ CF). */
  startsWithRandomEvent: boolean;
}

/** Prueba la Escena Esperada con 1d10 contra el Factor de Caos (p. 67). */
export function testExpectedScene(rng: Rng, input: SceneTestInput): Outcome<SceneTestResult> {
  const { chaosFactor } = input;
  assertChaosFactor(chaosFactor);
  const r = new Resolver(rng);
  const roll = r.roll(10, 'scene.test');
  const withinChaos = roll <= chaosFactor;

  if (input.preparedAdventure) {
    r.step('SCENE.PREPARED_TEST', { roll, chaosFactor, randomEvent: withinChaos });
    return r.done({ roll, type: 'expected', startsWithRandomEvent: withinChaos });
  }

  const type = !withinChaos ? 'expected' : roll % 2 === 1 ? 'altered' : 'interrupt';
  r.step('SCENE.TEST', { roll, chaosFactor, odd: roll % 2 === 1, type });
  return r.done({ roll, type, startsWithRandomEvent: type === 'interrupt' });
}

/** Scene Adjustment Table (p. 70). */
export const SCENE_ADJUSTMENTS = [
  'removeCharacter',
  'addCharacter',
  'reduceActivity',
  'increaseActivity',
  'removeObject',
  'addObject',
] as const;
export type SceneAdjustment = (typeof SCENE_ADJUSTMENTS)[number];

const OPPOSITE: Readonly<Record<SceneAdjustment, SceneAdjustment>> = {
  removeCharacter: 'addCharacter',
  addCharacter: 'removeCharacter',
  reduceActivity: 'increaseActivity',
  increaseActivity: 'reduceActivity',
  removeObject: 'addObject',
  addObject: 'removeObject',
};

/** Un ajuste; los 7–10 ("haz dos ajustes") se ignoran y se repite. */
function rollSingle(r: Resolver): SceneAdjustment {
  for (;;) {
    const roll = r.roll(10, 'scene.adjustment');
    const adjustment = SCENE_ADJUSTMENTS[roll - 1];
    if (adjustment) return adjustment;
    r.step('SCENE.ADJUSTMENT.REROLL', { roll, reason: 'makeTwoAgain' });
  }
}

export interface SceneAdjustmentResult {
  adjustments: SceneAdjustment[];
  /** Salió "haz dos ajustes". */
  madeTwo: boolean;
  /** El segundo ajuste contradecía al primero y se descartó (p. 71). */
  conflictDropped: boolean;
}

/** Tira en la Scene Adjustment Table resolviendo "Make 2 Adjustments" (p. 70–71). */
export function rollSceneAdjustment(rng: Rng): Outcome<SceneAdjustmentResult> {
  const r = new Resolver(rng);
  const roll = r.roll(10, 'scene.adjustment');
  const single = SCENE_ADJUSTMENTS[roll - 1];
  if (single) {
    r.step('SCENE.ADJUSTMENT', { roll, adjustments: single });
    return r.done({ adjustments: [single], madeTwo: false, conflictDropped: false });
  }
  const first = rollSingle(r);
  const second = rollSingle(r);
  if (OPPOSITE[first] === second) {
    r.step('SCENE.ADJUSTMENT.CONFLICT', { first, second });
    r.step('SCENE.ADJUSTMENT', { roll, adjustments: first });
    return r.done({ adjustments: [first], madeTwo: true, conflictDropped: true });
  }
  r.step('SCENE.ADJUSTMENT', { roll, adjustments: `${first},${second}` });
  return r.done({ adjustments: [first, second], madeTwo: true, conflictDropped: false });
}

/**
 * Repite un ajuste imposible en el contexto (p. ej. quitar un personaje que no está, p. 71).
 * Lo decide el jugador; el motor solo vuelve a tirar.
 */
export function rerollSceneAdjustment(rng: Rng, reason: string): Outcome<SceneAdjustment> {
  const r = new Resolver(rng);
  r.step('SCENE.ADJUSTMENT.REROLL', { reason });
  return r.done(rollSingle(r));
}
