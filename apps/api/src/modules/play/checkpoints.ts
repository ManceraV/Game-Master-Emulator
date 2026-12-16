/**
 * Puntos de retorno (D24): el estado de la aventura justo antes de cada jugada que lo cambia, y cómo
 * volver a él. Aquí no se decide hasta dónde volver (`backtrack.ts`).
 */
import {
  adventureCheckpoints,
  campaigns,
  type CheckpointState,
  type Executor,
  journalEntries,
  lists,
  playerCharacters,
  scenes,
} from '@gme/db';
import { and, asc, desc, eq, isNull, lt, notInArray } from 'drizzle-orm';
import type { LoadedAdventure, StoredList } from './adventures.ts';

/** Con esto alcanza para varias sesiones; lo anterior ya no se puede deshacer. */
export const CHECKPOINTS_KEPT = 150;

export async function takeCheckpoint(
  tx: Executor,
  { adventure, campaign }: LoadedAdventure,
  storedLists: readonly StoredList[],
): Promise<CheckpointState> {
  const sceneRows = await tx
    .select()
    .from(scenes)
    .where(and(eq(scenes.adventureId, adventure.id), isNull(scenes.undoneAt)))
    .orderBy(asc(scenes.number));
  const isTor = campaign.ruleset === 'tor-strider';
  return {
    chaosFactor: adventure.chaosFactor,
    lastFocusChoiceWindow: adventure.lastFocusChoiceWindow,
    advanced: adventure.advanced,
    lists: storedLists.map((l) => ({
      id: l.id,
      kind: l.kind,
      label: l.label,
      isDefault: l.main,
      slots: l.slots.map((s) => ({ ...s })),
    })),
    scenes: sceneRows.map((s) => ({
      id: s.id,
      number: s.number,
      summary: s.summary,
      pcInControl: s.pcInControl,
      chaosAfter: s.chaosAfter,
      endedAt: s.endedAt?.toISOString() ?? null,
    })),
    ...(isTor && {
      tor: {
        systemState: campaign.systemState,
        heroes: await tx
          .select({ id: playerCharacters.id, sheet: playerCharacters.sheet })
          .from(playerCharacters)
          .where(eq(playerCharacters.campaignId, campaign.id)),
      },
    }),
  };
}

export async function saveCheckpoint(
  tx: Executor,
  adventureId: string,
  range: { seq: number; endSeq: number },
  state: CheckpointState,
): Promise<void> {
  await tx.insert(adventureCheckpoints).values({ adventureId, ...range, state });
  const [oldest] = await tx
    .select({ seq: adventureCheckpoints.seq })
    .from(adventureCheckpoints)
    .where(eq(adventureCheckpoints.adventureId, adventureId))
    .orderBy(desc(adventureCheckpoints.seq))
    .offset(CHECKPOINTS_KEPT - 1)
    .limit(1);
  if (oldest) {
    await tx
      .delete(adventureCheckpoints)
      .where(
        and(
          eq(adventureCheckpoints.adventureId, adventureId),
          lt(adventureCheckpoints.seq, oldest.seq),
        ),
      );
  }
}

/** Los tramos de jugadas que tienen punto de retorno, en orden. */
export async function checkpointRanges(db: Executor, adventureId: string) {
  return db
    .select({ seq: adventureCheckpoints.seq, endSeq: adventureCheckpoints.endSeq })
    .from(adventureCheckpoints)
    .where(eq(adventureCheckpoints.adventureId, adventureId))
    .orderBy(asc(adventureCheckpoints.seq));
}

export async function checkpointAt(
  db: Executor,
  adventureId: string,
  seq: number,
): Promise<CheckpointState> {
  const [row] = await db
    .select({ state: adventureCheckpoints.state })
    .from(adventureCheckpoints)
    .where(
      and(eq(adventureCheckpoints.adventureId, adventureId), eq(adventureCheckpoints.seq, seq)),
    )
    .limit(1);
  if (!row) throw new Error(`Falta el punto de retorno ${String(seq)} de ${adventureId}.`);
  return row.state;
}

/**
 * Deja escenas, listas, diario y Compañía como estaban. El Caos y las reglas avanzadas van en la
 * fila de la aventura: las guarda quien llama, con la cabeza del registro.
 */
export async function restoreCheckpoint(
  tx: Executor,
  { adventure, campaign }: LoadedAdventure,
  state: CheckpointState,
  authorId: string,
  now: Date,
): Promise<void> {
  await restoreScenes(tx, adventure.id, state, authorId, now);

  await tx.delete(lists).where(eq(lists.adventureId, adventure.id));
  await tx.insert(lists).values(
    state.lists.map((l) => ({
      ...l,
      adventureId: adventure.id,
      slots: l.slots.map((s) => ({ ...s })),
    })),
  );

  if (state.tor) {
    await tx
      .update(campaigns)
      .set({ systemState: state.tor.systemState, updatedAt: now })
      .where(eq(campaigns.id, campaign.id));
    // A quien se unió después a la Compañía no se le echa, y quien ya no está no vuelve.
    for (const hero of state.tor.heroes) {
      await tx
        .update(playerCharacters)
        .set({ sheet: hero.sheet, updatedAt: now })
        .where(and(eq(playerCharacters.id, hero.id), eq(playerCharacters.campaignId, campaign.id)));
    }
  }
}

async function restoreScenes(
  tx: Executor,
  adventureId: string,
  state: CheckpointState,
  authorId: string,
  now: Date,
): Promise<void> {
  const before = await tx.select().from(scenes).where(eq(scenes.adventureId, adventureId));
  const kept = new Map(state.scenes.map((s) => [s.id, s]));

  // Primero se apartan las que sobran: dos escenas que cuentan no pueden tener el mismo número.
  await tx
    .update(scenes)
    .set({ undoneAt: now })
    .where(
      and(
        eq(scenes.adventureId, adventureId),
        isNull(scenes.undoneAt),
        ...(kept.size > 0 ? [notInArray(scenes.id, [...kept.keys()])] : []),
      ),
    );
  for (const scene of state.scenes) {
    const { id, summary, pcInControl, chaosAfter, endedAt } = scene;
    await tx
      .update(scenes)
      .set({
        summary,
        pcInControl,
        chaosAfter,
        endedAt: endedAt === null ? null : new Date(endedAt),
        undoneAt: null,
      })
      .where(eq(scenes.id, id));
  }

  // El resumen que el cierre de escena llevó solo al diario sigue la suerte de ese cierre. Las notas
  // de las personas no se tocan (tampoco un resumen que alguien editó).
  for (const row of before) {
    const counted = row.undoneAt === null ? row.summary : null;
    const counts = kept.get(row.id)?.summary ?? null;
    if (counted === counts) continue;
    if (counted !== null) {
      const [entry] = await tx
        .select({ id: journalEntries.id })
        .from(journalEntries)
        .where(and(eq(journalEntries.sceneId, row.id), eq(journalEntries.body, counted)))
        .orderBy(asc(journalEntries.createdAt))
        .limit(1);
      if (entry) await tx.delete(journalEntries).where(eq(journalEntries.id, entry.id));
    }
    if (counts !== null) {
      const endedAt = kept.get(row.id)?.endedAt;
      const at = endedAt ? new Date(endedAt) : now;
      await tx.insert(journalEntries).values({
        adventureId,
        sceneId: row.id,
        authorId,
        body: counts,
        createdAt: at,
        updatedAt: at,
      });
    }
  }
}
