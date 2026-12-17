/**
 * Ilustraciones de la partida (D26, docs/10): la mesa o Claude describen un momento y un servicio
 * externo lo pinta. Pedirla responde al instante; se pinta en segundo plano y, al acabar, las mesas
 * abiertas se enteran por el canal en vivo. Se guardan con el diario, fuera del registro firmado.
 */
import { defaultIllustrationStyle, illustrationPrompt } from '@gme/content';
import {
  CreateIllustrationRequest,
  ILLUSTRATION_CAPTION_MAX,
  type Illustration,
  IllustrationError,
  type ImagesStatus,
  IllustrationShape,
  IllustrationStyle,
  type ImageService as ImageServiceId,
  type UpdateIllustrationRequest,
  type UploadIllustrationRequest,
} from '@gme/contracts';
import {
  adventures,
  type Database,
  type Executor,
  illustrationImages,
  illustrations,
  oracleEvents,
  scenes,
} from '@gme/db';
import { and, asc, count, desc, eq, gt, isNotNull, lte, or } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict, forbidden, notFound } from '../../http/errors.ts';
import { campaignFor, type CampaignRow, PLAY_ROLES } from '../campaigns/access.ts';
import { displayNames } from '../campaigns/members.ts';
import type { Actor } from '../identity/actor.ts';
import { adventureFor, currentScene, sceneCounts } from '../play/adventures.ts';
import type { ImageInfo } from './info.ts';
import { checkPortraits, type Likeness, likenesses } from './portraits.ts';
import type { ImageProvider } from './provider.ts';
import { MAX_PENDING, type ReadyImage, type Studio, uploadedImage } from './studio.ts';

type Row = typeof illustrations.$inferSelect;
type Dto = z.input<typeof Illustration>;

export interface ImagesDeps {
  db: Database;
  studio: Studio;
  now: () => Date;
  /** Una ilustración quedó lista sin que nadie la esperase delante; no puede lanzar (D34). */
  onReady?: (illustration: { campaign: CampaignRow; adventureId: string; caption: string }) => void;
}

export interface ImagesService {
  status(): Promise<z.input<typeof ImagesStatus>>;
  list(actor: Actor, adventureId: string): Promise<{ illustrations: Dto[] }>;
  listCampaign(actor: Actor, campaignId: string): Promise<{ illustrations: Dto[] }>;
  create(
    actor: Actor,
    adventureId: string,
    body: z.output<typeof CreateIllustrationRequest>,
  ): Promise<Dto>;
  /** Una imagen ya hecha, de la mesa o de Claude: no la pinta ningún servicio y no gasta del mes. */
  upload(
    actor: Actor,
    adventureId: string,
    body: ReadyImage<z.output<typeof UploadIllustrationRequest>> & { description?: string },
  ): Promise<Dto>;
  update(actor: Actor, id: string, body: z.output<typeof UpdateIllustrationRequest>): Promise<Dto>;
  retry(actor: Actor, id: string): Promise<Dto>;
  remove(actor: Actor, id: string): Promise<{ ok: true }>;
  image(actor: Actor, id: string): Promise<{ image: Uint8Array; mime: string }>;
}

const shapeOf = ({ width, height }: ImageInfo): IllustrationShape =>
  width > height * 1.15 ? 'landscape' : height > width * 1.15 ? 'portrait' : 'square';

/** Pie de una imagen sin pie: su primera frase, sin cortar palabras. */
export function captionOf(description: string): string {
  const text = description.replace(/\s+/g, ' ').trim();
  const sentence = /^.+?[.!?…](?=\s|$)/.exec(text)?.[0] ?? text;
  if (sentence.length <= ILLUSTRATION_CAPTION_MAX) return sentence;
  const cut = sentence.slice(0, ILLUSTRATION_CAPTION_MAX - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))}…`;
}

export function createImagesService(deps: ImagesDeps): ImagesService {
  const { db, studio, now, onReady } = deps;

  function dto(row: Row, names: Map<string, string>): Dto {
    const stale = studio.isStale(row);
    const error = stale ? 'interrupted' : row.error;
    return {
      id: row.id,
      adventureId: row.adventureId,
      sceneId: row.sceneId,
      eventId: row.eventId,
      caption: row.caption,
      description: row.description,
      style: IllustrationStyle.nullable().catch(null).parse(row.style),
      shape: IllustrationShape.parse(row.shape),
      status: stale ? 'failed' : row.status,
      error: error === null ? null : IllustrationError.catch('failed').parse(error),
      service: row.service as ImageServiceId | null,
      model: row.model,
      portraitIds: row.portraitIds,
      portraitsSent: row.portraitsSent,
      width: row.width,
      height: row.height,
      source: row.source,
      authorId: row.authorId,
      authorName: names.get(row.authorId) ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async function dtos(rows: readonly Row[]): Promise<Dto[]> {
    const names = await displayNames(
      db,
      rows.map((r) => r.authorId),
    );
    return rows.map((row) => dto(row, names));
  }

  async function one(row: Row): Promise<Dto> {
    return dto(row, await displayNames(db, [row.authorId]));
  }

  /** Carga una ilustración si el actor pertenece a su campaña; para escribir, con qué papel. */
  async function find(actor: Actor, id: string, write = false) {
    const [row] = await db.select().from(illustrations).where(eq(illustrations.id, id)).limit(1);
    if (!row) throw notFound('La ilustración');
    const loaded = await adventureFor(
      db,
      actor,
      row.adventureId,
      write ? { roles: PLAY_ROLES } : {},
    );
    return { row, campaign: loaded.campaign };
  }

  /** En una mesa compartida, cada cual cambia las suyas; quien creó la campaña, todas. */
  async function findOwn(actor: Actor, id: string) {
    const found = await find(actor, id, true);
    if (found.row.authorId !== actor.userId && found.campaign.ownerId !== actor.userId) {
      throw forbidden('Solo puedes cambiar las ilustraciones que pediste.');
    }
    return found;
  }

  async function saveImage(tx: Executor, id: string, image: Uint8Array, mime: string) {
    await tx
      .insert(illustrationImages)
      .values({ illustrationId: id, mime, image })
      .onConflictDoUpdate({ target: illustrationImages.illustrationId, set: { mime, image } });
  }

  /** Pinta en segundo plano; el resultado queda en la fila. */
  function start(
    provider: ImageProvider,
    row: Row,
    campaign: CampaignRow,
    cast: readonly Likeness[],
  ): void {
    // Si mientras tanto la borraron o la reintentaron, este intento ya no pinta nada.
    const attempt = and(eq(illustrations.id, row.id), eq(illustrations.startedAt, row.startedAt));
    const { referenceName } = provider;
    const portrayed = referenceName ? cast.filter((c) => c.reference) : [];
    studio.start({
      provider,
      campaignId: campaign.id,
      startedAt: row.startedAt,
      shape: IllustrationShape.parse(row.shape),
      references: portrayed.flatMap((c) => c.reference ?? []),
      prompt: (withReferences) =>
        illustrationPrompt({
          description: row.description,
          style: IllustrationStyle.parse(row.style),
          ruleset: campaign.ruleset,
          characters: cast.map((c) => {
            const index = withReferences ? portrayed.indexOf(c) : -1;
            return {
              name: c.name,
              look: c.look,
              portrait: index < 0 ? undefined : referenceName?.(index),
            };
          }),
        }),
      what: { illustrationId: row.id },
      save: async ({ image, info, portraitsSent }) => {
        const [painted] = await db.transaction(async (tx) => {
          const { width, height, mime } = info;
          const done = await tx
            .update(illustrations)
            .set({ status: 'ready', error: null, width, height, portraitsSent })
            .where(attempt)
            .returning({ caption: illustrations.caption });
          if (done.length > 0) await saveImage(tx, row.id, image, mime);
          return done;
        });
        if (painted) onReady?.({ campaign, adventureId: row.adventureId, ...painted });
      },
      fail: async (error) => {
        await db.update(illustrations).set({ status: 'failed', error }).where(attempt);
      },
    });
  }

  async function checkPending(adventureId: string): Promise<void> {
    const [row] = await db
      .select({ n: count() })
      .from(illustrations)
      .where(
        and(
          eq(illustrations.adventureId, adventureId),
          eq(illustrations.status, 'pending'),
          gt(illustrations.startedAt, studio.staleBefore()),
        ),
      );
    if ((row?.n ?? 0) >= MAX_PENDING) {
      throw conflict('Ya hay varias ilustraciones en marcha: espera a que termine alguna.');
    }
  }

  /** La escena y la tarjeta que se ilustran, si son de esta aventura. */
  async function anchor(
    adventureId: string,
    body: { sceneId?: string | undefined; eventId?: string | undefined },
  ) {
    let sceneId = body.sceneId ?? null;
    if (body.sceneId) {
      const [scene] = await db
        .select({ id: scenes.id })
        .from(scenes)
        .where(and(eq(scenes.id, body.sceneId), sceneCounts(adventureId)))
        .limit(1);
      if (!scene) throw badRequest('La escena no pertenece a esta aventura.');
    }
    if (body.eventId) {
      const [event] = await db
        .select({ sceneId: oracleEvents.sceneId })
        .from(oracleEvents)
        .where(and(eq(oracleEvents.id, body.eventId), eq(oracleEvents.adventureId, adventureId)))
        .limit(1);
      if (!event) throw badRequest('Esa tarjeta no pertenece a esta aventura.');
      sceneId ??= event.sceneId;
    } else {
      sceneId ??= (await currentScene(db, adventureId))?.id ?? null;
    }
    return { sceneId, eventId: body.eventId ?? null };
  }

  return {
    status: () => studio.status(),

    async list(actor, adventureId) {
      await adventureFor(db, actor, adventureId);
      const rows = await db
        .select()
        .from(illustrations)
        .where(eq(illustrations.adventureId, adventureId))
        .orderBy(asc(illustrations.createdAt));
      return { illustrations: await dtos(rows) };
    },

    async listCampaign(actor, campaignId) {
      await campaignFor(db, actor, campaignId);
      const rows = await db
        .select({ illustration: illustrations })
        .from(illustrations)
        .innerJoin(adventures, eq(adventures.id, illustrations.adventureId))
        .where(eq(adventures.campaignId, campaignId))
        .orderBy(asc(illustrations.createdAt));
      return { illustrations: await dtos(rows.map((r) => r.illustration)) };
    },

    async create(actor, adventureId, body) {
      const { campaign } = await adventureFor(db, actor, adventureId, { roles: PLAY_ROLES });
      const provider = studio.providerFor(body.service);
      const at = await anchor(adventureId, body);
      if (body.portraits) await checkPortraits(db, campaign.id, body.portraits);
      await checkPending(adventureId);
      const [last] = await db
        .select({ style: illustrations.style })
        .from(illustrations)
        .where(and(eq(illustrations.adventureId, adventureId), isNotNull(illustrations.style)))
        .orderBy(desc(illustrations.createdAt))
        .limit(1);
      const style =
        body.style ??
        IllustrationStyle.safeParse(last?.style).data ??
        defaultIllustrationStyle(campaign.genres, campaign.ruleset);
      const cast = await likenesses(db, campaign.id, body.description, body.portraits);
      const startedAt = now();
      await studio.reserve(startedAt);
      const [row] = await db
        .insert(illustrations)
        .values({
          adventureId,
          ...at,
          authorId: actor.userId,
          source: actor.type,
          caption: body.caption ?? captionOf(body.description),
          description: body.description,
          style,
          shape: body.shape,
          service: provider.id,
          model: provider.model,
          portraitIds: cast.flatMap((c) => c.portraitId ?? []),
          startedAt,
          createdAt: startedAt,
        })
        .returning();
      if (!row) throw new Error('No se pudo guardar la ilustración.');
      start(provider, row, campaign, cast);
      return one(row);
    },

    async upload(actor, adventureId, body) {
      const { campaign } = await adventureFor(db, actor, adventureId, { roles: PLAY_ROLES });
      const { image, info } = uploadedImage(body.image);
      const at = await anchor(adventureId, body);
      const row = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(illustrations)
          .values({
            adventureId,
            ...at,
            authorId: actor.userId,
            source: actor.type,
            caption: body.caption,
            description: body.description ?? '',
            shape: shapeOf(info),
            status: 'ready',
            width: info.width,
            height: info.height,
            createdAt: now(),
          })
          .returning();
        if (!created) throw new Error('No se pudo guardar la imagen.');
        await saveImage(tx, created.id, image, info.mime);
        return created;
      });
      // La que trae Claude de otro conector es una ilustración más; la que sube alguien ya la vio.
      if (actor.type === 'mcpClient') {
        onReady?.({ campaign, adventureId, caption: row.caption });
      }
      return one(row);
    },

    async update(actor, id, body) {
      await findOwn(actor, id);
      const [row] = await db
        .update(illustrations)
        .set({ caption: body.caption })
        .where(eq(illustrations.id, id))
        .returning();
      if (!row) throw notFound('La ilustración');
      return one(row);
    },

    async retry(actor, id) {
      const { row: old, campaign } = await find(actor, id, true);
      if (old.status !== 'failed' && !studio.isStale(old)) {
        throw conflict('Solo se puede reintentar una ilustración que falló.');
      }
      const provider = studio.providerAgain(old.service);
      await checkPending(old.adventureId);
      const cast = await likenesses(db, campaign.id, old.description, old.portraitIds);
      const startedAt = now();
      await studio.reserve(startedAt);
      const [row] = await db
        .update(illustrations)
        .set({
          status: 'pending',
          error: null,
          service: provider.id,
          model: provider.model,
          startedAt,
        })
        .where(
          and(
            eq(illustrations.id, id),
            // Dos personas a la vez: solo la primera la vuelve a lanzar.
            or(
              eq(illustrations.status, 'failed'),
              and(
                eq(illustrations.status, 'pending'),
                lte(illustrations.startedAt, studio.staleBefore()),
              ),
            ),
          ),
        )
        .returning();
      if (!row) {
        await studio.refund(startedAt);
        throw conflict('Esa ilustración ya se está pintando otra vez.');
      }
      start(provider, row, campaign, cast);
      return one(row);
    },

    async remove(actor, id) {
      await findOwn(actor, id);
      await db.delete(illustrations).where(eq(illustrations.id, id));
      return { ok: true };
    },

    async image(actor, id) {
      await find(actor, id);
      const [row] = await db
        .select({ image: illustrationImages.image, mime: illustrationImages.mime })
        .from(illustrationImages)
        .where(eq(illustrationImages.illustrationId, id))
        .limit(1);
      if (!row) throw notFound('La imagen');
      return row;
    },
  };
}
