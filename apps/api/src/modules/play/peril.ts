/**
 * Puntos de Peligro (docs/02 §2.11, p. 170) y sesiones de juego. Un Punto de Peligro cambia la
 * historia para que la aventura no acabe de golpe; se reponen al empezar cada sesión si así se
 * ajustó. La sesión (su número y si sigue abierta) pasa de una aventura a la siguiente.
 */
import type { PlaySessionBody, SpendPerilBody } from '@gme/contracts';
import * as engine from '@gme/engine';
import type { z } from 'zod';
import { conflict, ruleViolation } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import { perilState } from './adventures.ts';
import { type PlayContext, type PlayDeps, play, push } from './service.ts';

type Body<T extends z.ZodType> = z.output<T>;

function savePeril(ctx: PlayContext, remaining: number): void {
  ctx.advanced = { ...ctx.advanced, peril: { remaining } };
  ctx.patch.advanced = ctx.advanced;
}

/** Gasta un Punto de Peligro: la historia cambia para salvar al PJ. */
export function spendPerilPoint(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof SpendPerilBody>,
) {
  return play(deps, actor, adventureId, (ctx) => {
    const peril = perilState(ctx.loaded.settings, ctx.advanced);
    if (!peril) {
      throw ruleViolation('Los Puntos de Peligro están apagados en los ajustes de la campaña.');
    }
    if (peril.remaining <= 0) throw conflict('No quedan Puntos de Peligro.');
    const outcome = engine.spendPerilPoint(peril);
    savePeril(ctx, outcome.value.remaining);
    push(ctx, 'perilSpent', body, {
      ...outcome,
      value: {
        before: peril.remaining,
        remaining: outcome.value.remaining,
        quantity: peril.quantity,
      },
    });
  });
}

/**
 * Empieza o termina una sesión de juego; al empezar, repone los Puntos de Peligro si toca. La sesión
 * puede terminarse aunque la aventura ya haya acabado: es lo normal al jugar su última escena.
 */
export function playSession(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof PlaySessionBody>,
) {
  const run = (ctx: PlayContext) => {
    const session = ctx.advanced.session ?? {
      number: 0,
      active: false,
      startedAt: null,
      endedAt: null,
    };
    const now = deps.now().toISOString();

    if (body.op === 'end') {
      if (!session.active) throw conflict('No hay ninguna sesión abierta.');
      ctx.advanced = { ...ctx.advanced, session: { ...session, active: false, endedAt: now } };
      ctx.patch.advanced = ctx.advanced;
      push(ctx, 'playSession', body, {
        value: { number: session.number, peril: null },
        rolls: [],
        trace: [],
      });
      return;
    }

    if (session.active) {
      throw conflict(
        `La sesión ${String(session.number)} sigue abierta: termínala antes de empezar otra.`,
      );
    }
    const number = session.number + 1;
    ctx.advanced = {
      ...ctx.advanced,
      session: { number, active: true, startedAt: now, endedAt: null },
    };
    ctx.patch.advanced = ctx.advanced;
    const peril = perilState(ctx.loaded.settings, ctx.advanced);
    const replenished = peril ? engine.startPlaySession(peril) : null;
    const changed =
      peril && replenished && replenished.value.remaining !== peril.remaining
        ? { before: peril.remaining, after: replenished.value.remaining }
        : null;
    if (changed) savePeril(ctx, changed.after);
    push(ctx, 'playSession', body, {
      value: { number, peril: changed },
      rolls: [],
      trace: replenished?.trace ?? [],
    });
  };
  return play(deps, actor, adventureId, run, { allowCompleted: body.op === 'end' });
}
