/**
 * Crónica (D33, docs/14): la aventura como libro. Cada escena es un capítulo que se arma con lo que
 * se jugó: narraciones, notas, ilustraciones y, al margen, los momentos clave. La mesa o Claude
 * pueden escribir además una versión pulida de un capítulo, y la mesa elige cuál se lee. No es una
 * jugada: no pasa por el registro firmado.
 */
import { z } from 'zod';
import type { EndpointDef } from './api.ts';
import { Id } from './schemas.ts';

const Timestamp = z.iso.datetime();
const Ok = z.object({ ok: z.literal(true) });

export const CHAPTER_TITLE_MAX = 120;
export const CHAPTER_BODY_MAX = 20_000;

/** `fallen`: un enemigo deja de pelear. */
export const ChronicleSign = z.enum(['triumph', 'disaster', 'rune', 'eye', 'fallen']);

export const ChronicleBlock = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('narration'),
    eventId: Id,
    /** Sin marcas de voz. `speaker: null`, el narrador. */
    lines: z.array(z.object({ speaker: z.string().nullable(), text: z.string() })),
    at: Timestamp,
  }),
  z.object({
    type: z.literal('note'),
    entryId: Id,
    text: z.string(),
    authorName: z.string().nullable(),
    at: Timestamp,
  }),
  z.object({
    type: z.literal('illustration'),
    illustrationId: Id,
    caption: z.string(),
    width: z.int().nullable(),
    height: z.int().nullable(),
    at: Timestamp,
  }),
  z.object({
    type: z.literal('moment'),
    eventId: Id,
    sign: ChronicleSign,
    text: z.string(),
    at: Timestamp,
  }),
]);
export type ChronicleBlock = z.infer<typeof ChronicleBlock>;

/** Lo jugado tal cual, o la versión escrita a partir de ello. */
export const ChapterVersion = z.enum(['played', 'polished']);

export const PolishedChapter = z.object({
  title: z.string().nullable(),
  /**
   * Párrafos separados por una línea en blanco. «* * *» en su propia línea es un corte, e
   * «[ilustración 2]», el sitio de la segunda ilustración del capítulo.
   */
  body: z.string(),
  /** `mcpClient`: la escribió Claude. */
  source: z.enum(['user', 'mcpClient']),
  authorName: z.string().nullable(),
  writtenAt: Timestamp,
  /** Después de escribirla se narró algo más en la escena, o se deshizo algo de lo que cuenta. */
  stale: z.boolean(),
});

export const ChronicleChapter = z.object({
  /** `null`: el prólogo, lo que se contó antes de la primera escena. */
  sceneId: Id.nullable(),
  number: z.int().nullable(),
  summary: z.string().nullable(),
  startedAt: Timestamp.nullable(),
  endedAt: Timestamp.nullable(),
  blocks: z.array(ChronicleBlock),
  polished: PolishedChapter.nullable(),
  version: ChapterVersion,
});
export type ChronicleChapter = z.infer<typeof ChronicleChapter>;

export const Chronicle = z.object({
  adventure: z.object({ id: Id, title: z.string(), number: z.int() }),
  campaign: z.object({ id: Id, title: z.string() }),
  heroes: z.array(z.object({ id: Id, name: z.string(), concept: z.string().nullable() })),
  startedAt: Timestamp.nullable(),
  endedAt: Timestamp.nullable(),
  chapters: z.array(ChronicleChapter),
  /** Las notas que no son de ninguna escena. */
  loose: z.array(ChronicleBlock),
});
export type Chronicle = z.infer<typeof Chronicle>;

/** Con `body`, escribe la versión pulida (o la cambia entera); con `version`, elige cuál se lee. */
export const UpdateChapterRequest = z
  .object({
    title: z.string().trim().max(CHAPTER_TITLE_MAX).optional(),
    body: z.string().trim().min(1).max(CHAPTER_BODY_MAX).optional(),
    version: ChapterVersion.optional(),
  })
  .refine((v) => v.body !== undefined || v.version !== undefined, {
    error: 'Falta el texto o la versión.',
  })
  .refine((v) => v.title === undefined || v.body !== undefined, {
    error: 'El título va con el texto.',
    path: ['title'],
  });

const AdventureParams = z.object({ adventureId: Id });
const ChapterParams = z.object({ adventureId: Id, sceneId: Id });

const def = <const E extends EndpointDef>(e: E): E => e;

export const chronicleEndpoints = {
  getChronicle: def({
    method: 'GET',
    path: '/adventures/:adventureId/chronicle',
    params: AdventureParams,
    /** Idioma de los momentos clave; lo demás va como se escribió. */
    query: z.object({ locale: z.enum(['es', 'en']).default('es') }),
    response: Chronicle,
  }),
  updateChapter: def({
    method: 'PATCH',
    path: '/adventures/:adventureId/chronicle/:sceneId',
    params: ChapterParams,
    body: UpdateChapterRequest,
    response: Ok,
  }),
  /** Borra la versión pulida; queda lo jugado. */
  deleteChapter: def({
    method: 'DELETE',
    path: '/adventures/:adventureId/chronicle/:sceneId',
    params: ChapterParams,
    response: Ok,
  }),
};
