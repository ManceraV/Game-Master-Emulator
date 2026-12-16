/**
 * Escenas programadas (Keyed Scenes, docs/02 §2.10, p. 149–155): «si pasa X, ocurre Y». Se
 * preparan a mano; al cerrar cada escena se ajustan sus contadores y se comprueban sus condiciones
 * con dados del servidor, y lo disparado ocurre al empezar la escena siguiente, sea Esperada,
 * Alterada o Interrumpida (p. 151), con un Evento Aleatorio que le da forma si así se pidió.
 */
import { randomUUID } from 'node:crypto';
import type { KeyedCounterChange, KeyedUpdateBody } from '@gme/contracts';
import type { StoredKeyedScene } from '@gme/db';
import * as engine from '@gme/engine';
import type { z } from 'zod';
import { conflict, notFound, ruleViolation } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import { diceFor, type PlayContext, type PlayDeps, play, push, randomEvent } from './service.ts';

type Body<T extends z.ZodType> = z.output<T>;

/** Más que suficiente para una aventura; el libro trae hojas de 10. */
const MAX_KEYED_SCENES = 20;

export const keyedScenesOf = (ctx: PlayContext): readonly StoredKeyedScene[] =>
  ctx.advanced.keyedScenes ?? [];

function saveKeyedScenes(ctx: PlayContext, scenes: StoredKeyedScene[]): void {
  ctx.advanced = { ...ctx.advanced, keyedScenes: scenes };
  ctx.patch.advanced = ctx.advanced;
}

function keyedSceneOf(ctx: PlayContext, keyedId: string): StoredKeyedScene {
  const scene = keyedScenesOf(ctx).find((k) => k.id === keyedId);
  if (!scene) throw notFound('La escena programada');
  return scene;
}

const toEngine = (k: StoredKeyedScene): engine.KeyedScene => ({
  id: k.id,
  status: k.status,
  repeatable: k.repeatable,
  trigger: {
    ...(k.counter && { counter: k.counter }),
    ...(k.diceCheck && { diceCheck: k.diceCheck }),
  },
});

const fromEngine = (k: StoredKeyedScene, scene: engine.KeyedScene): StoredKeyedScene => ({
  ...k,
  status: scene.status,
  counter: scene.trigger.counter ?? null,
});

/**
 * Cierre de escena (p. 150): suma los cambios de contador (y el +1 de las que cuentan cada escena)
 * y comprueba las condiciones. Deja un evento `keyedTrigger` si algo se contó o se tiró.
 */
export function checkKeyedScenes(
  ctx: PlayContext,
  changes: readonly z.output<typeof KeyedCounterChange>[],
): void {
  const deltas = new Map<string, number>();
  for (const change of changes) {
    const scene = keyedSceneOf(ctx, change.keyedId);
    if (!scene.counter) throw ruleViolation(`«${scene.event}» no tiene contador.`);
    if (scene.status !== 'armed') {
      throw conflict(`«${scene.event}» ya no espera su condición.`);
    }
    deltas.set(change.keyedId, (deltas.get(change.keyedId) ?? 0) + change.delta);
  }

  const dice = diceFor(ctx.deps, undefined);
  const checks: {
    keyedId: string;
    event: string;
    counter: { before: number; after: number; threshold: number } | null;
    dice: { roll: number; sides: number; atMost: number } | null;
    triggered: boolean;
  }[] = [];
  const rolls: engine.Outcome<unknown>['rolls'] = [];
  const trace: engine.TraceStep[] = [];

  const next = keyedScenesOf(ctx).map((k) => {
    if (k.status !== 'armed') return k;
    let current = toEngine(k);
    let counter: (typeof checks)[number]['counter'] = null;
    const delta = (deltas.get(k.id) ?? 0) + (k.everyScene && k.counter ? 1 : 0);
    if (k.counter && delta !== 0) {
      const adjusted = engine.adjustKeyedCounter(current, delta);
      trace.push(...adjusted.trace);
      current = adjusted.value;
      counter = {
        before: k.counter.value,
        after: current.trigger.counter?.value ?? 0,
        threshold: k.counter.threshold,
      };
    }
    const evaluated = engine.evaluateKeyedScenes(dice.rng, [current]);
    rolls.push(...evaluated.rolls);
    trace.push(...evaluated.trace);
    const roll = evaluated.rolls[0]?.result;
    const triggered = evaluated.value.triggeredIds.includes(k.id);
    if (counter || evaluated.trace.length > 0) {
      checks.push({
        keyedId: k.id,
        event: k.event,
        counter,
        dice:
          roll !== undefined && k.diceCheck
            ? { roll, sides: k.diceCheck.sides, atMost: k.diceCheck.atMost }
            : null,
        triggered,
      });
    }
    return fromEngine(k, evaluated.value.scenes[0] ?? current);
  });
  dice.finish();
  if (checks.length === 0) return;
  saveKeyedScenes(ctx, next);
  push(
    ctx,
    'keyedTrigger',
    { phase: 'check' },
    { value: { phase: 'check', checks }, rolls, trace },
  );
}

/** Al empezar una escena: ocurre lo disparado, con su Evento Aleatorio si se pidió (p. 152). */
export function occurKeyedScenes(ctx: PlayContext): void {
  for (const k of keyedScenesOf(ctx)) {
    if (k.status !== 'triggered') continue;
    saveKeyedScenes(
      ctx,
      keyedScenesOf(ctx).map((s) =>
        s.id === k.id ? fromEngine(k, engine.consumeKeyedScene(toEngine(k))) : s,
      ),
    );
    const id = push(
      ctx,
      'keyedTrigger',
      { phase: 'occurs' },
      {
        value: {
          phase: 'occurs',
          keyedId: k.id,
          event: k.event,
          repeatable: k.repeatable,
          randomEvent: k.randomEvent,
        },
        rolls: [],
        trace: [],
      },
    );
    if (k.randomEvent) {
      randomEvent(ctx, {
        cause: 'keyedScene',
        causeEventId: id,
        context: k.event,
        forcedFocus: 'currentContext',
      });
    }
  }
}

// ── Caso de uso ────────────────────────────────────────────────────────────

/** Crea, dispara a mano, da por ocurrida o quita una escena programada (p. 150–155). */
export function updateKeyedScene(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof KeyedUpdateBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    const record = (scene: StoredKeyedScene) => {
      push(ctx, 'keyedUpdate', body, {
        value: { op: body.op, keyedId: scene.id, event: scene.event, status: scene.status },
        rolls: [],
        trace: [],
      });
    };
    const replace = (scene: StoredKeyedScene) => {
      saveKeyedScenes(
        ctx,
        keyedScenesOf(ctx).map((k) => (k.id === scene.id ? scene : k)),
      );
      record(scene);
    };

    switch (body.op) {
      case 'create': {
        if (keyedScenesOf(ctx).length >= MAX_KEYED_SCENES) {
          throw conflict(
            `Una aventura admite ${String(MAX_KEYED_SCENES)} escenas programadas: quita alguna.`,
          );
        }
        const scene: StoredKeyedScene = {
          id: randomUUID(),
          event: body.event,
          trigger: body.trigger,
          counter: body.threshold === undefined ? null : { value: 0, threshold: body.threshold },
          everyScene: body.threshold !== undefined && body.everyScene,
          diceCheck: body.diceCheck ?? null,
          repeatable: body.repeatable,
          randomEvent: body.randomEvent,
          status: 'armed',
        };
        saveKeyedScenes(ctx, [...keyedScenesOf(ctx), scene]);
        record(scene);
        break;
      }
      case 'trigger': {
        const scene = keyedSceneOf(ctx, body.keyedId);
        if (scene.status !== 'armed') {
          throw conflict(`«${scene.event}» no está esperando su condición.`);
        }
        replace({ ...scene, status: 'triggered' });
        break;
      }
      case 'done': {
        const scene = keyedSceneOf(ctx, body.keyedId);
        if (scene.status === 'spent') throw conflict(`«${scene.event}» ya ocurrió.`);
        replace({ ...scene, status: 'spent' });
        break;
      }
      case 'remove': {
        const scene = keyedSceneOf(ctx, body.keyedId);
        saveKeyedScenes(
          ctx,
          keyedScenesOf(ctx).filter((k) => k.id !== scene.id),
        );
        record(scene);
        break;
      }
    }
  });
}
