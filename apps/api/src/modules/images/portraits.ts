/**
 * Retratos (D29, docs/10): cómo es cada personaje, jugador o de la lista de Personajes. Uno por
 * personaje; lo pinta un servicio o lo sube la mesa, y acompaña a las ilustraciones en las que sale
 * para que se parezca de una a otra. Vive en la campaña: vale para todas sus aventuras.
 */
import { defaultIllustrationStyle, lookOf, namesCharacter, portraitPrompt } from '@gme/content';
import {
  ILLUSTRATION_PORTRAITS_MAX,
  IllustrationError,
  IllustrationStyle,
  type ImageService as ImageServiceId,
  type PaintPortraitRequest,
  type Portrait,
  type UpdatePortraitRequest,
  type UploadPortraitRequest,
} from '@gme/contracts';
import {
  type Database,
  elements,
  type Executor,
  playerCharacters,
  portraitImages,
  portraits,
} from '@gme/db';
import { and, asc, count, desc, eq, gt, inArray, isNotNull, lte, ne, or } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict, notFound } from '../../http/errors.ts';
import { ANY_ROLE, campaignFor, type CampaignRow, PLAY_ROLES } from '../campaigns/access.ts';
import { displayNames } from '../campaigns/members.ts';
import type { Actor } from '../identity/actor.ts';
import type { ImageInfo } from './info.ts';
import type { ImageReference } from './provider.ts';
import { MAX_PENDING, type ReadyImage, type Studio, uploadedImage } from './studio.ts';

type Row = typeof portraits.$inferSelect;
type Dto = z.input<typeof Portrait>;

export interface PortraitsDeps {
  db: Database;
  studio: Studio;
  now: () => Date;
}

export interface PortraitsService {
  list(actor: Actor, campaignId: string): Promise<{ portraits: Dto[] }>;
  /** Pinta el retrato del personaje, o lo repinta si ya tenía. */
  paint(
    actor: Actor,
    campaignId: string,
    body: z.output<typeof PaintPortraitRequest>,
  ): Promise<Dto>;
  upload(
    actor: Actor,
    campaignId: string,
    body: ReadyImage<z.output<typeof UploadPortraitRequest>>,
  ): Promise<Dto>;
  update(actor: Actor, id: string, body: z.output<typeof UpdatePortraitRequest>): Promise<Dto>;
  remove(actor: Actor, id: string): Promise<{ ok: true }>;
  image(actor: Actor, id: string): Promise<{ image: Uint8Array; mime: string }>;
}

/** Retratos con el personaje al que pertenece cada uno. */
const withCharacter = (db: Executor) =>
  db
    .select({
      row: portraits,
      player: { name: playerCharacters.name, concept: playerCharacters.concept },
      listed: { name: elements.name },
    })
    .from(portraits)
    .leftJoin(playerCharacters, eq(playerCharacters.id, portraits.playerCharacterId))
    .leftJoin(elements, eq(elements.id, portraits.elementId));
type Loaded = Awaited<ReturnType<typeof withCharacter>>[number];

const nameOf = ({ player, listed }: Loaded): string => player?.name ?? listed?.name ?? '';

// ── Para las ilustraciones ─────────────────────────────────────────────────

/** Alguien que sale en una ilustración. */
export interface Likeness {
  /** `null`: un personaje jugador sin retrato, del que solo se sabe su concepto. */
  portraitId: string | null;
  name: string;
  look: string;
  reference: ImageReference | null;
}

/**
 * Quiénes salen y cómo son. Sin `chosen`, los personajes que nombra la descripción; con ella, esos
 * retratos y ningún otro. Los personajes jugadores que se nombran llevan siempre su concepto.
 */
export async function likenesses(
  db: Executor,
  campaignId: string,
  description: string,
  chosen: readonly string[] | undefined,
): Promise<Likeness[]> {
  const all = await withCharacter(db)
    .where(eq(portraits.campaignId, campaignId))
    .orderBy(asc(portraits.createdAt));
  const picked = all
    .filter((p) => (chosen ? chosen.includes(p.row.id) : namesCharacter(description, nameOf(p))))
    .slice(0, ILLUSTRATION_PORTRAITS_MAX);
  const pickedIds = picked.map((p) => p.row.id);
  const images = pickedIds.length
    ? await db.select().from(portraitImages).where(inArray(portraitImages.portraitId, pickedIds))
    : [];

  const players = await db
    .select({
      id: playerCharacters.id,
      name: playerCharacters.name,
      concept: playerCharacters.concept,
    })
    .from(playerCharacters)
    .where(eq(playerCharacters.campaignId, campaignId));
  const shown = new Set(picked.map((p) => p.row.playerCharacterId));
  return [
    ...picked.map((p) => ({
      portraitId: p.row.id,
      name: nameOf(p),
      look: lookOf(p.player?.concept ?? '', p.row.description),
      reference: images.find((i) => i.portraitId === p.row.id) ?? null,
    })),
    ...players
      .filter((c) => !shown.has(c.id) && c.concept.trim() && namesCharacter(description, c.name))
      .map((c) => ({
        portraitId: null,
        name: c.name,
        look: lookOf(c.concept, ''),
        reference: null,
      })),
  ];
}

/** Que los retratos elegidos existan y sean de esta campaña. */
export async function checkPortraits(
  db: Executor,
  campaignId: string,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  const [row] = await db
    .select({ n: count() })
    .from(portraits)
    .where(and(eq(portraits.campaignId, campaignId), inArray(portraits.id, [...ids])));
  if (row?.n !== new Set(ids).size) throw badRequest('Ese retrato no es de esta campaña.');
}

// ── Casos de uso ───────────────────────────────────────────────────────────

export function createPortraitsService({ db, studio, now }: PortraitsDeps): PortraitsService {
  function dto(loaded: Loaded, names: Map<string, string>): Dto {
    const { row } = loaded;
    const stale = studio.isStale(row);
    const error = stale ? 'interrupted' : row.error;
    return {
      id: row.id,
      campaignId: row.campaignId,
      characterId: row.playerCharacterId ?? row.elementId ?? '',
      characterKind: row.playerCharacterId ? 'player' : 'listed',
      characterName: nameOf(loaded),
      description: row.description,
      style: IllustrationStyle.nullable().catch(null).parse(row.style),
      status: stale ? 'failed' : row.status,
      error: error === null ? null : IllustrationError.catch('failed').parse(error),
      service: row.service as ImageServiceId | null,
      model: row.model,
      width: row.width,
      height: row.height,
      imageAt: row.imageAt?.toISOString() ?? null,
      source: row.source,
      authorName: row.authorId === null ? null : (names.get(row.authorId) ?? null),
      createdAt: row.createdAt.toISOString(),
    };
  }

  async function dtos(loaded: readonly Loaded[]): Promise<Dto[]> {
    const names = await displayNames(
      db,
      loaded.flatMap(({ row }) => row.authorId ?? []),
    );
    return loaded.map((l) => dto(l, names));
  }

  async function one(id: string): Promise<Dto> {
    const [found] = await dtos(await withCharacter(db).where(eq(portraits.id, id)));
    if (!found) throw notFound('El retrato');
    return found;
  }

  /** Que el retrato exista y el actor pertenezca a su campaña, con el papel que haga falta. */
  async function check(actor: Actor, id: string, roles = ANY_ROLE): Promise<void> {
    const [row] = await db
      .select({ campaignId: portraits.campaignId })
      .from(portraits)
      .where(eq(portraits.id, id))
      .limit(1);
    if (!row) throw notFound('El retrato');
    await campaignFor(db, actor, row.campaignId, roles);
  }

  /** El personaje, jugador o de la lista, y el retrato que ya tenga. */
  async function characterOf(campaignId: string, characterId: string) {
    const [player] = await db
      .select({ concept: playerCharacters.concept })
      .from(playerCharacters)
      .where(and(eq(playerCharacters.id, characterId), eq(playerCharacters.campaignId, campaignId)))
      .limit(1);
    if (!player) {
      const [listed] = await db
        .select({ id: elements.id })
        .from(elements)
        .where(
          and(
            eq(elements.id, characterId),
            eq(elements.campaignId, campaignId),
            eq(elements.kind, 'character'),
          ),
        )
        .limit(1);
      if (!listed) throw notFound('El personaje');
    }
    const column = player ? portraits.playerCharacterId : portraits.elementId;
    const [portrait] = await db.select().from(portraits).where(eq(column, characterId)).limit(1);
    return {
      key: player ? { playerCharacterId: characterId } : { elementId: characterId },
      concept: player?.concept ?? '',
      portrait,
    };
  }
  type Character = Awaited<ReturnType<typeof characterOf>>;

  type Values = Omit<
    typeof portraits.$inferInsert,
    'id' | 'campaignId' | 'playerCharacterId' | 'elementId'
  >;

  /**
   * Guarda el retrato nuevo o cambia el que había. `null` si alguien se adelantó: lo acaba de crear
   * otra persona o, salvo con `overPending`, ya se está pintando.
   */
  async function store(
    tx: Executor,
    campaignId: string,
    { key, portrait }: Character,
    values: Values,
    overPending = false,
  ): Promise<Row | null> {
    const free = or(
      ne(portraits.status, 'pending'),
      lte(portraits.startedAt, studio.staleBefore()),
    );
    const [row] = portrait
      ? await tx
          .update(portraits)
          .set(values)
          .where(and(eq(portraits.id, portrait.id), ...(overPending ? [] : [free])))
          .returning()
      : await tx
          .insert(portraits)
          .values({ campaignId, ...key, ...values })
          .onConflictDoNothing()
          .returning();
    return row ?? null;
  }

  /** Guarda la imagen si ese intento sigue en pie: si no borraron, repintaron o cambiaron el retrato. */
  async function saveImage(
    tx: Executor,
    row: Row,
    { image, info }: { image: Uint8Array; info: ImageInfo },
  ): Promise<void> {
    const { mime, width, height } = info;
    const done = await tx
      .update(portraits)
      .set({ status: 'ready', error: null, width, height, imageAt: now() })
      .where(and(eq(portraits.id, row.id), eq(portraits.startedAt, row.startedAt)))
      .returning({ id: portraits.id });
    if (done.length === 0) return;
    await tx
      .insert(portraitImages)
      .values({ portraitId: row.id, mime, image })
      .onConflictDoUpdate({ target: portraitImages.portraitId, set: { mime, image } });
  }

  async function checkPending(campaignId: string): Promise<void> {
    const [row] = await db
      .select({ n: count() })
      .from(portraits)
      .where(
        and(
          eq(portraits.campaignId, campaignId),
          eq(portraits.status, 'pending'),
          gt(portraits.startedAt, studio.staleBefore()),
        ),
      );
    if ((row?.n ?? 0) >= MAX_PENDING) {
      throw conflict('Ya hay varios retratos en marcha: espera a que termine alguno.');
    }
  }

  /** El estilo del último retrato pintado de la campaña, para que todos vayan a juego. */
  async function styleFor(campaign: CampaignRow): Promise<IllustrationStyle> {
    const [last] = await db
      .select({ style: portraits.style })
      .from(portraits)
      .where(and(eq(portraits.campaignId, campaign.id), isNotNull(portraits.style)))
      .orderBy(desc(portraits.startedAt))
      .limit(1);
    return (
      IllustrationStyle.safeParse(last?.style).data ??
      defaultIllustrationStyle(campaign.genres, campaign.ruleset)
    );
  }

  const taken = () => conflict('El retrato de ese personaje ya se está pintando.');

  return {
    async list(actor, campaignId) {
      await campaignFor(db, actor, campaignId);
      const rows = await withCharacter(db)
        .where(eq(portraits.campaignId, campaignId))
        .orderBy(asc(portraits.createdAt));
      return { portraits: await dtos(rows) };
    },

    async paint(actor, campaignId, body) {
      const campaign = await campaignFor(db, actor, campaignId, PLAY_ROLES);
      const provider = studio.providerFor(body.service);
      const character = await characterOf(campaignId, body.characterId);
      const { portrait } = character;
      if (portrait?.status === 'pending' && !studio.isStale(portrait)) throw taken();
      await checkPending(campaignId);
      const style = body.style ?? (await styleFor(campaign));
      const startedAt = now();
      await studio.reserve(startedAt);
      const row = await store(db, campaignId, character, {
        authorId: actor.userId,
        source: actor.type,
        description: body.description,
        style,
        status: 'pending',
        error: null,
        service: provider.id,
        model: provider.model,
        startedAt,
      });
      if (!row) {
        await studio.refund(startedAt);
        throw taken();
      }
      const prompt = portraitPrompt({
        look: lookOf(character.concept, body.description),
        style,
        ruleset: campaign.ruleset,
      });
      studio.start({
        provider,
        campaignId,
        startedAt,
        shape: 'square',
        references: [],
        prompt: () => prompt,
        what: { portraitId: row.id },
        save: (painted) => db.transaction((tx) => saveImage(tx, row, painted)),
        fail: async (error) => {
          await db
            .update(portraits)
            .set({ status: 'failed', error })
            .where(and(eq(portraits.id, row.id), eq(portraits.startedAt, startedAt)));
        },
      });
      return one(row.id);
    },

    async upload(actor, campaignId, body) {
      await campaignFor(db, actor, campaignId, PLAY_ROLES);
      const uploaded = uploadedImage(body.image);
      const character = await characterOf(campaignId, body.characterId);
      // Si se estaba pintando, gana la que se sube: el otro intento ya no guarda nada.
      const id = await db.transaction(async (tx) => {
        const values = {
          authorId: actor.userId,
          source: actor.type,
          description: body.description ?? character.portrait?.description ?? '',
          style: null,
          status: 'ready' as const,
          error: null,
          service: null,
          model: null,
          startedAt: now(),
        };
        const row = await store(tx, campaignId, character, values, true);
        if (!row) throw conflict('Alguien le acaba de poner otro retrato.');
        await saveImage(tx, row, uploaded);
        return row.id;
      });
      return one(id);
    },

    async update(actor, id, body) {
      await check(actor, id, PLAY_ROLES);
      await db.update(portraits).set({ description: body.description }).where(eq(portraits.id, id));
      return one(id);
    },

    async remove(actor, id) {
      await check(actor, id, PLAY_ROLES);
      await db.delete(portraits).where(eq(portraits.id, id));
      return { ok: true };
    },

    async image(actor, id) {
      await check(actor, id);
      const [row] = await db
        .select({ image: portraitImages.image, mime: portraitImages.mime })
        .from(portraitImages)
        .where(eq(portraitImages.portraitId, id))
        .limit(1);
      if (!row) throw notFound('La imagen');
      return row;
    },
  };
}
