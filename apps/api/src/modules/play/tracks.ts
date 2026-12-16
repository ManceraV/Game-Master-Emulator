/**
 * Marcadores de progreso (Thread Progress Track, docs/02 §2.9, p. 132–140): crearlos y quitarlos,
 * anotar progreso, la prueba de descubrimiento, los Puntos críticos y la Conclusión automáticos
 * y la protección del hilo (Plot Armor).
 *
 * Lo que dispara un marcador ocurre enseguida si hay una escena abierta; si se anotó en el cierre
 * de escena (o entre escenas), espera a la escena siguiente (p. 135). La Conclusión aplazada abre
 * esa escena tal como se espera, sin probarla (p. 139).
 */
import { randomUUID } from 'node:crypto';
import type { DiscoveryCheckBody, TrackProgressBody, TrackUpdateBody } from '@gme/contracts';
import { elements, type StoredTrack } from '@gme/db';
import * as engine from '@gme/engine';
import { and, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict, notFound, ruleViolation } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import {
  currentLists,
  diceFor,
  fateInput,
  meaningTable,
  type PlayContext,
  type PlayDeps,
  play,
  push,
  randomEvent,
  requireScene,
} from './service.ts';

type Body<T extends z.ZodType> = z.output<T>;

/** Puntos que da el Punto crítico que provoca el propio marcador (p. 134, «Flashpoint +2»). */
const TRIGGERED_FLASHPOINT_POINTS = 2;

export const tracksOf = (ctx: PlayContext): readonly StoredTrack[] => ctx.advanced.tracks ?? [];

function saveTracks(ctx: PlayContext, tracks: StoredTrack[]): void {
  ctx.advanced = { ...ctx.advanced, tracks };
  ctx.patch.advanced = ctx.advanced;
}

function replaceTrack(ctx: PlayContext, track: StoredTrack): void {
  saveTracks(
    ctx,
    tracksOf(ctx).map((t) => (t.id === track.id ? track : t)),
  );
}

function trackOf(ctx: PlayContext, trackId: string): StoredTrack {
  const track = tracksOf(ctx).find((t) => t.id === trackId);
  if (!track) throw notFound('El marcador de progreso');
  return track;
}

/**
 * Hilos con un marcador activo, o con su Conclusión todavía por ocurrir: nada los cierra antes
 * (p. 138).
 */
export const protectedThreadIds = (ctx: PlayContext): string[] =>
  tracksOf(ctx)
    .filter((t) => t.status === 'active' || t.pendingConclusion)
    .map((t) => t.threadId);

/** Al abrir una escena se puede volver a intentar el descubrimiento (p. 136). */
export function resetDiscoveries(ctx: PlayContext): void {
  if (!tracksOf(ctx).some((t) => t.discoveryBlockedThisScene)) return;
  saveTracks(
    ctx,
    tracksOf(ctx).map((t) => ({ ...t, ...engine.startSceneForTrack(t) })),
  );
}

async function threadName(ctx: PlayContext, threadId: string): Promise<string | null> {
  const [row] = await ctx.tx
    .select({ name: elements.name })
    .from(elements)
    .where(and(eq(elements.id, threadId), eq(elements.campaignId, ctx.loaded.campaign.id)))
    .limit(1);
  return row?.name ?? null;
}

/**
 * Suma puntos a un marcador y deja su evento `trackProgress`. Los Puntos críticos de fase y la
 * Conclusión que provoca ocurren ya (`now`) o quedan pendientes para la escena siguiente.
 */
export async function recordProgress(
  ctx: PlayContext,
  trackId: string,
  change: { kind: engine.ProgressKind; points: number },
  options: { atSceneEnd?: boolean } = {},
): Promise<{ concluded: boolean }> {
  // Entre escenas no hay dónde ocurrir: lo que provoque espera a la siguiente, como en el cierre.
  const later = options.atSceneEnd === true || ctx.scene === null;
  const track = trackOf(ctx, trackId);
  const outcome = engine.addProgress(track, change);
  const update = outcome.value;
  const id = push(
    ctx,
    'trackProgress',
    {
      trackId,
      kind: change.kind,
      points: change.points,
      ...(later && { atSceneEnd: true }),
    },
    {
      value: {
        trackId,
        threadId: track.threadId,
        before: track.points,
        after: update.track.points,
        length: track.length,
        triggeredFlashpointPhases: update.triggeredFlashpointPhases,
        concluded: update.concluded,
      },
      rolls: outcome.rolls,
      trace: outcome.trace,
    },
  );
  await settle(ctx, track, update.track, update, id, later);
  return { concluded: update.concluded };
}

/** Guarda el marcador tras un cambio y hace ocurrir (o deja pendiente) lo que dispara. */
async function settle(
  ctx: PlayContext,
  before: StoredTrack,
  after: engine.ProgressTrack,
  fired: { triggeredFlashpointPhases: readonly number[]; concluded: boolean },
  causeEventId: string,
  later: boolean,
): Promise<void> {
  const next: StoredTrack = {
    ...before,
    ...after,
    pendingFlashpoints: later
      ? [...before.pendingFlashpoints, ...fired.triggeredFlashpointPhases]
      : before.pendingFlashpoints,
    pendingConclusion: before.pendingConclusion || (later && fired.concluded),
  };
  replaceTrack(ctx, next);
  if (later) return;
  await occur(ctx, next.id, fired.triggeredFlashpointPhases.length, fired.concluded, causeEventId);
}

async function occur(
  ctx: PlayContext,
  trackId: string,
  flashpoints: number,
  concluded: boolean,
  causeEventId: string,
): Promise<void> {
  for (let i = 0; i < flashpoints; i++) await flashpoint(ctx, trackId, causeEventId);
  if (concluded) await conclusion(ctx, trackId, causeEventId);
}

/**
 * Punto crítico que provoca el marcador: un Evento Aleatorio con foco «Contexto actual» ligado al
 * hilo (p. 134), que además suma sus 2 puntos.
 */
async function flashpoint(ctx: PlayContext, trackId: string, causeEventId: string): Promise<void> {
  const track = trackOf(ctx, trackId);
  randomEvent(ctx, {
    cause: 'flashpoint',
    causeEventId,
    context: await threadName(ctx, track.threadId),
    forcedFocus: 'currentContext',
  });
  // Un Punto crítico y la Conclusión anotados en el mismo cierre: el marcador ya está lleno.
  if (track.status === 'concluded') return;
  await recordProgress(ctx, trackId, {
    kind: 'triggeredFlashpoint',
    points: TRIGGERED_FLASHPOINT_POINTS,
  });
}

/** Conclusión: un Evento Aleatorio con foco «Contexto actual» para resolver el hilo (p. 139). */
async function conclusion(ctx: PlayContext, trackId: string, causeEventId: string): Promise<void> {
  const track = trackOf(ctx, trackId);
  randomEvent(ctx, {
    cause: 'conclusion',
    causeEventId,
    context: await threadName(ctx, track.threadId),
    forcedFocus: 'currentContext',
  });
}

/** Al empezar una escena: los Puntos críticos y la Conclusión anotados en el cierre anterior. */
export async function occurPending(ctx: PlayContext, causeEventId: string): Promise<void> {
  for (const track of tracksOf(ctx)) {
    if (track.pendingFlashpoints.length === 0 && !track.pendingConclusion) continue;
    replaceTrack(ctx, { ...track, pendingFlashpoints: [], pendingConclusion: false });
    await occur(
      ctx,
      track.id,
      track.pendingFlashpoints.length,
      track.pendingConclusion,
      causeEventId,
    );
  }
}

/** El marcador cuya Conclusión aplazada abre la escena siguiente sin probarla (p. 139). */
export const pendingConclusion = (ctx: PlayContext): StoredTrack | undefined =>
  tracksOf(ctx).find((t) => t.pendingConclusion);

// ── Casos de uso ───────────────────────────────────────────────────────────

/** Crea un marcador para un hilo de la lista, o lo quita (p. 132). */
export function updateTrack(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TrackUpdateBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    if (body.op === 'remove') {
      const track = trackOf(ctx, body.trackId);
      saveTracks(
        ctx,
        tracksOf(ctx).filter((t) => t.id !== track.id),
      );
      push(ctx, 'trackUpdate', body, {
        value: { op: 'remove', trackId: track.id, threadId: track.threadId, length: track.length },
        rolls: [],
        trace: [],
      });
      return;
    }
    const name = await threadName(ctx, body.threadId);
    const listed = currentLists(ctx, 'threads').some((list) =>
      list.slots.some((s) => s.elementId === body.threadId && !s.crossedOut),
    );
    if (name === null || !listed) {
      throw conflict('El marcador necesita un hilo que esté en una lista de hilos.');
    }
    if (protectedThreadIds(ctx).includes(body.threadId)) {
      throw conflict(`«${name}» ya tiene un marcador de progreso abierto.`);
    }
    const track: StoredTrack = {
      ...engine.createProgressTrack(body.length),
      id: randomUUID(),
      threadId: body.threadId,
      pendingFlashpoints: [],
      pendingConclusion: false,
    };
    saveTracks(ctx, [...tracksOf(ctx), track]);
    push(ctx, 'trackUpdate', body, {
      value: { op: 'create', trackId: track.id, threadId: track.threadId, length: track.length },
      rolls: [],
      trace: [],
    });
  });
}

/** Progreso o Punto crítico anotado a mano (p. 133–135). */
export function addTrackProgress(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TrackProgressBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    await recordProgress(ctx, body.trackId, { kind: body.kind, points: body.points });
  });
}

/**
 * Prueba de descubrimiento (p. 135–137): «¿Se descubre algo?» con probabilidad mínima 50/50. Con
 * un Sí se tira en la tabla de descubrimiento y se interpreta con una tabla de significado.
 */
export function discoveryCheck(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof DiscoveryCheckBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    requireScene(ctx);
    const track = trackOf(ctx, body.trackId);
    if (track.status === 'concluded') throw conflict('Ese marcador de progreso ya concluyó.');
    if (track.discoveryBlockedThisScene) {
      throw ruleViolation(
        'Tras un No excepcional no hay más pruebas de descubrimiento en esta escena (p. 136).',
      );
    }
    const tableId = body.meaningTableId ?? ctx.deps.catalog.defaults(ctx.actor.locale).actions;
    const table = meaningTable(ctx, tableId);
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.discoveryCheck(dice.rng, track, fateInput(ctx, body.odds));
    dice.finish();
    const result = outcome.value;
    const id = push(
      ctx,
      'discoveryCheck',
      body,
      {
        ...outcome,
        value: { ...result, trackId: track.id, threadId: track.threadId, before: track.points },
      },
      { source: dice.source },
    );
    const { triggered, suppressed } = result.fate.randomEvent;
    if (triggered && !suppressed) {
      randomEvent(ctx, {
        cause: 'fateQuestion',
        causeEventId: id,
        context: await threadName(ctx, track.threadId),
      });
    }
    if (result.discoveries.length > 0) {
      const meaning = engine.rollMeaning(diceFor(deps, undefined).rng, table);
      push(ctx, 'meaning', { tableId }, meaning, { tables: [tableId] });
    }
    await settle(ctx, track, result.track, result, id, false);
  });
}
