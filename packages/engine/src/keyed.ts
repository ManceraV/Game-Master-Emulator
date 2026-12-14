import { EngineError } from './errors.ts';
import { NO_DICE, Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import type { Outcome } from './types.ts';

/** Disparador "si X entonces Y" de una Keyed Scene (p. 149–152). */
export interface KeyedSceneTrigger {
  /** Contador de escenas (p. ej. "3 escenas sin zombis"). */
  counter?: { value: number; threshold: number };
  /** Tirada extra al cumplirse el contador (p. ej. "1–3 en 1d10"). */
  diceCheck?: { sides: number; atMost: number };
}

export interface KeyedScene {
  id: string;
  trigger: KeyedSceneTrigger;
  /** `armed`: esperando; `triggered`: ocurre en la próxima escena; `spent`: ya usada. */
  status: 'armed' | 'triggered' | 'spent';
  repeatable: boolean;
}

export function adjustKeyedCounter(scene: KeyedScene, delta: number): Outcome<KeyedScene> {
  if (!scene.trigger.counter) {
    throw new EngineError('INVALID_INPUT', `La Keyed Scene ${scene.id} no tiene contador.`);
  }
  const r = new Resolver(NO_DICE);
  const value = Math.max(0, scene.trigger.counter.value + delta);
  r.step('KEYED.COUNTER', {
    id: scene.id,
    delta,
    value,
    threshold: scene.trigger.counter.threshold,
  });
  return r.done({
    ...scene,
    trigger: { ...scene.trigger, counter: { ...scene.trigger.counter, value } },
  });
}

/**
 * Se evalúa al cerrar cada escena. Si se dispara, el evento ocurre en la siguiente escena, sea
 * Esperada, Alterada o Interrumpida (p. 150). Sin contador ni dado, solo se dispara a mano.
 */
export function evaluateKeyedScenes(
  rng: Rng,
  scenes: readonly KeyedScene[],
): Outcome<{ scenes: KeyedScene[]; triggeredIds: string[] }> {
  const r = new Resolver(rng);
  const triggeredIds: string[] = [];
  const next = scenes.map((scene) => {
    const { counter, diceCheck } = scene.trigger;
    if (scene.status !== 'armed' || (!counter && !diceCheck)) return scene;
    if (counter && counter.value < counter.threshold) return scene;
    let fires = true;
    if (diceCheck) {
      const roll = r.roll(diceCheck.sides, 'keyed.trigger');
      fires = roll <= diceCheck.atMost;
      r.step('KEYED.TRIGGER', { id: scene.id, roll, atMost: diceCheck.atMost, triggered: fires });
    } else {
      r.step('KEYED.TRIGGER', { id: scene.id, triggered: true });
    }
    if (!fires) return scene;
    triggeredIds.push(scene.id);
    return { ...scene, status: 'triggered' as const };
  });
  return r.done({ scenes: next, triggeredIds });
}

/** Tras jugar el evento: si es repetible, se rearma con el contador a cero; si no, se gasta. */
export function consumeKeyedScene(scene: KeyedScene): KeyedScene {
  if (scene.status !== 'triggered') {
    throw new EngineError('NOT_ALLOWED', `La Keyed Scene ${scene.id} no está disparada.`);
  }
  if (!scene.repeatable) return { ...scene, status: 'spent' };
  const counter = scene.trigger.counter ? { ...scene.trigger.counter, value: 0 } : undefined;
  return {
    ...scene,
    status: 'armed',
    trigger: { ...scene.trigger, ...(counter ? { counter } : {}) },
  };
}
