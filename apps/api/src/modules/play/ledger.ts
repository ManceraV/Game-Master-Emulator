/**
 * Registro del oráculo: cadena de hashes firmada, solo inserción (docs/01 §1.8.2).
 * Se escribe siempre dentro de la transacción que tiene bloqueada la fila de la aventura, así que
 * `seq` y `prevHash` salen de la cabeza guardada en `adventures` sin carreras.
 */
import { type AdventureLog, computeEventHash, type LedgerBody, OracleEvent } from '@gme/contracts';
import { adventures, type Database, type Executor, oracleEvents } from '@gme/db';
import { ENGINE_VERSION, type DiceRoll, type TraceStep } from '@gme/engine';
import { and, asc, desc, eq, inArray, lt } from 'drizzle-orm';
import type { z } from 'zod';
import { displayNames } from '../campaigns/members.ts';
import type { Actor } from '../identity/actor.ts';
import type { OracleSigner } from './signer.ts';

type EventRow = typeof oracleEvents.$inferSelect;
export type OracleEventKind = z.infer<typeof OracleEvent>['kind'];
export type OracleEventDto = z.infer<typeof OracleEvent>;

export interface PendingEvent {
  /** Se genera al crear el evento para que otros eventos de la jugada puedan citarlo. */
  id: string;
  kind: OracleEventKind;
  sceneId: string | null;
  input: unknown;
  value: unknown;
  rolls: readonly DiceRoll[];
  trace: readonly TraceStep[];
  rollSource: 'server' | 'manual';
  contentVersions: Record<string, string>;
  retconOf?: string;
}

export interface ChainHead {
  adventureId: string;
  nextSeq: number;
  headHash: string | null;
}

/** JSON → `jsonb` → JSON debe dar lo mismo que se hasheó: se normaliza antes. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Inserta los eventos en orden y devuelve la nueva cabeza. El llamador actualiza `adventures`
 * (`nextSeq`, `headHash`, `version`) en la misma transacción.
 */
export async function appendEvents(
  tx: Executor,
  signer: OracleSigner,
  actor: Actor,
  head: ChainHead,
  pending: readonly PendingEvent[],
  now: () => Date,
): Promise<{ head: ChainHead; rows: EventRow[] }> {
  let { nextSeq, headHash } = head;
  const rows: EventRow[] = [];
  for (const event of pending) {
    const createdAt = now();
    const body: LedgerBody = {
      id: event.id,
      adventureId: head.adventureId,
      sceneId: event.sceneId,
      seq: nextSeq,
      kind: event.kind,
      actorType: actor.type,
      actorId: actor.userId,
      rollSource: event.rollSource,
      engineVersion: ENGINE_VERSION,
      contentVersions: event.contentVersions,
      input: plain(event.input),
      value: plain(event.value),
      rolls: plain(event.rolls),
      trace: plain(event.trace),
      createdAt: createdAt.toISOString(),
    };
    const hash = await computeEventHash(headHash, body);
    const [row] = await tx
      .insert(oracleEvents)
      .values({
        id: body.id,
        adventureId: body.adventureId,
        sceneId: body.sceneId,
        seq: body.seq,
        kind: event.kind,
        actorType: actor.type,
        actorId: body.actorId,
        input: body.input,
        value: body.value,
        trace: body.trace,
        rolls: body.rolls,
        rollSource: event.rollSource,
        engineVersion: body.engineVersion,
        contentVersions: body.contentVersions,
        prevHash: headHash,
        hash,
        signature: signer.sign(hash),
        retconOf: event.retconOf ?? null,
        createdAt,
      })
      .returning();
    if (!row) throw new Error('No se pudo escribir el evento.');
    rows.push(row);
    headHash = hash;
    nextSeq++;
  }
  return { head: { adventureId: head.adventureId, nextSeq, headHash }, rows };
}

/** Guarda la nueva cabeza y sube la versión de la aventura. */
export async function saveHead(
  tx: Executor,
  head: ChainHead,
  version: number,
  extra: Partial<typeof adventures.$inferInsert> = {},
): Promise<void> {
  await tx
    .update(adventures)
    .set({
      ...extra,
      nextSeq: head.nextSeq,
      headHash: head.headHash,
      version: version + 1,
      updatedAt: new Date(),
    })
    .where(eq(adventures.id, head.adventureId));
}

// ── Lectura ────────────────────────────────────────────────────────────────

/** Tramo `[fromSeq, toSeq)` que deshizo una vuelta atrás que sigue en pie (D24). */
export interface UndoneRange {
  eventId: string;
  fromSeq: number;
  toSeq: number;
  reason: string;
}

/**
 * Lo que está deshecho en la aventura. Cada vuelta atrás deshace hasta sí misma; si otra posterior
 * la deshizo a ella, no cuenta: lo suyo vuelve a valer.
 */
export async function undoneRanges(db: Executor, adventureId: string): Promise<UndoneRange[]> {
  const rows = await db
    .select({
      id: oracleEvents.id,
      seq: oracleEvents.seq,
      input: oracleEvents.input,
      value: oracleEvents.value,
    })
    .from(oracleEvents)
    .where(and(eq(oracleEvents.adventureId, adventureId), eq(oracleEvents.kind, 'backtrack')))
    .orderBy(desc(oracleEvents.seq));
  const ranges: UndoneRange[] = [];
  let undoneFrom = Infinity;
  for (const row of rows) {
    if (row.seq >= undoneFrom) continue;
    const { fromSeq } = row.value as { fromSeq: number };
    const { reason } = row.input as { reason?: string };
    ranges.push({ eventId: row.id, fromSeq, toSeq: row.seq, reason: reason ?? '' });
    undoneFrom = fromSeq;
  }
  return ranges;
}

export const undoneBy = (ranges: readonly UndoneRange[], seq: number): UndoneRange | undefined =>
  ranges.find((r) => seq >= r.fromSeq && seq < r.toSeq);

async function retconsFor(
  db: Executor,
  ids: readonly string[],
  undone: (row: { adventureId: string; seq: number }) => UndoneRange | undefined,
) {
  if (ids.length === 0) return new Map<string, { eventId: string; reason: string }>();
  const rows = await db
    .select({
      id: oracleEvents.id,
      adventureId: oracleEvents.adventureId,
      seq: oracleEvents.seq,
      retconOf: oracleEvents.retconOf,
      input: oracleEvents.input,
    })
    .from(oracleEvents)
    .where(inArray(oracleEvents.retconOf, [...ids]));
  const map = new Map<string, { eventId: string; reason: string }>();
  for (const row of rows) {
    // Si también se deshizo el retcon, la tarjeta vuelve a valer.
    if (row.retconOf === null || undone(row)) continue;
    const reason = (row.input as { reason?: unknown }).reason;
    map.set(row.retconOf, { eventId: row.id, reason: typeof reason === 'string' ? reason : '' });
  }
  return map;
}

/** Fila → DTO validado con el contrato (si el registro y el contrato divergen, falla aquí). */
export async function eventDtos(
  db: Executor,
  rows: readonly EventRow[],
): Promise<OracleEventDto[]> {
  const ranges = new Map<string, UndoneRange[]>();
  for (const adventureId of new Set(rows.map((r) => r.adventureId))) {
    ranges.set(adventureId, await undoneRanges(db, adventureId));
  }
  const undone = (row: { adventureId: string; seq: number }) =>
    undoneBy(ranges.get(row.adventureId) ?? [], row.seq);
  const retcons = await retconsFor(
    db,
    rows.map((r) => r.id),
    undone,
  );
  const cancelled = (row: EventRow) => {
    const range = undone(row);
    return range
      ? { eventId: range.eventId, reason: range.reason, backtrack: true }
      : (retcons.get(row.id) ?? null);
  };
  // Autoría para la mesa compartida (D14); va en el DTO, nunca en el cuerpo firmado.
  const names = await displayNames(
    db,
    rows.map((r) => r.actorId),
  );
  return rows.map((row) =>
    OracleEvent.parse({
      id: row.id,
      adventureId: row.adventureId,
      sceneId: row.sceneId,
      seq: row.seq,
      kind: row.kind,
      actorType: row.actorType,
      actorId: row.actorId,
      actorName: names.get(row.actorId) ?? null,
      rollSource: row.rollSource,
      engineVersion: row.engineVersion,
      contentVersions: row.contentVersions,
      input: row.input,
      value: row.value,
      rolls: row.rolls,
      trace: row.trace,
      createdAt: row.createdAt.toISOString(),
      prevHash: row.prevHash,
      hash: row.hash,
      signature: row.signature,
      retconnedBy: cancelled(row),
    }),
  );
}

export async function eventsPage(
  db: Database,
  adventureId: string,
  query: { before?: number | undefined; limit: number },
) {
  const rows = await db
    .select()
    .from(oracleEvents)
    .where(
      query.before === undefined
        ? eq(oracleEvents.adventureId, adventureId)
        : and(eq(oracleEvents.adventureId, adventureId), lt(oracleEvents.seq, query.before)),
    )
    .orderBy(desc(oracleEvents.seq))
    .limit(query.limit + 1);
  const hasMore = rows.length > query.limit;
  const page = rows.slice(0, query.limit).reverse();
  return {
    events: await eventDtos(db, page),
    nextBefore: hasMore ? (page[0]?.seq ?? null) : null,
  };
}

export async function eventRow(db: Executor, eventId: string): Promise<EventRow | undefined> {
  const [row] = await db.select().from(oracleEvents).where(eq(oracleEvents.id, eventId)).limit(1);
  return row;
}

export async function exportLog(
  db: Database,
  signer: OracleSigner,
  adventureId: string,
  now: Date,
): Promise<z.input<typeof AdventureLog>> {
  const rows = await db
    .select()
    .from(oracleEvents)
    .where(eq(oracleEvents.adventureId, adventureId))
    .orderBy(asc(oracleEvents.seq));
  return {
    format: 'gme-oracle-log/v1',
    adventureId,
    exportedAt: now.toISOString(),
    publicKey: { alg: 'Ed25519', kid: signer.kid, spki: signer.spki },
    events: await eventDtos(db, rows),
  };
}
