/**
 * Aventuras: creación (con arrastre de listas y caos, p. 113–114) y el estado que lee la Mesa.
 */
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
import { and, asc, count, desc, eq, max } from 'drizzle-orm';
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
import type { Actor } from '../identity/actor.ts';

type AdventureRow = typeof adventures.$inferSelect;
type SceneRow = typeof scenes.$inferSelect;

export type AdventureLists = Record<ListKind, AdventureList>;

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
  carriedLists: AdventureLists | null;
  /** Marcadores que siguen abiertos en la aventura anterior. */
  advanced?: AdventureAdvanced;
}

/** Inserta la aventura, sus tres listas y los elementos sembrados. Devuelve su id. */
export async function createAdventureRecords(tx: Executor, input: NewAdventure): Promise<string> {
  assertChaosFactor(input.chaosFactor);
  const [adventure] = await tx
    .insert(adventures)
    .values({
      campaignId: input.campaignId,
      number: input.number,
      title: input.title,
      chaosFactor: input.chaosFactor,
      advanced: input.advanced ?? {},
      ruleOverrides: input.ruleOverrides ?? {},
    })
    .returning({ id: adventures.id });
  if (!adventure) throw new Error('No se pudo crear la aventura.');

  const seeded: AdventureLists = input.carriedLists ?? {
    threads: createList('threads'),
    characters: createList('characters'),
    features: createList('features'),
  };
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
      seeded[list] = addEntry(seeded[list], element.id).value.list;
    }
  }
  await tx.insert(lists).values(
    LIST_KINDS.map((kind) => ({
      adventureId: adventure.id,
      kind,
      slots: seeded[kind].slots.map((s) => ({ ...s })),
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

export async function loadLists(db: Executor, adventureId: string): Promise<AdventureLists> {
  const rows = await db
    .select()
    .from(lists)
    .where(and(eq(lists.adventureId, adventureId), eq(lists.isDefault, true)));
  const result = {} as AdventureLists;
  for (const kind of LIST_KINDS) {
    const row = rows.find((r) => r.kind === kind);
    result[kind] = row ? { kind, slots: row.slots } : createList(kind);
  }
  return result;
}

export async function saveList(db: Executor, adventureId: string, list: AdventureList) {
  const slots: ListSlotRow[] = list.slots.map((s) => ({ ...s }));
  await db
    .update(lists)
    .set({ slots, updatedAt: new Date() })
    .where(
      and(eq(lists.adventureId, adventureId), eq(lists.kind, list.kind), eq(lists.isDefault, true)),
    );
}

export async function currentScene(db: Executor, adventureId: string): Promise<SceneRow | null> {
  const [row] = await db
    .select()
    .from(scenes)
    .where(eq(scenes.adventureId, adventureId))
    .orderBy(desc(scenes.number))
    .limit(1);
  return row && row.endedAt === null ? row : null;
}

export async function lastSceneNumber(db: Executor, adventureId: string): Promise<number> {
  const [row] = await db
    .select({ n: max(scenes.number) })
    .from(scenes)
    .where(eq(scenes.adventureId, adventureId));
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
 * Conclusión pendiente, cuyo hilo sigue en la lista (p. 113–114). Las escenas programadas son reglas de cada aventura (p. 149) y
 * no pasan.
 */
function carriedAdvanced(
  previous: AdventureAdvanced,
  threads: AdventureList | null,
): AdventureAdvanced {
  const live = new Set(
    (threads?.slots ?? [])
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

/** Todo lo que necesita la Mesa (contrato `AdventureState`). */
export async function adventureState(
  db: Executor,
  loaded: LoadedAdventure,
): Promise<z.input<typeof AdventureState>> {
  const { adventure, campaign, settings } = loaded;
  const sceneRows = await db
    .select()
    .from(scenes)
    .where(eq(scenes.adventureId, adventure.id))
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
  const adventureLists = await loadLists(db, adventure.id);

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
      threads: { kind: 'threads', slots: [...adventureLists.threads.slots] },
      characters: { kind: 'characters', slots: [...adventureLists.characters.slots] },
      features: { kind: 'features', slots: [...adventureLists.features.slots] },
    },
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
  };
}

// ── Casos de uso ───────────────────────────────────────────────────────────

export async function listAdventures(db: Database, actor: Actor, campaignId: string) {
  await campaignFor(db, actor, campaignId);
  const rows = await db
    .select({ adventure: adventures, scenes: count(scenes.id) })
    .from(adventures)
    .leftJoin(scenes, eq(scenes.adventureId, adventures.id))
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
    const [previous] = await tx
      .select()
      .from(adventures)
      .where(eq(adventures.campaignId, campaignId))
      .orderBy(desc(adventures.number))
      .limit(1);
    let carriedLists: AdventureLists | null = null;
    let chaosFactor: number = campaign.ruleSettings.startingChaosFactor;
    let advanced: AdventureAdvanced = {};
    const prepared = input.preparedAdventure ?? campaign.ruleSettings.preparedAdventure;
    if (previous && input.carryOver) {
      const old = await loadLists(tx, previous.id);
      carriedLists = {
        threads: cleanupList(old.threads).value.list,
        characters: cleanupList(old.characters).value.list,
        // Los Rasgos son de una aventura escrita: sin otra, no tienen a dónde ir.
        features: prepared.enabled ? cleanupList(old.features).value.list : createList('features'),
      };
      chaosFactor = previous.chaosFactor;
    }
    if (previous) advanced = carriedAdvanced(previous.advanced, carriedLists?.threads ?? null);
    const number = (previous?.number ?? 0) + 1;
    const adventureId = await createAdventureRecords(tx, {
      campaignId,
      number,
      title: input.title ?? `${campaign.title} · ${number}`,
      chaosFactor,
      seedThreads: [],
      seedCharacters: [],
      carriedLists,
      advanced,
      ruleOverrides: input.preparedAdventure ? { preparedAdventure: prepared } : {},
    });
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
