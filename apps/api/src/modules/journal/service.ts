/** Diario de la aventura (docs/03 §3.2). Las notas no forman parte del registro firmado. */
import type {
  CreateJournalEntryRequest,
  JournalEntry,
  UpdateJournalEntryRequest,
} from '@gme/contracts';
import { type Database, journalEntries, oracleEvents, scenes } from '@gme/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, notFound } from '../../http/errors.ts';
import { PLAY_ROLES } from '../campaigns/access.ts';
import type { Actor } from '../identity/actor.ts';
import { adventureFor } from '../play/adventures.ts';

type EntryRow = typeof journalEntries.$inferSelect;

const entryDto = (row: EntryRow): z.input<typeof JournalEntry> => ({
  id: row.id,
  adventureId: row.adventureId,
  sceneId: row.sceneId,
  authorId: row.authorId,
  body: row.body,
  linkedEventIds: row.linkedEventIds,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export async function listJournal(db: Database, actor: Actor, adventureId: string) {
  await adventureFor(db, actor, adventureId);
  const rows = await db
    .select()
    .from(journalEntries)
    .where(eq(journalEntries.adventureId, adventureId))
    .orderBy(asc(journalEntries.createdAt));
  return { entries: rows.map(entryDto) };
}

export async function createJournalEntry(
  db: Database,
  actor: Actor,
  adventureId: string,
  input: z.output<typeof CreateJournalEntryRequest>,
) {
  await adventureFor(db, actor, adventureId, { roles: PLAY_ROLES });
  if (input.sceneId) {
    const [scene] = await db
      .select({ id: scenes.id })
      .from(scenes)
      .where(and(eq(scenes.id, input.sceneId), eq(scenes.adventureId, adventureId)))
      .limit(1);
    if (!scene) throw badRequest('La escena no pertenece a esta aventura.');
  }
  const linked = [...new Set(input.linkedEventIds)];
  if (linked.length > 0) {
    const found = await db
      .select({ id: oracleEvents.id })
      .from(oracleEvents)
      .where(and(eq(oracleEvents.adventureId, adventureId), inArray(oracleEvents.id, linked)));
    if (found.length !== linked.length) {
      throw badRequest('Algún evento enlazado no pertenece a esta aventura.');
    }
  }
  const [row] = await db
    .insert(journalEntries)
    .values({
      adventureId,
      sceneId: input.sceneId ?? null,
      authorId: actor.userId,
      body: input.body,
      linkedEventIds: linked,
    })
    .returning();
  if (!row) throw new Error('No se pudo guardar la nota.');
  return entryDto(row);
}

async function entryFor(db: Database, actor: Actor, entryId: string) {
  const [row] = await db
    .select()
    .from(journalEntries)
    .where(eq(journalEntries.id, entryId))
    .limit(1);
  if (!row) throw notFound('La nota');
  await adventureFor(db, actor, row.adventureId, { roles: PLAY_ROLES });
  return row;
}

export async function updateJournalEntry(
  db: Database,
  actor: Actor,
  entryId: string,
  input: z.output<typeof UpdateJournalEntryRequest>,
) {
  await entryFor(db, actor, entryId);
  const [row] = await db
    .update(journalEntries)
    .set({ body: input.body, updatedAt: new Date() })
    .where(eq(journalEntries.id, entryId))
    .returning();
  if (!row) throw notFound('La nota');
  return entryDto(row);
}

export async function deleteJournalEntry(db: Database, actor: Actor, entryId: string) {
  await entryFor(db, actor, entryId);
  await db.delete(journalEntries).where(eq(journalEntries.id, entryId));
  return { ok: true as const };
}
