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
} from '@gme/contracts';
import {
  adventures,
  type Database,
  illustrationImages,
  illustrations,
  imageUsage,
  oracleEvents,
  playerCharacters,
  scenes,
} from '@gme/db';
import { and, asc, count, desc, eq, gt, lte, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict, forbidden, notFound } from '../../http/errors.ts';
import { campaignFor, PLAY_ROLES } from '../campaigns/access.ts';
import { displayNames } from '../campaigns/members.ts';
import type { Actor } from '../identity/actor.ts';
import { adventureFor, currentScene, sceneCounts } from '../play/adventures.ts';
import { imageInfo } from './info.ts';
import { ImageError, type ImageProvider } from './provider.ts';

/** Imágenes a medias por aventura: un descuido no debe lanzar diez de golpe. */
export const MAX_PENDING = 3;
/** Pasado este rato sin acabar, el servidor se reinició a mitad: se puede reintentar. */
export const STALE_MS = 6 * 60_000;

type Row = typeof illustrations.$inferSelect;
type Dto = z.input<typeof Illustration>;

export interface ImagesDeps {
  db: Database;
  /** Servicios con clave; el primero es el de por defecto. */
  providers: readonly ImageProvider[];
  monthlyLimit: number;
  now: () => Date;
  log: { warn(details: Record<string, unknown>, message: string): void };
  /** Avisa a las mesas abiertas de la campaña. */
  announce: (campaignId: string) => void;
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
  update(actor: Actor, id: string, body: z.output<typeof UpdateIllustrationRequest>): Promise<Dto>;
  retry(actor: Actor, id: string): Promise<Dto>;
  remove(actor: Actor, id: string): Promise<{ ok: true }>;
  image(actor: Actor, id: string): Promise<{ image: Uint8Array; mime: string }>;
}

const monthOf = (date: Date) => date.toISOString().slice(0, 7);

/** Pie de una imagen sin pie: su primera frase, sin cortar palabras. */
export function captionOf(description: string): string {
  const text = description.replace(/\s+/g, ' ').trim();
  const sentence = /^.+?[.!?…](?=\s|$)/.exec(text)?.[0] ?? text;
  if (sentence.length <= ILLUSTRATION_CAPTION_MAX) return sentence;
  const cut = sentence.slice(0, ILLUSTRATION_CAPTION_MAX - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))}…`;
}

export function createImagesService(deps: ImagesDeps): ImagesService {
  const { db, providers, monthlyLimit, now, log, announce } = deps;
  const ready = providers.length > 0 && monthlyLimit > 0;

  async function used(month: string): Promise<number> {
    const [row] = await db
      .select({ images: imageUsage.images })
      .from(imageUsage)
      .where(eq(imageUsage.month, month))
      .limit(1);
    return row?.images ?? 0;
  }

  /** Cuenta la imagen antes de pedirla; si ya no caben más este mes, 409. */
  async function reserve(month: string): Promise<void> {
    const rows = await db
      .insert(imageUsage)
      .values({ month, images: 1 })
      .onConflictDoUpdate({
        target: imageUsage.month,
        set: { images: sql`${imageUsage.images} + 1`, updatedAt: now() },
        setWhere: sql`${imageUsage.images} < ${monthlyLimit}`,
      })
      .returning({ images: imageUsage.images });
    if (rows.length === 0) {
      throw conflict('Se acabaron las ilustraciones de este mes.', { limit: monthlyLimit });
    }
  }

  async function refund(month: string): Promise<void> {
    await db
      .update(imageUsage)
      .set({ images: sql`greatest(${imageUsage.images} - 1, 0)`, updatedAt: now() })
      .where(eq(imageUsage.month, month));
  }

  const staleBefore = () => new Date(now().getTime() - STALE_MS);
  const isStale = (row: Row) => row.status === 'pending' && row.startedAt <= staleBefore();

  function dto(row: Row, names: Map<string, string>): Dto {
    const stale = isStale(row);
    const error = stale ? 'interrupted' : row.error;
    return {
      id: row.id,
      adventureId: row.adventureId,
      sceneId: row.sceneId,
      eventId: row.eventId,
      caption: row.caption,
      description: row.description,
      style: IllustrationStyle.parse(row.style),
      shape: IllustrationShape.parse(row.shape),
      status: stale ? 'failed' : row.status,
      error: error === null ? null : IllustrationError.catch('failed').parse(error),
      service: row.service as ImageServiceId,
      model: row.model,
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

  function providerFor(wanted: string | undefined): ImageProvider {
    const provider = wanted ? providers.find((p) => p.id === wanted) : providers[0];
    if (provider && ready) return provider;
    throw wanted && ready
      ? badRequest('Ese servicio de imágenes no está configurado.')
      : conflict('No hay ningún servicio de imágenes configurado en el servidor.');
  }

  /** Pinta en segundo plano: nunca lanza, deja el resultado en la fila. */
  async function paint(provider: ImageProvider, row: Row, campaignId: string, prompt: string) {
    const month = monthOf(row.startedAt);
    // Si mientras tanto la borraron o la reintentaron, este intento ya no pinta nada.
    const attempt = and(eq(illustrations.id, row.id), eq(illustrations.startedAt, row.startedAt));
    try {
      const { image } = await provider.generate({
        prompt,
        shape: IllustrationShape.parse(row.shape),
      });
      const info = imageInfo(image);
      if (!info) throw new ImageError('failed', 'El servicio no devolvió una imagen válida.');
      await db.transaction(async (tx) => {
        const done = await tx
          .update(illustrations)
          .set({ status: 'ready', error: null, width: info.width, height: info.height })
          .where(attempt)
          .returning({ id: illustrations.id });
        if (done.length === 0) return;
        await tx
          .insert(illustrationImages)
          .values({ illustrationId: row.id, mime: info.mime, image })
          .onConflictDoUpdate({
            target: illustrationImages.illustrationId,
            set: { mime: info.mime, image },
          });
      });
    } catch (error) {
      const known = error instanceof ImageError ? error : null;
      log.warn(
        { illustrationId: row.id, service: provider.id, status: known?.status ?? null },
        known?.message ?? 'La ilustración falló.',
      );
      await refund(month);
      await db
        .update(illustrations)
        .set({ status: 'failed', error: known?.code ?? 'failed' })
        .where(attempt);
    }
    announce(campaignId);
  }

  const start = (provider: ImageProvider, row: Row, campaignId: string, prompt: string): void => {
    paint(provider, row, campaignId, prompt).catch((error: unknown) => {
      // La base de datos no respondió: la fila queda a medias y `isStale` la da por interrumpida.
      const message = error instanceof Error ? error.message : 'Error desconocido.';
      log.warn({ illustrationId: row.id }, `No se pudo guardar la ilustración: ${message}`);
    });
  };

  async function checkPending(adventureId: string): Promise<void> {
    const [row] = await db
      .select({ n: count() })
      .from(illustrations)
      .where(
        and(
          eq(illustrations.adventureId, adventureId),
          eq(illustrations.status, 'pending'),
          gt(illustrations.startedAt, staleBefore()),
        ),
      );
    if ((row?.n ?? 0) >= MAX_PENDING) {
      throw conflict('Ya hay varias ilustraciones en marcha: espera a que termine alguna.');
    }
  }

  async function promptFor(
    row: Pick<Row, 'description' | 'style'>,
    campaign: { id: string; ruleset: string },
  ): Promise<string> {
    const characters = await db
      .select({ name: playerCharacters.name, concept: playerCharacters.concept })
      .from(playerCharacters)
      .where(eq(playerCharacters.campaignId, campaign.id));
    return illustrationPrompt({
      description: row.description,
      style: IllustrationStyle.parse(row.style),
      ruleset: campaign.ruleset,
      characters,
    });
  }

  /** La escena y la tarjeta que se ilustran, si son de esta aventura. */
  async function anchor(adventureId: string, body: z.output<typeof CreateIllustrationRequest>) {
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
    async status() {
      const images = await used(monthOf(now()));
      return {
        services: ready ? providers.map(({ id, model }) => ({ id, model })) : [],
        used: images,
        limit: ready ? monthlyLimit : 0,
        available: ready && images < monthlyLimit,
      };
    },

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
      const provider = providerFor(body.service);
      const at = await anchor(adventureId, body);
      await checkPending(adventureId);
      const [last] = await db
        .select({ style: illustrations.style })
        .from(illustrations)
        .where(eq(illustrations.adventureId, adventureId))
        .orderBy(desc(illustrations.createdAt))
        .limit(1);
      const style =
        body.style ??
        IllustrationStyle.safeParse(last?.style).data ??
        defaultIllustrationStyle(campaign.genres, campaign.ruleset);
      const prompt = await promptFor({ description: body.description, style }, campaign);
      const startedAt = now();
      await reserve(monthOf(startedAt));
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
          startedAt,
          createdAt: startedAt,
        })
        .returning();
      if (!row) throw new Error('No se pudo guardar la ilustración.');
      start(provider, row, campaign.id, prompt);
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
      if (old.status !== 'failed' && !isStale(old)) {
        throw conflict('Solo se puede reintentar una ilustración que falló.');
      }
      // Si quitaron la clave de ese servicio, sigue con el de por defecto.
      const same = providers.find((p) => p.id === old.service);
      const provider = providerFor(same?.id);
      await checkPending(old.adventureId);
      const prompt = await promptFor(old, campaign);
      const startedAt = now();
      const month = monthOf(startedAt);
      await reserve(month);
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
              and(eq(illustrations.status, 'pending'), lte(illustrations.startedAt, staleBefore())),
            ),
          ),
        )
        .returning();
      if (!row) {
        await refund(month);
        throw conflict('Esa ilustración ya se está pintando otra vez.');
      }
      start(provider, row, campaign.id, prompt);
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
