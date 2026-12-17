/**
 * La biblioteca de aventuras pre-hechas (D35, docs/13): cada cuenta sube las suyas. Son contenido
 * comprado para uso propio: no se comparten, y de ellas solo sale la ficha (título, sinopsis y héroes
 * pregenerados). Lo demás se descubre jugando (`play.ts`).
 */
import {
  BOOK_IMAGE_MAX_BYTES,
  BOOK_MAX_IMAGES,
  BOOKS_PER_USER,
  type BookContent,
  type BookProblem,
  type BookSummary,
  readBookFile,
} from '@gme/contracts';
import {
  adventureBookImages,
  adventureBooks,
  adventures,
  campaigns,
  type Database,
  type Executor,
  type StoredBookInfo,
} from '@gme/db';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict, notFound } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import { uploadedImage } from '../images/studio.ts';

type Summary = z.input<typeof BookSummary>;

/** Errores del archivo que se enseñan de una vez. */
const PROBLEMS_SHOWN = 20;

const listed = {
  id: adventureBooks.id,
  key: adventureBooks.key,
  title: adventureBooks.title,
  info: adventureBooks.info,
  bytes: adventureBooks.bytes,
  createdAt: adventureBooks.createdAt,
  updatedAt: adventureBooks.updatedAt,
};

interface ReadyBook {
  content: BookContent;
  info: StoredBookInfo;
  images: { key: string; image: Uint8Array; mime: string; width: number; height: number }[];
  bytes: number;
}

function invalid(problems: readonly BookProblem[]): never {
  throw badRequest('La aventura tiene errores y no se guardó.', {
    problems: problems.slice(0, PROBLEMS_SHOWN),
    total: problems.length,
  });
}

/** Revisa el archivo entero antes de guardar nada: o entra bien, o no entra. */
function readyBook(raw: unknown): ReadyBook {
  const reading = readBookFile(raw);
  if (!reading.ok) {
    if (reading.reason === 'format') throw badRequest('Ese archivo no es una aventura de la app.');
    if (reading.reason === 'version') {
      throw badRequest('Esa aventura es de una versión más nueva de la app.');
    }
    invalid(reading.problems);
  }
  const { book: content } = reading;
  // Las imágenes que nadie nombra no se guardan.
  const used = new Set(content.handouts.flatMap((h) => h.image ?? []));
  if (used.size > BOOK_MAX_IMAGES) {
    invalid([{ path: 'images', message: `Como mucho ${String(BOOK_MAX_IMAGES)} imágenes.` }]);
  }
  const images = Object.entries(reading.images)
    .filter(([key]) => used.has(key))
    .map(([key, { data }]) => {
      try {
        const { image, info } = uploadedImage(data);
        if (image.byteLength > BOOK_IMAGE_MAX_BYTES) throw badRequest('Pesa más de 2 MB.');
        return { key, image, ...info };
      } catch (error) {
        return invalid([{ path: `images.${key}`, message: (error as Error).message }]);
      }
    });
  return {
    content,
    images,
    bytes:
      Buffer.byteLength(JSON.stringify(content)) +
      images.reduce((n, { image }) => n + image.byteLength, 0),
    info: {
      credit: content.credit,
      synopsis: content.synopsis,
      language: content.language,
      ruleset: content.ruleset,
      system: content.system,
      heroes: content.heroes,
      pregens: content.pregens.map(({ key, name, concept }) => ({ key, name, concept })),
      scenes: content.scenes.length,
      images: images.length,
    },
  };
}

async function saveImages(tx: Executor, bookId: string, images: ReadyBook['images']) {
  await tx.delete(adventureBookImages).where(eq(adventureBookImages.bookId, bookId));
  // De una en una: juntas harían una consulta de varios megas.
  for (const image of images) await tx.insert(adventureBookImages).values({ bookId, ...image });
}

export async function listBooks(db: Executor, actor: Actor): Promise<{ books: Summary[] }> {
  const rows = await db
    .select(listed)
    .from(adventureBooks)
    .where(eq(adventureBooks.ownerId, actor.userId))
    .orderBy(asc(adventureBooks.title));
  const playing = await db
    .select({
      bookId: adventures.bookId,
      adventureId: adventures.id,
      title: adventures.title,
      campaign: campaigns.title,
    })
    .from(adventures)
    .innerJoin(campaigns, eq(campaigns.id, adventures.campaignId))
    .innerJoin(adventureBooks, eq(adventureBooks.id, adventures.bookId))
    .where(and(eq(adventureBooks.ownerId, actor.userId), eq(adventures.status, 'active')))
    .orderBy(desc(adventures.updatedAt));
  return {
    books: rows.map(({ info, createdAt, updatedAt, ...row }) => ({
      ...row,
      ...info,
      ruleset: info.ruleset as Summary['ruleset'],
      playing: playing
        .filter((p) => p.bookId === row.id)
        .map(({ adventureId, title, campaign }) => ({ adventureId, title, campaign })),
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    })),
  };
}

async function summary(db: Executor, actor: Actor, bookId: string): Promise<Summary> {
  const { books } = await listBooks(db, actor);
  const book = books.find((b) => b.id === bookId);
  if (!book) throw notFound('La aventura');
  return book;
}

export async function uploadBook(db: Database, actor: Actor, raw: unknown): Promise<Summary> {
  const { content, info, images, bytes } = readyBook(raw);
  return db.transaction(async (tx) => {
    const mine = eq(adventureBooks.ownerId, actor.userId);
    const [same] = await tx
      .select({ id: adventureBooks.id, title: adventureBooks.title })
      .from(adventureBooks)
      .where(and(mine, eq(adventureBooks.key, content.key)))
      .limit(1);
    if (same) {
      throw conflict(`Ya tienes «${same.title}» en tu biblioteca.`, { bookId: same.id });
    }
    const [total] = await tx.select({ n: count() }).from(adventureBooks).where(mine);
    if ((total?.n ?? 0) >= BOOKS_PER_USER) {
      throw conflict(
        `Tu biblioteca tiene ${String(BOOKS_PER_USER)} aventuras: borra alguna antes de subir otra.`,
      );
    }
    const [row] = await tx
      .insert(adventureBooks)
      .values({
        ownerId: actor.userId,
        key: content.key,
        title: content.title,
        info,
        content,
        bytes,
      })
      .returning({ id: adventureBooks.id });
    if (!row) throw new Error('No se pudo guardar la aventura.');
    await saveImages(tx, row.id, images);
    return summary(tx, actor, row.id);
  });
}

/** Una aventura propia. La de otra cuenta responde igual que si no existiera. */
async function ownBook(db: Executor, actor: Actor, bookId: string) {
  const [row] = await db
    .select({ id: adventureBooks.id, key: adventureBooks.key, title: adventureBooks.title })
    .from(adventureBooks)
    .where(and(eq(adventureBooks.id, bookId), eq(adventureBooks.ownerId, actor.userId)))
    .limit(1);
  if (!row) throw notFound('La aventura');
  return row;
}

/**
 * Pone una versión corregida de la misma aventura. Las partidas en curso la usan desde ese momento:
 * siguen en la misma escena, con lo que ya descubrieron.
 */
export async function replaceBook(
  db: Database,
  actor: Actor,
  bookId: string,
  raw: unknown,
): Promise<Summary> {
  const book = await ownBook(db, actor, bookId);
  const { content, info, images, bytes } = readyBook(raw);
  return db.transaction(async (tx) => {
    if (book.key !== content.key) {
      throw conflict(
        `Ese archivo es de otra aventura («${content.title}»): súbela aparte, sin reemplazar «${book.title}».`,
      );
    }
    await tx
      .update(adventureBooks)
      .set({ title: content.title, info, content, bytes, updatedAt: new Date() })
      .where(eq(adventureBooks.id, bookId));
    await saveImages(tx, bookId, images);
    return summary(tx, actor, bookId);
  });
}

/** La borra de la biblioteca. Las partidas que la usaban conservan lo descubierto, y nada más. */
export async function deleteBook(db: Database, actor: Actor, bookId: string) {
  await ownBook(db, actor, bookId);
  await db.delete(adventureBooks).where(eq(adventureBooks.id, bookId));
  return { ok: true as const };
}
