/**
 * Corregir al GM (D24): volver a un punto anterior de la aventura, deshaciendo todo lo que vino
 * después, o dejarle dicho qué contó mal.
 *
 * El registro es de solo inserción: lo deshecho no se borra. Un evento `backtrack` dice desde dónde
 * deja de contar y el estado vuelve al punto de retorno guardado antes de la primera jugada deshecha
 * que cambiaba algo (`checkpoints.ts`). Como también la vuelta atrás tiene su punto de retorno,
 * volver a antes de ella la deshace.
 */
import { randomUUID } from 'node:crypto';
import {
  type BacktrackBody,
  type BacktrackPreview,
  type BacktrackTarget,
  type GmCorrectionBody,
  isRetconnable,
} from '@gme/contracts';
import {
  adventures,
  type CheckpointState,
  type Executor,
  oracleEvents,
  type StoredCorrection,
} from '@gme/db';
import { assertChaosFactor } from '@gme/engine';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict, notFound, ruleViolation } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import {
  adventureFor,
  currentScene,
  lastSceneNumber,
  type LoadedAdventure,
  listsInUse,
  loadLists,
} from './adventures.ts';
import { checkpointAt, checkpointRanges, restoreCheckpoint } from './checkpoints.ts';
import { undoneBy, undoneRanges } from './ledger.ts';
import { dropCorrections, type PlayContext, type PlayDeps, play, push } from './service.ts';

type Target = z.output<typeof BacktrackTarget>;

const eventColumns = {
  id: oracleEvents.id,
  seq: oracleEvents.seq,
  kind: oracleEvents.kind,
  actorType: oracleEvents.actorType,
  input: oracleEvents.input,
  value: oracleEvents.value,
};

/** Lo que aún cuenta de la aventura, en orden. */
async function liveEvents(db: Executor, adventureId: string) {
  const rows = await db
    .select(eventColumns)
    .from(oracleEvents)
    .where(eq(oracleEvents.adventureId, adventureId))
    .orderBy(asc(oracleEvents.seq));
  const ranges = await undoneRanges(db, adventureId);
  return rows.filter((r) => !undoneBy(ranges, r.seq));
}
type LiveEvent = Awaited<ReturnType<typeof liveEvents>>[number];

/** Marcas sobre la partida, no jugadas: «deshacer la última jugada» las pasa por alto. */
const NOT_A_PLAY: ReadonlySet<string> = new Set(['backtrack', 'gmCorrection', 'retcon']);

/** Evento del que otro es consecuencia, aunque la jugada no dejara punto de retorno. */
function causeOf(event: LiveEvent, previous: LiveEvent | undefined): boolean {
  if (!previous) return false;
  const { causeEventId, replaces } = event.input as { causeEventId?: unknown; replaces?: unknown };
  if (causeEventId === previous.id) return true;
  return (
    typeof replaces === 'string' &&
    previous.kind === 'retcon' &&
    (previous.input as { targetEventId?: unknown }).targetEventId === replaces
  );
}

interface Plan {
  first: LiveEvent;
  undone: LiveEvent[];
  state: CheckpointState | null;
}

/** Decide desde qué evento se deshace y a qué estado se vuelve. */
async function planBacktrack(
  db: Executor,
  { adventure, campaign }: LoadedAdventure,
  target: Target,
): Promise<Plan> {
  const live = await liveEvents(db, adventure.id);
  const ranges = await checkpointRanges(db, adventure.id);

  let wanted: LiveEvent | undefined;
  if (target.to === 'event') {
    wanted = live.find((e) => e.id === target.eventId);
    if (!wanted) {
      const [known] = await db
        .select({ id: oracleEvents.id })
        .from(oracleEvents)
        .where(and(eq(oracleEvents.id, target.eventId), eq(oracleEvents.adventureId, adventure.id)))
        .limit(1);
      if (!known) throw notFound('El evento');
      throw conflict('Esa jugada ya está deshecha.');
    }
  } else if (target.to === 'lastPlay') {
    wanted = live.findLast((e) => !NOT_A_PLAY.has(e.kind));
    if (!wanted) throw conflict('No hay ninguna jugada que deshacer.');
  } else {
    const opening = live.findLast((e) => e.kind === 'firstScene' || e.kind === 'sceneTest');
    if (!opening) throw conflict('La aventura aún no tiene ninguna escena.');
    const range = ranges.find((r) => opening.seq >= r.seq && opening.seq < r.endSeq);
    if (!range) throw tooOld();
    wanted = live.find((e) => e.seq >= range.endSeq);
    if (!wanted) throw conflict('La escena acaba de empezar: no hay nada que deshacer.');
  }

  // Una jugada se deshace entera: se retrocede hasta su primer evento.
  const range = ranges.find((r) => wanted.seq >= r.seq && wanted.seq < r.endSeq);
  let index = live.indexOf(wanted);
  if (range) index = live.findIndex((e) => e.seq >= range.seq);
  else {
    for (let e = live[index]; e && causeOf(e, live[index - 1]); e = live[index]) index--;
  }
  const first = live[index];
  if (!first) throw new Error('La jugada no tiene primer evento.');
  const undone = live.slice(index);

  // El estado de ese punto es el de la primera jugada deshecha que cambió algo. Las de antes de que
  // hubiera puntos de retorno (o ya descartados) solo se pueden deshacer si no cambiaron nada.
  const oldest = ranges[0]?.seq ?? Infinity;
  if (undone.some((e) => e.seq < oldest && !NOT_A_PLAY.has(e.kind) && !isRetconnable(e))) {
    throw tooOld();
  }
  const next = ranges.find((r) => r.seq >= first.seq);
  const state = next ? await checkpointAt(db, adventure.id, next.seq) : null;
  if (state?.tor) {
    const [later] = await db
      .select({ id: adventures.id })
      .from(adventures)
      .where(and(eq(adventures.campaignId, campaign.id), gt(adventures.number, adventure.number)))
      .limit(1);
    if (later) {
      throw conflict(
        'La Compañía ya siguió en otra aventura: volver atrás en esta cambiaría a sus héroes.',
      );
    }
  }
  return { first, undone, state };
}

const tooOld = () =>
  conflict('Ese punto queda demasiado atrás: ya no se guarda cómo estaba la partida entonces.');

async function previewOf(
  db: Executor,
  { adventure }: LoadedAdventure,
  { first, undone, state }: Plan,
): Promise<z.input<typeof BacktrackPreview>> {
  const before = adventure.chaosFactor;
  const after = state?.chaosFactor ?? before;
  assertChaosFactor(before);
  assertChaosFactor(after);
  const last = state?.scenes.at(-1);
  const number = state ? last?.number : await lastSceneNumber(db, adventure.id);
  const open = state ? last?.endedAt === null : (await currentScene(db, adventure.id)) !== null;
  return {
    fromSeq: first.seq,
    undone: undone.length,
    scene: number ? { number, open } : null,
    chaos: { before, after },
    restores: state !== null,
  };
}

export async function previewBacktrack(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  target: Target,
) {
  const loaded = await adventureFor(deps.db, actor, adventureId);
  return previewOf(deps.db, loaded, await planBacktrack(deps.db, loaded, target));
}

export function backtrack(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: z.output<typeof BacktrackBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    const plan = await planBacktrack(ctx.tx, ctx.loaded, body);
    const value = await previewOf(ctx.tx, ctx.loaded, plan);
    if (plan.state) await goBack(ctx, plan.state);

    const gone = new Set(plan.undone.map((e) => e.id));
    dropCorrections(ctx, (c) => c.targetEventId !== null && gone.has(c.targetEventId));
    const reason = body.reason || undefined;
    const id = push(
      ctx,
      'backtrack',
      { to: body.to, targetEventId: plan.first.id, ...(reason && { reason }) },
      { value, rolls: [], trace: [] },
    );
    // Claude no ve la web: si dirige la partida, se entera en su próxima jugada.
    if (actor.type === 'user' && (await hasMcpGm(ctx))) {
      addCorrection(ctx, { kind: 'backtrack', text: reason ?? '', targetEventId: id });
    }
  });
}

async function goBack(ctx: PlayContext, state: CheckpointState): Promise<void> {
  await restoreCheckpoint(ctx.tx, ctx.loaded, state, ctx.actor.userId, ctx.deps.now());
  // La sesión de juego y las correcciones son de la mesa, no de la historia: no retroceden.
  const { session, corrections } = ctx.advanced;
  const story = { ...state.advanced };
  delete story.session;
  delete story.corrections;
  ctx.advanced = { ...story, ...(session && { session }), ...(corrections && { corrections }) };
  ctx.storedLists = await loadLists(ctx.tx, ctx.loaded.adventure.id);
  ctx.lists = listsInUse(ctx.storedLists, ctx.advanced);
  ctx.scene = await currentScene(ctx.tx, ctx.loaded.adventure.id);
  ctx.lastSceneNumber = await lastSceneNumber(ctx.tx, ctx.loaded.adventure.id);
  assertChaosFactor(state.chaosFactor);
  ctx.chaos = state.chaosFactor;
  ctx.patch = {
    chaosFactor: state.chaosFactor,
    lastFocusChoiceWindow: state.lastFocusChoiceWindow,
    advanced: ctx.advanced,
  };
}

async function hasMcpGm(ctx: PlayContext): Promise<boolean> {
  const [row] = await ctx.tx
    .select({ id: oracleEvents.id })
    .from(oracleEvents)
    .where(
      and(
        eq(oracleEvents.adventureId, ctx.loaded.adventure.id),
        eq(oracleEvents.actorType, 'mcpClient'),
      ),
    )
    .limit(1);
  return row !== undefined;
}

// ── Correcciones al GM ─────────────────────────────────────────────────────

const MAX_CORRECTIONS = 20;

function addCorrection(
  ctx: PlayContext,
  correction: Pick<StoredCorrection, 'kind' | 'text' | 'targetEventId'>,
): StoredCorrection {
  const pending = ctx.advanced.corrections ?? [];
  if (pending.length >= MAX_CORRECTIONS) {
    throw ruleViolation('Hay demasiadas correcciones pendientes: den por resuelta alguna antes.');
  }
  const added = {
    ...correction,
    id: randomUUID(),
    userId: ctx.actor.userId,
    createdAt: ctx.deps.now().toISOString(),
  };
  ctx.advanced = { ...ctx.advanced, corrections: [...pending, added] };
  ctx.patch.advanced = ctx.advanced;
  return added;
}

export function correctGm(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: z.output<typeof GmCorrectionBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    if (body.op === 'resolve') {
      const found = ctx.advanced.corrections?.find((c) => c.id === body.correctionId);
      if (!found) throw notFound('La corrección');
      dropCorrections(ctx, (c) => c.id === found.id);
      // Enterarse de una vuelta atrás no es una jugada: no deja tarjeta.
      if (found.kind === 'backtrack') return;
      push(ctx, 'gmCorrection', body, {
        value: { correctionId: found.id, text: found.text },
        rolls: [],
        trace: [],
      });
      return;
    }
    const targetEventId = body.targetEventId ?? null;
    if (targetEventId !== null) {
      const live = await liveEvents(ctx.tx, adventureId);
      if (!live.some((e) => e.id === targetEventId)) throw notFound('El evento');
    }
    const { id, text } = addCorrection(ctx, { kind: 'note', text: body.text, targetEventId });
    push(ctx, 'gmCorrection', body, {
      value: { correctionId: id, text },
      rolls: [],
      trace: [],
    });
  });
}
