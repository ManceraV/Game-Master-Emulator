/**
 * Aventuras: creación (con arrastre de listas y caos, p. 113–114) y el estado que lee la Mesa.
 */
import { randomUUID } from 'node:crypto';
import type {
  AdventureState,
  AdventureSummary,
  CreateAdventureRequest,
  Scene,
  TrackDto,
  UpdateAdventureRequest,
} from '@gme/contracts';
import {
  type AdventureAdvanced,
  adventures,
  campaigns,
  type Database,
  elements,
  type Executor,
  lists,
  type ListSlotRow,
  playerCharacters,
  scenes,
} from '@gme/db';
import {
  type AdventureList,
  addEntry,
  assertChaosFactor,
  canChooseFocus,
  cleanupList,
  createList,
  LIST_KINDS,
  type ListKind,
  mergeSettings,
  type PerilState,
  type RuleSettings,
} from '@gme/engine';
import { and, asc, count, desc, eq, isNull, max } from 'drizzle-orm';
import type { z } from 'zod';
import { notFound } from '../../http/errors.ts';
import {
  type CampaignRow,
  campaignFor,
  characterDto,
  elementDto,
  PLAY_ROLES,
  type Role,
} from '../campaigns/access.ts';
import { displayNames } from '../campaigns/members.ts';
import { startingBook } from '../books/start.ts';
import type { Actor } from '../identity/actor.ts';

type AdventureRow = typeof adventures.$inferSelect;
type SceneRow = typeof scenes.$inferSelect;

export type AdventureLists = Record<ListKind, AdventureList>;

/** Una lista guardada: la principal de su tipo o una de las añadidas (p. 169). */
export interface StoredList extends AdventureList {
  id: string;
  label: string | null;
  main: boolean;
}

/** Lista que pasa a la aventura siguiente (ya limpiada). */
interface CarriedList extends AdventureList {
  label: string | null;
  main: boolean;
  inUse: boolean;
}

interface NewAdventure {
  campaignId: string;
  number: number;
  title: string;
  chaosFactor: number;
  seedThreads: readonly string[];
  seedCharacters: readonly string[];
  seedFeatures?: readonly string[];
  /** Ajustes propios de esta aventura, encima de los de la campaña. */
  ruleOverrides?: Partial<RuleSettings>;
  /** Listas de la aventura anterior (ya limpiadas) o `null`. */
  carriedLists: readonly CarriedList[] | null;
  /** Marcadores que siguen abiertos en la aventura anterior. */
  advanced?: AdventureAdvanced;
  /** Aventura de la biblioteca de la que sale (D35). */
  bookId?: string | null;
}

/**
 * Inserta la aventura, sus listas (tres principales y las añadidas que se arrastren) y los elementos
 * sembrados. Devuelve su id.
 */
export async function createAdventureRecords(tx: Executor, input: NewAdventure): Promise<string> {
  assertChaosFactor(input.chaosFactor);
  const rows = LIST_KINDS.flatMap((kind) => {
    const carried = (input.carriedLists ?? []).filter((l) => l.kind === kind);
    const all = carried.some((l) => l.main)
      ? carried
      : [{ ...createList(kind), label: null, main: true, inUse: false }, ...carried];
    return all.map((l) => ({ ...l, id: randomUUID() }));
  });
  const inUse = rows.filter((l) => l.inUse && !l.main);
  const [adventure] = await tx
    .insert(adventures)
    .values({
      campaignId: input.campaignId,
      number: input.number,
      title: input.title,
      chaosFactor: input.chaosFactor,
      bookId: input.bookId ?? null,
      advanced: {
        ...input.advanced,
        ...(inUse.length > 0 && {
          listsInUse: Object.fromEntries(inUse.map((l) => [l.kind, l.id])),
        }),
      },
      ruleOverrides: input.ruleOverrides ?? {},
    })
    .returning({ id: adventures.id });
  if (!adventure) throw new Error('No se pudo crear la aventura.');

  const seeds: [ListKind, 'thread' | 'character' | 'feature', readonly string[]][] = [
    ['threads', 'thread', input.seedThreads],
    ['characters', 'character', input.seedCharacters],
    ['features', 'feature', input.seedFeatures ?? []],
  ];
  for (const [list, kind, names] of seeds) {
    for (const name of names) {
      const [element] = await tx
        .insert(elements)
        .values({ campaignId: input.campaignId, kind, name })
        .returning({ id: elements.id });
      if (!element) throw new Error('No se pudo crear el elemento.');
      const main = rows.find((l) => l.kind === list && l.main);
      if (main) main.slots = addEntry(main, element.id).value.list.slots;
    }
  }
  await tx.insert(lists).values(
    rows.map((l) => ({
      id: l.id,
      adventureId: adventure.id,
      kind: l.kind,
      label: l.label,
      isDefault: l.main,
      slots: l.slots.map((s) => ({ ...s })),
    })),
  );
  return adventure.id;
}

// ── Lectura y autorización ─────────────────────────────────────────────────

export interface LoadedAdventure {
  adventure: AdventureRow;
  campaign: CampaignRow;
  settings: RuleSettings;
}

/**
 * Carga la aventura comprobando que el actor es miembro de su campaña. Con `lock`, bloquea la fila
 * (`SELECT … FOR UPDATE`) hasta el final de la transacción: serializa las jugadas de una aventura
 * y la asignación de `seq` en el registro.
 */
export async function adventureFor(
  db: Executor,
  actor: Actor,
  adventureId: string,
  options: { lock?: boolean; roles?: readonly Role[] } = {},
): Promise<LoadedAdventure> {
  const query = db.select().from(adventures).where(eq(adventures.id, adventureId)).limit(1);
  const [adventure] = options.lock ? await query.for('update') : await query;
  if (!adventure) throw notFound('La aventura');
  const campaign = await campaignFor(db, actor, adventure.campaignId, options.roles);
  return {
    adventure,
    campaign,
    settings: mergeSettings(campaign.ruleSettings, adventure.ruleOverrides),
  };
}

/** Todas las listas de la aventura: por tipo, la principal primero y las demás por nombre. */
export async function loadLists(db: Executor, adventureId: string): Promise<StoredList[]> {
  const rows = await db.select().from(lists).where(eq(lists.adventureId, adventureId));
  const order = (a: StoredList, b: StoredList) =>
    LIST_KINDS.indexOf(a.kind) - LIST_KINDS.indexOf(b.kind) ||
    Number(b.main) - Number(a.main) ||
    (a.label ?? '').localeCompare(b.label ?? '', 'es');
  return rows
    .map((r) => ({ id: r.id, kind: r.kind, label: r.label, main: r.isDefault, slots: r.slots }))
    .sort(order);
}

/** La lista en uso de un tipo: la elegida o, si no hay (o ya no existe), la principal. */
export function listInUse(
  all: readonly StoredList[],
  kind: ListKind,
  advanced: AdventureAdvanced,
): StoredList {
  const ofKind = all.filter((l) => l.kind === kind);
  const found =
    ofKind.find((l) => l.id === advanced.listsInUse?.[kind]) ?? ofKind.find((l) => l.main);
  if (!found) throw new Error(`La aventura no tiene lista principal de ${kind}.`);
  return found;
}

export function listsInUse(
  all: readonly StoredList[],
  advanced: AdventureAdvanced,
): Record<ListKind, StoredList> {
  return {
    threads: listInUse(all, 'threads', advanced),
    characters: listInUse(all, 'characters', advanced),
    features: listInUse(all, 'features', advanced),
  };
}

export async function saveList(db: Executor, listId: string, list: AdventureList) {
  const slots: ListSlotRow[] = list.slots.map((s) => ({ ...s }));
  await db.update(lists).set({ slots, updatedAt: new Date() }).where(eq(lists.id, listId));
}

/** Las escenas de la aventura, sin las que se deshicieron al volver atrás (D24). */
export const sceneCounts = (adventureId: string) =>
  and(eq(scenes.adventureId, adventureId), isNull(scenes.undoneAt));

export async function currentScene(db: Executor, adventureId: string): Promise<SceneRow | null> {
  const [row] = await db
    .select()
    .from(scenes)
    .where(sceneCounts(adventureId))
    .orderBy(desc(scenes.number))
    .limit(1);
  return row && row.endedAt === null ? row : null;
}

export async function lastSceneNumber(db: Executor, adventureId: string): Promise<number> {
  const [row] = await db
    .select({ n: max(scenes.number) })
    .from(scenes)
    .where(sceneCounts(adventureId));
  return row?.n ?? 0;
}

// ── DTO ────────────────────────────────────────────────────────────────────

const sceneDto = (row: SceneRow): z.input<typeof Scene> => ({
  id: row.id,
  adventureId: row.adventureId,
  number: row.number,
  type: row.type,
  expectedText: row.expectedText,
  testRoll: row.testRoll,
  summary: row.summary,
  pcInControl: row.pcInControl,
  chaosBefore: row.chaosBefore as z.input<typeof Scene>['chaosBefore'],
  chaosAfter: row.chaosAfter as z.input<typeof Scene>['chaosAfter'],
  startedAt: row.startedAt.toISOString(),
  endedAt: row.endedAt?.toISOString() ?? null,
});

const trackDto = (
  track: NonNullable<AdventureAdvanced['tracks']>[number],
): z.input<typeof TrackDto> => ({
  id: track.id,
  threadId: track.threadId,
  length: track.length,
  points: track.points,
  flashpointInPhase: [...track.flashpointInPhase],
  discoveryBlockedThisScene: track.discoveryBlockedThisScene,
  status: track.status,
  pendingFlashpoints: [...track.pendingFlashpoints],
  pendingConclusion: track.pendingConclusion,
});

/**
 * Puntos de Peligro con los ajustes de la campaña (p. 170); `null` si están apagados. Sin gastar
 * ninguno quedan todos; si se bajó la cantidad, no quedan más que esos.
 */
export function perilState(settings: RuleSettings, advanced: AdventureAdvanced): PerilState | null {
  const { enabled, quantity, replenishEachSession } = settings.perilPoints;
  if (!enabled) return null;
  return {
    quantity,
    remaining: Math.min(advanced.peril?.remaining ?? quantity, quantity),
    replenishEachSession,
  };
}

const NO_SESSION = { number: 0, active: false, startedAt: null, endedAt: null } as const;

/**
 * Lo que pasa a la aventura siguiente. Siempre: los Puntos de Peligro y la sesión de juego, que son
 * de quien juega y no de la historia. Con arrastre (`threads`): los marcadores abiertos, o con la
 * Conclusión pendiente, cuyo hilo sigue en alguna lista (p. 113–114). Las escenas programadas son reglas de cada aventura (p. 149) y
 * no pasan.
 */
function carriedAdvanced(
  previous: AdventureAdvanced,
  threads: readonly AdventureList[],
): AdventureAdvanced {
  const live = new Set(
    threads
      .flatMap((list) => list.slots)
      .filter((s) => s.elementId !== null && !s.crossedOut)
      .map((s) => s.elementId),
  );
  const tracks = (previous.tracks ?? [])
    .filter((t) => (t.status === 'active' || t.pendingConclusion) && live.has(t.threadId))
    .map((t) => ({ ...t, discoveryBlockedThisScene: false }));
  return {
    ...(tracks.length > 0 && { tracks }),
    ...(previous.peril && { peril: { ...previous.peril } }),
    ...(previous.session && { session: { ...previous.session } }),
  };
}

function summaryDto(row: AdventureRow, sceneCount: number): z.input<typeof AdventureSummary> {
  return {
    id: row.id,
    campaignId: row.campaignId,
    number: row.number,
    title: row.title,
    status: row.status,
    chaosFactor: row.chaosFactor as z.input<typeof AdventureSummary>['chaosFactor'],
    sceneCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function correctionDtos(db: Executor, advanced: AdventureAdvanced) {
  const corrections = advanced.corrections ?? [];
  const names = await displayNames(
    db,
    corrections.map((c) => c.userId),
  );
  return corrections.map(({ userId, ...c }) => ({ ...c, by: names.get(userId) ?? null }));
}

/** Todo lo que necesita la Mesa (contrato `AdventureState`). */
export async function adventureState(
  db: Executor,
  loaded: LoadedAdventure,
): Promise<z.input<typeof AdventureState>> {
  const { adventure, campaign, settings } = loaded;
  const sceneRows = await db
    .select()
    .from(scenes)
    .where(sceneCounts(adventure.id))
    .orderBy(asc(scenes.number));
  const open = sceneRows.at(-1)?.endedAt === null ? (sceneRows.at(-1) ?? null) : null;
  const elementRows = await db
    .select()
    .from(elements)
    .where(eq(elements.campaignId, campaign.id))
    .orderBy(asc(elements.createdAt));
  const characterRows = await db
    .select()
    .from(playerCharacters)
    .where(eq(playerCharacters.campaignId, campaign.id))
    .orderBy(asc(playerCharacters.createdAt));
  const allLists = await loadLists(db, adventure.id);
  const active = listsInUse(allLists, adventure.advanced);

  const phase =
    adventure.status === 'completed'
      ? 'completed'
      : sceneRows.length === 0
        ? 'needsFirstScene'
        : open
          ? 'inScene'
          : 'betweenScenes';
  const sceneForFocus = open?.number ?? (sceneRows.at(-1)?.number ?? 0) + 1;

  return {
    adventure: { ...summaryDto(adventure, sceneRows.length), version: adventure.version },
    campaign: {
      id: campaign.id,
      title: campaign.title,
      kind: campaign.kind,
      rpgSystem: campaign.rpgSystem,
      genres: campaign.genres,
      playMode: campaign.playMode,
      suggestedMeaningTables: campaign.suggestedMeaningTables,
    },
    ruleSettings: settings,
    phase,
    currentScene: open ? sceneDto(open) : null,
    scenes: sceneRows.map(sceneDto),
    lists: {
      threads: { kind: 'threads', slots: [...active.threads.slots] },
      characters: { kind: 'characters', slots: [...active.characters.slots] },
      features: { kind: 'features', slots: [...active.features.slots] },
    },
    allLists: allLists.map((l) => ({
      ...l,
      slots: [...l.slots],
      inUse: active[l.kind].id === l.id,
    })),
    elements: elementRows.map(elementDto),
    characters: characterRows.map(characterDto),
    canChooseFocus: canChooseFocus(
      settings.eventFocusPolicy,
      sceneForFocus,
      adventure.lastFocusChoiceWindow,
    ),
    tracks: (adventure.advanced.tracks ?? []).map(trackDto),
    keyedScenes: (adventure.advanced.keyedScenes ?? []).map((k) => ({
      ...k,
      counter: k.counter ? { ...k.counter } : null,
      diceCheck: k.diceCheck ? { ...k.diceCheck } : null,
    })),
    perilPoints: perilState(settings, adventure.advanced),
    session: { ...(adventure.advanced.session ?? NO_SESSION) },
    corrections: await correctionDtos(db, adventure.advanced),
    ...(adventure.advanced.book && { book: true }),
  };
}

// ── Casos de uso ───────────────────────────────────────────────────────────

export async function listAdventures(db: Database, actor: Actor, campaignId: string) {
  await campaignFor(db, actor, campaignId);
  const rows = await db
    .select({ adventure: adventures, scenes: count(scenes.id) })
    .from(adventures)
    .leftJoin(scenes, and(eq(scenes.adventureId, adventures.id), isNull(scenes.undoneAt)))
    .where(eq(adventures.campaignId, campaignId))
    .groupBy(adventures.id)
    .orderBy(asc(adventures.number));
  return { adventures: rows.map((r) => summaryDto(r.adventure, r.scenes)) };
}

export async function getAdventure(db: Database, actor: Actor, adventureId: string) {
  return adventureState(db, await adventureFor(db, actor, adventureId));
}

/** Nueva aventura de la campaña; por defecto arrastra listas (limpias) y caos de la anterior. */
export async function createAdventure(
  db: Database,
  actor: Actor,
  campaignId: string,
  input: z.output<typeof CreateAdventureRequest>,
) {
  return db.transaction(async (tx) => {
    const campaign = await campaignFor(tx, actor, campaignId, PLAY_ROLES);
    const book = input.book ? await startingBook(tx, actor, input.book, campaign.ruleset) : null;
    const [previous] = await tx
      .select()
      .from(adventures)
      .where(eq(adventures.campaignId, campaignId))
      .orderBy(desc(adventures.number))
      .limit(1);
    let carriedLists: CarriedList[] | null = null;
    let chaosFactor: number = campaign.ruleSettings.startingChaosFactor;
    let advanced: AdventureAdvanced = {};
    const own = input.preparedAdventure ?? book?.prepared;
    const prepared = own ?? campaign.ruleSettings.preparedAdventure;
    if (previous && input.carryOver) {
      const old = await loadLists(tx, previous.id);
      const active = listsInUse(old, previous.advanced);
      carriedLists = old
        // Los Rasgos son de una aventura escrita: sin ella no tienen a dónde ir, y la de la biblioteca
        // trae los suyos.
        .filter((l) => l.kind !== 'features' || (prepared.enabled && !book))
        .map((l) => ({
          kind: l.kind,
          label: l.label,
          main: l.main,
          inUse: active[l.kind].id === l.id,
          slots: cleanupList(l).value.list.slots,
        }));
      chaosFactor = previous.chaosFactor;
    }
    if (previous) {
      advanced = carriedAdvanced(
        previous.advanced,
        (carriedLists ?? []).filter((l) => l.kind === 'threads'),
      );
    }
    const number = (previous?.number ?? 0) + 1;
    const adventureId = await createAdventureRecords(tx, {
      campaignId,
      number,
      title: input.title ?? book?.title ?? `${campaign.title} · ${number}`,
      chaosFactor,
      seedThreads: book?.seeds.threads ?? [],
      seedCharacters: book?.seeds.characters ?? [],
      seedFeatures: prepared.enabled ? (book?.seeds.features ?? []) : [],
      carriedLists,
      advanced: { ...advanced, ...book?.advanced },
      ruleOverrides: own ? { preparedAdventure: own } : {},
      bookId: book?.bookId ?? null,
    });
    await book?.begin(tx, campaignId, adventureId);
    await tx.update(campaigns).set({ updatedAt: new Date() }).where(eq(campaigns.id, campaignId));
    return adventureState(tx, await adventureFor(tx, actor, adventureId));
  });
}

export async function updateAdventure(
  db: Database,
  actor: Actor,
  adventureId: string,
  input: z.output<typeof UpdateAdventureRequest>,
) {
  return db.transaction(async (tx) => {
    const loaded = await adventureFor(tx, actor, adventureId, { lock: true, roles: PLAY_ROLES });
    const [row] = await tx
      .update(adventures)
      .set({
        ...(input.title !== undefined && { title: input.title }),
        ...(input.status !== undefined && { status: input.status }),
        ...(input.preparedAdventure !== undefined && {
          ruleOverrides: {
            ...loaded.adventure.ruleOverrides,
            preparedAdventure: input.preparedAdventure,
          },
        }),
        version: loaded.adventure.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(adventures.id, adventureId))
      .returning();
    if (!row) throw notFound('La aventura');
    return adventureState(tx, {
      ...loaded,
      adventure: row,
      settings: mergeSettings(loaded.campaign.ruleSettings, row.ruleOverrides),
    });
  });
}
