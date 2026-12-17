/**
 * Crónica (D33, docs/14): la aventura como libro. Lo jugado no se guarda aparte: cada capítulo se
 * arma al leerlo con el registro, el diario y las ilustraciones, así que corregir al GM o volver
 * atrás (D24) también corrige el libro. Solo se guardan las versiones pulidas.
 */
import { keyMoment, narrationLines, plainNarration } from '@gme/content';
import type {
  ChapterVersion,
  Chronicle,
  ChronicleBlock,
  ChronicleChapter,
  UpdateChapterRequest,
} from '@gme/contracts';
import {
  chronicleChapters,
  type Database,
  elements,
  type Executor,
  illustrations,
  journalEntries,
  oracleEvents,
  playerCharacters,
  scenes,
} from '@gme/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict, notFound } from '../../http/errors.ts';
import { PLAY_ROLES } from '../campaigns/access.ts';
import { displayNames } from '../campaigns/members.ts';
import type { Actor } from '../identity/actor.ts';
import { adventureFor, sceneCounts } from '../play/adventures.ts';
import { eventDtos, type OracleEventDto } from '../play/ledger.ts';

type Locale = Actor['locale'];
type SceneRow = typeof scenes.$inferSelect;
type Narration = Extract<OracleEventDto, { kind: 'narration' }>;

/** Lo que puede salir en el libro: lo que se contó y lo que da momentos clave. */
const TOLD = [
  'narration',
  'fateQuestion',
  'npcBehavior',
  'npcStatistic',
  'discoveryCheck',
  'systemRoll',
] as const;

/** Un bloque con su sitio: a la misma hora, primero lo narrado y luego lo que lo acompaña. */
interface Placed {
  at: number;
  rank: number;
  block: ChronicleBlock;
}
const RANK: Readonly<Record<ChronicleBlock['type'], number>> = {
  moment: 0,
  narration: 1,
  illustration: 2,
  note: 3,
};

interface Draft {
  scene: SceneRow | null;
  summary: string | null;
  placed: Placed[];
  /** Última vez que cambió lo que cuenta la escena. */
  changedAt: number;
}

function narrationBlock(event: Narration): ChronicleBlock | null {
  const lines = narrationLines(event.input.text).flatMap(({ speaker, raw }) => {
    const text = plainNarration(raw);
    return text ? [{ speaker, text }] : [];
  });
  return lines.length > 0
    ? { type: 'narration', eventId: event.id, lines, at: event.createdAt }
    : null;
}

export async function getChronicle(
  db: Database,
  actor: Actor,
  adventureId: string,
  locale: Locale,
): Promise<z.input<typeof Chronicle>> {
  const { adventure, campaign } = await adventureFor(db, actor, adventureId);
  const [sceneRows, eventRows, entryRows, pictureRows, chapterRows, heroes, elementRows] =
    await Promise.all([
      db.select().from(scenes).where(sceneCounts(adventureId)).orderBy(asc(scenes.number)),
      db
        .select()
        .from(oracleEvents)
        .where(and(eq(oracleEvents.adventureId, adventureId), inArray(oracleEvents.kind, TOLD)))
        .orderBy(asc(oracleEvents.seq)),
      db
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.adventureId, adventureId))
        .orderBy(asc(journalEntries.createdAt)),
      db
        .select()
        .from(illustrations)
        .where(and(eq(illustrations.adventureId, adventureId), eq(illustrations.status, 'ready')))
        .orderBy(asc(illustrations.createdAt)),
      db.select().from(chronicleChapters).where(eq(chronicleChapters.adventureId, adventureId)),
      db
        .select({
          id: playerCharacters.id,
          name: playerCharacters.name,
          concept: playerCharacters.concept,
        })
        .from(playerCharacters)
        .where(eq(playerCharacters.campaignId, campaign.id))
        .orderBy(asc(playerCharacters.createdAt)),
      db
        .select({ id: elements.id, name: elements.name })
        .from(elements)
        .where(eq(elements.campaignId, campaign.id)),
    ]);
  const events = await eventDtos(db, eventRows);
  const names = await displayNames(db, [
    ...entryRows.map((e) => e.authorId),
    ...chapterRows.flatMap((c) => c.authorId ?? []),
  ]);
  const elementNames = new Map(elementRows.map((e) => [e.id, e.name]));

  const prologue: Draft = { scene: null, summary: null, placed: [], changedAt: 0 };
  const drafts = new Map<string, Draft>(
    sceneRows.map((scene) => [
      scene.id,
      { scene, summary: scene.summary, placed: [], changedAt: 0 },
    ]),
  );
  const inOrder = [...drafts.values()];
  /** El capítulo de algo sin escena (o de una que se deshizo): la última que había empezado. */
  const draftOf = (sceneId: string | null, at: Date): Draft =>
    (sceneId === null ? undefined : drafts.get(sceneId)) ??
    inOrder.findLast((d) => d.scene !== null && d.scene.startedAt <= at) ??
    prologue;
  const place = (draft: Draft, block: ChronicleBlock, at = Date.parse(block.at)) => {
    draft.placed.push({ at, rank: RANK[block.type], block });
  };

  // ── Lo que se contó ──────────────────────────────────────────────────────
  const cancelled = await cancelDates(db, events);
  const eventAt = new Map<string, { sceneId: string | null; at: Date; undone: boolean }>();
  for (const event of events) {
    const at = new Date(event.createdAt);
    const undone = event.retconnedBy?.backtrack === true;
    eventAt.set(event.id, { sceneId: event.sceneId, at, undone });
    const draft = draftOf(event.sceneId, at);
    if (event.retconnedBy) {
      if (event.kind === 'narration' && event.sceneId !== null && drafts.has(event.sceneId)) {
        const when = cancelled.get(event.retconnedBy.eventId) ?? 0;
        draft.changedAt = Math.max(draft.changedAt, when);
      }
      continue;
    }
    if (event.kind === 'narration') {
      draft.changedAt = Math.max(draft.changedAt, at.getTime());
      const block = narrationBlock(event);
      if (block) place(draft, block);
      continue;
    }
    const moment = keyMoment(event, locale, { elementName: (id) => elementNames.get(id) });
    if (moment) place(draft, { type: 'moment', eventId: event.id, ...moment, at: event.createdAt });
  }

  // ── Diario ───────────────────────────────────────────────────────────────
  const loose: ChronicleBlock[] = [];
  for (const entry of entryRows) {
    const block: ChronicleBlock = {
      type: 'note',
      entryId: entry.id,
      text: entry.body,
      authorName: names.get(entry.authorId) ?? null,
      at: entry.createdAt.toISOString(),
    };
    const draft = entry.sceneId === null ? undefined : drafts.get(entry.sceneId);
    if (!draft) {
      loose.push(block);
    } else if (entry.createdAt.getTime() === draft.scene?.endedAt?.getTime()) {
      // Al cerrar la escena, su resumen se guarda también como nota: vale el que se haya editado.
      draft.summary = entry.body;
    } else place(draft, block);
  }

  for (const picture of pictureRows) {
    // Si ilustra una tarjeta, va justo después de ella aunque se pintara más tarde.
    const told = picture.eventId === null ? undefined : eventAt.get(picture.eventId);
    // Lo que retrata se deshizo al volver atrás: en el diario sigue, pero en la historia no pasó.
    if (told?.undone || (picture.sceneId !== null && !drafts.has(picture.sceneId))) continue;
    place(
      draftOf(picture.sceneId ?? told?.sceneId ?? null, told?.at ?? picture.createdAt),
      {
        type: 'illustration',
        illustrationId: picture.id,
        caption: picture.caption,
        width: picture.width,
        height: picture.height,
        at: picture.createdAt.toISOString(),
      },
      (told?.at ?? picture.createdAt).getTime(),
    );
  }

  // ── Capítulos ────────────────────────────────────────────────────────────
  const polished = new Map(chapterRows.map((c) => [c.sceneId, c]));
  const chapters = [prologue, ...inOrder].flatMap((draft): z.input<typeof ChronicleChapter>[] => {
    const { scene, summary } = draft;
    const written = scene ? polished.get(scene.id) : undefined;
    const blocks = draft.placed.sort((a, b) => a.at - b.at || a.rank - b.rank).map((p) => p.block);
    if (blocks.length === 0 && summary === null && !written) return [];
    return [
      {
        sceneId: scene?.id ?? null,
        number: scene?.number ?? null,
        summary,
        startedAt: scene?.startedAt.toISOString() ?? null,
        endedAt: scene?.endedAt?.toISOString() ?? null,
        blocks,
        polished: written
          ? {
              title: written.title,
              body: written.body,
              source: written.source,
              authorName: written.authorId === null ? null : (names.get(written.authorId) ?? null),
              writtenAt: written.writtenAt.toISOString(),
              stale: draft.changedAt > written.writtenAt.getTime(),
            }
          : null,
        version: written?.chosen ? 'polished' : 'played',
      },
    ];
  });

  return {
    adventure: { id: adventure.id, title: adventure.title, number: adventure.number },
    campaign: { id: campaign.id, title: campaign.title },
    heroes: heroes.map((h) => ({ ...h, concept: h.concept || null })),
    startedAt: sceneRows[0]?.startedAt.toISOString() ?? null,
    endedAt: sceneRows.at(-1)?.endedAt?.toISOString() ?? null,
    chapters,
    loose,
  };
}

/** Cuándo se anuló cada narración anulada: un capítulo pulido antes de eso quedó viejo. */
async function cancelDates(db: Executor, events: readonly OracleEventDto[]) {
  const ids = [
    ...new Set(
      events.flatMap((e) => (e.kind === 'narration' ? (e.retconnedBy?.eventId ?? []) : [])),
    ),
  ];
  if (ids.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ id: oracleEvents.id, createdAt: oracleEvents.createdAt })
    .from(oracleEvents)
    .where(inArray(oracleEvents.id, ids));
  return new Map(rows.map((r) => [r.id, r.createdAt.getTime()]));
}

// ── Versión pulida ─────────────────────────────────────────────────────────

async function chapterFor(db: Database, actor: Actor, adventureId: string, sceneId: string) {
  await adventureFor(db, actor, adventureId, { roles: PLAY_ROLES });
  const [scene] = await db
    .select({ id: scenes.id })
    .from(scenes)
    .where(and(eq(scenes.id, sceneId), sceneCounts(adventureId)))
    .limit(1);
  if (!scene) throw notFound('La escena');
  const [chapter] = await db
    .select()
    .from(chronicleChapters)
    .where(eq(chronicleChapters.sceneId, sceneId))
    .limit(1);
  return chapter;
}

export async function writeChapter(
  db: Database,
  actor: Actor,
  input: {
    adventureId: string;
    sceneId: string;
    title: string | null;
    body: string;
    version?: z.output<typeof ChapterVersion>;
    /** Claude solo pisa lo que escribió una persona si la mesa se lo pidió. */
    overwrite: boolean;
  },
  now: () => Date,
): Promise<void> {
  const { adventureId, sceneId, title, body, version = 'polished', overwrite } = input;
  const existing = await chapterFor(db, actor, adventureId, sceneId);
  if (existing?.source === 'user' && !overwrite) {
    throw conflict('Alguien de la mesa escribió o corrigió este capítulo a mano.');
  }
  const text = {
    title: title === '' ? null : title,
    body,
    source: actor.type,
    authorId: actor.userId,
    chosen: version === 'polished',
    writtenAt: now(),
  };
  await db
    .insert(chronicleChapters)
    .values({ adventureId, sceneId, ...text })
    .onConflictDoUpdate({ target: chronicleChapters.sceneId, set: text });
}

export async function updateChapter(
  db: Database,
  actor: Actor,
  adventureId: string,
  sceneId: string,
  input: z.output<typeof UpdateChapterRequest>,
  now: () => Date,
) {
  const { title, body, version } = input;
  if (body !== undefined) {
    const text = { adventureId, sceneId, title: title ?? null, body, overwrite: true };
    await writeChapter(db, actor, { ...text, ...(version && { version }) }, now);
    return { ok: true as const };
  }
  const existing = await chapterFor(db, actor, adventureId, sceneId);
  if (!existing) throw badRequest('Este capítulo aún no tiene una versión pulida.');
  await db
    .update(chronicleChapters)
    .set({ chosen: version === 'polished' })
    .where(eq(chronicleChapters.sceneId, sceneId));
  return { ok: true as const };
}

export async function deleteChapter(
  db: Database,
  actor: Actor,
  adventureId: string,
  sceneId: string,
) {
  const existing = await chapterFor(db, actor, adventureId, sceneId);
  if (!existing) throw notFound('La versión pulida');
  await db.delete(chronicleChapters).where(eq(chronicleChapters.sceneId, sceneId));
  return { ok: true as const };
}
