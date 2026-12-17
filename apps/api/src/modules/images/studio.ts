/**
 * El taller donde se pinta todo (docs/10): qué servicios hay, cuántas imágenes quedan este mes y el
 * trabajo en segundo plano. Lo comparten las ilustraciones y los retratos.
 */
import type { IllustrationError, IllustrationShape, ImagesStatus } from '@gme/contracts';
import { type Database, imageUsage } from '@gme/db';
import { eq, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict } from '../../http/errors.ts';
import { type ImageInfo, imageInfo } from './info.ts';
import { ImageError, type ImageProvider, type ImageReference } from './provider.ts';

/** Imágenes a medias a la vez: un descuido no debe lanzar diez de golpe. */
export const MAX_PENDING = 3;
/** Pasado este rato sin acabar, el servidor se reinició a mitad: se puede reintentar. */
export const STALE_MS = 6 * 60_000;

export interface StudioDeps {
  db: Database;
  /** Servicios con clave; el primero es el de por defecto. */
  providers: readonly ImageProvider[];
  monthlyLimit: number;
  now: () => Date;
  log: { warn(details: Record<string, unknown>, message: string): void };
  /** Avisa a las mesas abiertas de la campaña. */
  announce: (campaignId: string) => void;
}

export interface Painted {
  image: Uint8Array;
  info: ImageInfo;
  /** Retratos que el servicio aceptó como imagen. */
  portraitsSent: number;
}

export interface PaintJob {
  provider: ImageProvider;
  campaignId: string;
  startedAt: Date;
  shape: IllustrationShape;
  references: readonly ImageReference[];
  /** El encargo: con los retratos adjuntos o, si el servicio no los quiere, solo con palabras. */
  prompt: (withReferences: boolean) => string;
  /** Para el registro del servidor. */
  what: Record<string, string>;
  save: (painted: Painted) => Promise<void>;
  fail: (error: IllustrationError) => Promise<void>;
}

export interface Studio {
  status(): Promise<z.input<typeof ImagesStatus>>;
  /** El servicio pedido, o el de por defecto. */
  providerFor(wanted: string | undefined): ImageProvider;
  /** El mismo de la otra vez; si ya no tiene clave, el de por defecto. */
  providerAgain(previous: string | null): ImageProvider;
  /** Cuenta la imagen antes de pedirla; si ya no caben más este mes, 409. */
  reserve(at: Date): Promise<void>;
  refund(at: Date): Promise<void>;
  /** Lo empezado antes de esta hora se da por perdido. */
  staleBefore(): Date;
  isStale(row: { status: string; startedAt: Date }): boolean;
  /** Pinta en segundo plano. Nunca lanza: el resultado se guarda con `save` o `fail`. */
  start(job: PaintJob): void;
}

const monthOf = (date: Date) => date.toISOString().slice(0, 7);

/** El servicio no entendió las imágenes adjuntas (un modelo distinto, un cambio en su API). */
const misread = (error: unknown): boolean =>
  error instanceof ImageError &&
  error.code === 'failed' &&
  error.status !== null &&
  [400, 404, 405, 413, 415, 422].includes(error.status);

export function createStudio(deps: StudioDeps): Studio {
  const { db, providers, monthlyLimit, now, log, announce } = deps;
  const ready = providers.length > 0 && monthlyLimit > 0;

  async function refund(at: Date): Promise<void> {
    await db
      .update(imageUsage)
      .set({ images: sql`greatest(${imageUsage.images} - 1, 0)`, updatedAt: now() })
      .where(eq(imageUsage.month, monthOf(at)));
  }

  async function generate({ provider, shape, references, prompt, what }: PaintJob) {
    if (references.length > 0) {
      try {
        const { image } = await provider.generate({ prompt: prompt(true), shape, references });
        return { image, portraitsSent: references.length };
      } catch (error) {
        if (!misread(error)) throw error;
        // Mejor una ilustración sin el parecido que ninguna. Lo que rechazó no se cobra.
        log.warn(
          { ...what, service: provider.id },
          `${(error as ImageError).message} Se repite sin los retratos.`,
        );
      }
    }
    return { ...(await provider.generate({ prompt: prompt(false), shape })), portraitsSent: 0 };
  }

  async function work(job: PaintJob): Promise<void> {
    try {
      const painted = await generate(job);
      const info = imageInfo(painted.image);
      if (!info) throw new ImageError('failed', 'El servicio no devolvió una imagen válida.');
      await job.save({ ...painted, info });
    } catch (error) {
      const known = error instanceof ImageError ? error : null;
      log.warn(
        { ...job.what, service: job.provider.id, status: known?.status ?? null },
        known?.message ?? 'La imagen falló.',
      );
      await refund(job.startedAt);
      await job.fail(known?.code ?? 'failed');
    }
    announce(job.campaignId);
  }

  const staleBefore = () => new Date(now().getTime() - STALE_MS);

  function providerFor(wanted: string | undefined): ImageProvider {
    const provider = wanted ? providers.find((p) => p.id === wanted) : providers[0];
    if (provider && ready) return provider;
    throw wanted && ready
      ? badRequest('Ese servicio de imágenes no está configurado.')
      : conflict('No hay ningún servicio de imágenes configurado en el servidor.');
  }

  return {
    async status() {
      const [row] = await db
        .select({ images: imageUsage.images })
        .from(imageUsage)
        .where(eq(imageUsage.month, monthOf(now())))
        .limit(1);
      const used = row?.images ?? 0;
      return {
        services: ready
          ? providers.map(({ id, model, referenceName }) => ({
              id,
              model,
              references: referenceName !== null,
            }))
          : [],
        used,
        limit: ready ? monthlyLimit : 0,
        available: ready && used < monthlyLimit,
      };
    },

    providerFor,
    providerAgain: (previous) => providerFor(providers.find((p) => p.id === previous)?.id),

    async reserve(at) {
      const rows = await db
        .insert(imageUsage)
        .values({ month: monthOf(at), images: 1 })
        .onConflictDoUpdate({
          target: imageUsage.month,
          set: { images: sql`${imageUsage.images} + 1`, updatedAt: now() },
          setWhere: sql`${imageUsage.images} < ${monthlyLimit}`,
        })
        .returning({ images: imageUsage.images });
      if (rows.length === 0) {
        throw conflict('Se acabaron las ilustraciones de este mes.', { limit: monthlyLimit });
      }
    },

    refund,
    staleBefore,
    isStale: (row) => row.status === 'pending' && row.startedAt <= staleBefore(),

    start(job) {
      work(job).catch((error: unknown) => {
        // La base de datos no respondió: la fila queda a medias y se dará por interrumpida.
        const message = error instanceof Error ? error.message : 'Error desconocido.';
        log.warn(job.what, `No se pudo guardar la imagen: ${message}`);
      });
    },
  };
}

/** Lado máximo de una imagen subida. El navegador la reduce antes a bastante menos. */
const MAX_SIDE = 4096;

/** Una imagen ya hecha: en base64 si la sube la mesa, en bytes si la trae Claude (D32). */
export type ReadyImage<Body extends { image: string }> = Omit<Body, 'image'> & {
  image: string | Uint8Array;
};

/** Se mira qué es de verdad, sin fiarse de quien la manda. */
export function uploadedImage(source: string | Uint8Array): { image: Uint8Array; info: ImageInfo } {
  const image = typeof source === 'string' ? new Uint8Array(Buffer.from(source, 'base64')) : source;
  const info = imageInfo(image);
  if (!info) throw badRequest('Ese archivo no es una imagen PNG, JPEG o WebP.');
  if (Math.max(info.width, info.height) > MAX_SIDE) {
    throw badRequest(`La imagen pasa de ${String(MAX_SIDE)} píxeles por lado.`);
  }
  return { image, info };
}
