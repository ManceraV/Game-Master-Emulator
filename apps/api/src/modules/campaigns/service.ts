/**
 * Campañas, personajes jugadores y elementos (docs/01 §1.7). La autorización se comprueba aquí,
 * en los casos de uso, para que el adaptador MCP herede las mismas reglas (docs/01 §1.8.4).
 */
import { ORIGINAL_PACKS, resolveSuggestedTables } from '@gme/content';
import type {
  Campaign,
  CampaignSummary,
  CreateCampaignRequest,
  CreateElementRequest,
  PlayerCharacterInput,
  UpdateCampaignRequest,
  UpdateElementRequest,
  UpdatePlayerCharacterRequest,
} from '@gme/contracts';
import {
  adventures,
  allowPurge,
  campaignMembers,
  campaigns,
  type Database,
  elements,
  type Executor,
  playerCharacters,
} from '@gme/db';
import { presetSettings } from '@gme/engine';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict, notFound } from '../../http/errors.ts';
import { audit } from '../audit/audit.ts';
import { startingBook } from '../books/start.ts';
import type { MeaningCatalog } from '../content/catalog.ts';
import type { Actor } from '../identity/actor.ts';
import { createAdventureRecords } from '../play/adventures.ts';
import {
  type CampaignRow,
  campaignFor,
  characterDto,
  elementDto,
  OWNER_ONLY,
  PLAY_ROLES,
} from './access.ts';
import { type SharingInfo, sharingFor, sharingInfo, sharingOf } from './members.ts';

// ── DTO ────────────────────────────────────────────────────────────────────

async function adventureStats(db: Executor, campaignIds: string[]) {
  if (campaignIds.length === 0) return new Map<string, { count: number; active: string | null }>();
  const rows = await db
    .select({
      id: adventures.id,
      campaignId: adventures.campaignId,
      status: adventures.status,
    })
    .from(adventures)
    .where(inArray(adventures.campaignId, campaignIds))
    .orderBy(desc(adventures.number));
  const stats = new Map<string, { count: number; active: string | null }>();
  for (const row of rows) {
    const s = stats.get(row.campaignId) ?? { count: 0, active: null };
    s.count++;
    if (s.active === null && row.status === 'active') s.active = row.id;
    stats.set(row.campaignId, s);
  }
  return stats;
}

function summaryDto(
  row: CampaignRow,
  stats: { count: number; active: string | null } | undefined,
  sharing: SharingInfo,
): z.input<typeof CampaignSummary> {
  return {
    ...sharing,
    id: row.id,
    title: row.title,
    kind: row.kind,
    rpgSystem: row.rpgSystem,
    genres: row.genres,
    playMode: row.playMode,
    ruleset: row.ruleset === 'tor-strider' ? 'tor-strider' : 'generic',
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    archivedAt: row.archivedAt?.toISOString() ?? null,
    adventureCount: stats?.count ?? 0,
    activeAdventureId: stats?.active ?? null,
  };
}

async function campaignDto(
  db: Executor,
  row: CampaignRow,
  userId: string,
): Promise<z.input<typeof Campaign>> {
  const stats = await adventureStats(db, [row.id]);
  const characters = await db
    .select()
    .from(playerCharacters)
    .where(eq(playerCharacters.campaignId, row.id))
    .orderBy(asc(playerCharacters.createdAt));
  return {
    ...summaryDto(row, stats.get(row.id), await sharingFor(db, row.id, userId)),
    ruleSettings: row.ruleSettings,
    suggestedMeaningTables: row.suggestedMeaningTables,
    characters: characters.map(characterDto),
  };
}

// ── Casos de uso ───────────────────────────────────────────────────────────

export async function listCampaigns(db: Database, actor: Actor) {
  const rows = await db
    .select({ campaign: campaigns })
    .from(campaigns)
    .innerJoin(campaignMembers, eq(campaignMembers.campaignId, campaigns.id))
    .where(eq(campaignMembers.userId, actor.userId))
    .orderBy(desc(campaigns.updatedAt));
  const ids = rows.map((r) => r.campaign.id);
  const stats = await adventureStats(db, ids);
  const sharing = await sharingInfo(db, ids, actor.userId);
  return {
    campaigns: rows.map((r) =>
      summaryDto(r.campaign, stats.get(r.campaign.id), sharingOf(sharing, r.campaign.id)),
    ),
  };
}

export async function getCampaign(db: Database, actor: Actor, campaignId: string) {
  return campaignDto(db, await campaignFor(db, actor, campaignId), actor.userId);
}

/** Onboarding (docs/03 §3.3): campaña, PJ, primera aventura y listas sembradas. */
export async function createCampaign(
  db: Database,
  catalog: MeaningCatalog,
  actor: Actor,
  input: z.output<typeof CreateCampaignRequest>,
) {
  return db.transaction(async (tx) => {
    const ruleSettings = input.ruleSettings ?? presetSettings(input.preset);
    // Los packs originales existen en los dos idiomas: solo se sugiere el del usuario.
    const originalPackIds = new Set(ORIGINAL_PACKS.map((p) => p.id));
    const available = catalog
      .list()
      .filter((t) => t.family === 'elements')
      .filter((t) => !originalPackIds.has(t.packId) || t.locale === actor.locale)
      .map((t) => t.id);
    const suggested =
      input.suggestedMeaningTables.length > 0
        ? input.suggestedMeaningTables.filter((id) => catalog.get(id) !== undefined)
        : resolveSuggestedTables(input.genres, available);

    const [campaign] = await tx
      .insert(campaigns)
      .values({
        ownerId: actor.userId,
        title: input.title,
        kind: input.kind,
        rpgSystem: input.rpgSystem,
        genres: input.genres,
        playMode: input.playMode,
        ruleset: input.ruleset,
        ruleSettings,
        suggestedMeaningTables: suggested,
      })
      .returning();
    if (!campaign) throw new Error('No se pudo crear la campaña.');
    await tx
      .insert(campaignMembers)
      .values({ campaignId: campaign.id, userId: actor.userId, role: 'owner' });
    if (input.characters.length > 0) {
      await tx
        .insert(playerCharacters)
        .values(input.characters.map((c) => ({ campaignId: campaign.id, ...c })));
    }
    const first = input.firstAdventure;
    const book = first.book ? await startingBook(tx, actor, first.book, input.ruleset) : null;
    const prepared = first.preparedAdventure ?? book?.prepared;
    const adventureId = await createAdventureRecords(tx, {
      campaignId: campaign.id,
      number: 1,
      title: first.title ?? book?.title ?? input.title,
      chaosFactor: ruleSettings.startingChaosFactor,
      seedThreads: [...(book?.seeds.threads ?? []), ...first.threads],
      seedCharacters: [...(book?.seeds.characters ?? []), ...first.characters],
      seedFeatures: [...(prepared?.enabled ? (book?.seeds.features ?? []) : []), ...first.features],
      ruleOverrides: prepared ? { preparedAdventure: prepared } : {},
      carriedLists: null,
      bookId: book?.bookId ?? null,
      advanced: book?.advanced ?? {},
    });
    await book?.begin(tx, campaign.id, adventureId);
    return { campaign: await campaignDto(tx, campaign, actor.userId), adventureId };
  });
}

export async function updateCampaign(
  db: Database,
  actor: Actor,
  campaignId: string,
  input: z.output<typeof UpdateCampaignRequest>,
) {
  const current = await campaignFor(db, actor, campaignId, OWNER_ONLY);
  const [row] = await db
    .update(campaigns)
    .set({
      ...(input.title !== undefined && { title: input.title }),
      ...(input.rpgSystem !== undefined && { rpgSystem: input.rpgSystem }),
      ...(input.genres !== undefined && { genres: input.genres }),
      ...(input.playMode !== undefined && { playMode: input.playMode }),
      ...(input.ruleSettings !== undefined && { ruleSettings: input.ruleSettings }),
      ...(input.suggestedMeaningTables !== undefined && {
        suggestedMeaningTables: input.suggestedMeaningTables,
      }),
      ...(input.archived !== undefined && {
        archivedAt: input.archived ? (current.archivedAt ?? new Date()) : null,
      }),
      updatedAt: new Date(),
    })
    .where(eq(campaigns.id, campaignId))
    .returning();
  if (!row) throw notFound('La campaña');
  return campaignDto(db, row, actor.userId);
}

/** Borrado definitivo, registro incluido (es del usuario: docs/01 §1.8.7). */
export async function deleteCampaign(db: Database, actor: Actor, campaignId: string) {
  await campaignFor(db, actor, campaignId, OWNER_ONLY);
  await db.transaction(async (tx) => {
    await allowPurge(tx);
    await tx.delete(campaigns).where(eq(campaigns.id, campaignId));
    await audit(tx, 'campaignDeleted', actor.userId, { campaignId });
  });
  return { ok: true as const };
}

// ── Personajes jugadores ───────────────────────────────────────────────────

/** En The One Ring cada personaje es un héroe con su hoja: se gestiona con las rutas `tor/heroes`. */
function requireGenericCharacters(campaign: { ruleset: string }) {
  if (campaign.ruleset === 'tor-strider') {
    throw conflict(
      'En The One Ring los personajes son héroes: se crean, cambian y retiran desde la Compañía.',
    );
  }
}

async function characterFor(db: Executor, actor: Actor, characterId: string) {
  const [row] = await db
    .select()
    .from(playerCharacters)
    .where(eq(playerCharacters.id, characterId))
    .limit(1);
  if (!row) throw notFound('El personaje');
  requireGenericCharacters(await campaignFor(db, actor, row.campaignId, PLAY_ROLES));
  return row;
}

export async function createCharacter(
  db: Database,
  actor: Actor,
  campaignId: string,
  input: z.output<typeof PlayerCharacterInput>,
) {
  requireGenericCharacters(await campaignFor(db, actor, campaignId, PLAY_ROLES));
  const [row] = await db
    .insert(playerCharacters)
    .values({ campaignId, ...input })
    .returning();
  if (!row) throw new Error('No se pudo crear el personaje.');
  return characterDto(row);
}

export async function updateCharacter(
  db: Database,
  actor: Actor,
  characterId: string,
  input: z.output<typeof UpdatePlayerCharacterRequest>,
) {
  await characterFor(db, actor, characterId);
  const [row] = await db
    .update(playerCharacters)
    .set({
      ...(input.name !== undefined && { name: input.name }),
      ...(input.concept !== undefined && { concept: input.concept }),
      ...(input.notes !== undefined && { notes: input.notes }),
      updatedAt: new Date(),
    })
    .where(eq(playerCharacters.id, characterId))
    .returning();
  if (!row) throw notFound('El personaje');
  return characterDto(row);
}

export async function deleteCharacter(db: Database, actor: Actor, characterId: string) {
  await characterFor(db, actor, characterId);
  await db.delete(playerCharacters).where(eq(playerCharacters.id, characterId));
  return { ok: true as const };
}

// ── Elementos (hilos, PNJ, features) ───────────────────────────────────────

export async function listElements(db: Database, actor: Actor, campaignId: string) {
  await campaignFor(db, actor, campaignId);
  const rows = await db
    .select()
    .from(elements)
    .where(eq(elements.campaignId, campaignId))
    .orderBy(asc(elements.createdAt));
  return { elements: rows.map(elementDto) };
}

export async function createElement(
  db: Executor,
  actor: Actor,
  campaignId: string,
  input: z.output<typeof CreateElementRequest>,
) {
  await campaignFor(db, actor, campaignId, PLAY_ROLES);
  const [row] = await db
    .insert(elements)
    .values({ campaignId, ...input })
    .returning();
  if (!row) throw new Error('No se pudo crear el elemento.');
  return elementDto(row);
}

export async function updateElement(
  db: Database,
  actor: Actor,
  elementId: string,
  input: z.output<typeof UpdateElementRequest>,
) {
  const [current] = await db.select().from(elements).where(eq(elements.id, elementId)).limit(1);
  if (!current) throw notFound('El elemento');
  await campaignFor(db, actor, current.campaignId, PLAY_ROLES);
  const [row] = await db
    .update(elements)
    .set({
      ...(input.name !== undefined && { name: input.name }),
      ...(input.notes !== undefined && { notes: input.notes }),
      ...(input.status !== undefined && { status: input.status }),
      updatedAt: new Date(),
    })
    .where(eq(elements.id, elementId))
    .returning();
  if (!row) throw notFound('El elemento');
  return elementDto(row);
}
